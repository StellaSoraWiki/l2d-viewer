import { test, expect } from '@playwright/test';
import { gotoViewer, loadFixture, fixturePath, supportsWebMRecording } from './helpers';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { unzipSync, zipSync, strToU8 } from 'fflate';

import type { Live2DViewer } from '../../src/live2d-viewer';

test.describe('Core logic', () => {
  test('fixture model loads', async ({ page }) => {
    await loadFixture(page);
  });

  for (const disableWebGPU of [false, true]) {
    test(disableWebGPU ? 'skips WebGPU when prefers-webgpu is false' : 'tries WebGPU by default and falls back to WebGL', async ({ page }) => {
      await page.addInitScript(() => {
        window.sessionStorage.setItem('webgpu-attempted', 'false');
        Object.defineProperty(navigator, 'gpu', {
          value: {
            requestAdapter: async () => {
              window.sessionStorage.setItem('webgpu-attempted', 'true');
              return null;
            },
          },
        });
      });
      if (disableWebGPU) {
        await page.route('**/', async route => {
          const response = await route.fetch();
          const body = (await response.text()).replace('<live2d-viewer ', '<live2d-viewer prefers-webgpu="false" ');
          await route.fulfill({ response, body });
        });
      }

      await loadFixture(page);
      const canvas = page.getByTestId('viewer').locator('canvas');
      expect(await canvas.evaluate(el => !!el.getContext('webgl2') || !!el.getContext('webgl'))).toBe(true);
      expect(await page.evaluate(() => sessionStorage.getItem('webgpu-attempted'))).toBe(String(!disableWebGPU));
    });
  }

  test('stages the loading fades separately for each request', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const viewer = await gotoViewer(page);
    const first = Promise.withResolvers<void>();
    const second = Promise.withResolvers<void>();
    await page.route('**/first-load.zip', async route => {
      await first.promise;
      await route.abort().catch(() => {});
    });
    await page.route('**/second-load.zip', async route => {
      await second.promise;
      await route.fulfill({ path: fixturePath });
    });

    const overlay = viewer.locator('.model-load-overlay');
    const opacityAt = (time: number) => overlay.evaluate((layer, time) => {
      const spinner = layer.querySelector('.model-load-center')!;
      return [layer, spinner].map(element => {
        const [fade] = element.getAnimations().filter(animation =>
          animation instanceof CSSAnimation && animation.animationName === 'model-load-fade'
        );
        fade.pause();
        fade.currentTime = time;
        return Number(getComputedStyle(element).opacity);
      });
    }, time);

    try {
      await viewer.evaluate((el: Live2DViewer) => { el.archivePath = './first-load.zip'; });
      expect(await opacityAt(199)).toEqual([0, 0]);
      const [layerDuringFade, spinnerBeforeFade] = await opacityAt(1200);
      expect(layerDuringFade).toBeGreaterThan(0);
      expect(layerDuringFade).toBeLessThan(1);
      expect(spinnerBeforeFade).toBe(0);
      expect(await opacityAt(2200)).toEqual([1, 0]);
      const [, spinnerDuringFade] = await opacityAt(2450);
      expect(spinnerDuringFade).toBeGreaterThan(0);
      expect(spinnerDuringFade).toBeLessThan(1);
      expect(await opacityAt(2700)).toEqual([1, 1]);

      const previousOverlay = await overlay.elementHandle();
      const replacementRequested = page.waitForRequest('**/second-load.zip');
      await viewer.evaluate((el: Live2DViewer) => { el.archivePath = './second-load.zip'; });
      await replacementRequested;
      expect(await previousOverlay?.evaluate(layer => layer.isConnected)).toBe(false);
      expect(await opacityAt(199)).toEqual([0, 0]);

      second.resolve();
      await expect(page.getByTestId('status')).toContainText(/Loaded/, { timeout: 15000 });
      await expect(overlay).toHaveCount(0);
    } finally {
      first.resolve();
      second.resolve();
    }
  });

  test('resumes a pending load after reconnect', async ({ page }) => {
    const viewer = await gotoViewer(page);
    let requests = 0;
    const firstRequest = Promise.withResolvers<void>();
    await page.route('**/reconnect.zip', async route => {
      if (++requests === 1) {
        await firstRequest.promise;
        await route.abort().catch(() => {});
        return;
      }
      await route.fulfill({ path: fixturePath });
    });

    try {
      await viewer.evaluate((el: Live2DViewer) => { el.archivePath = './reconnect.zip'; });
      await expect.poll(() => requests).toBe(1);
      await viewer.evaluate(el => {
        const parent = el.parentElement!;
        el.remove();
        parent.append(el);
      });
      await expect(page.getByTestId('status')).toContainText(/Loaded/, { timeout: 15000 });
      expect(requests).toBe(2);
    } finally {
      firstRequest.resolve();
    }
  });

  test('stops recording during a load', async ({ page }) => {
    await loadFixture(page);
    const viewer = page.getByTestId('viewer');
    test.skip(!await supportsWebMRecording(viewer.locator('canvas')), 'This browser cannot record a canvas to WebM');
    const release = Promise.withResolvers<void>();
    await page.route('**/recording.zip', async route => {
      await release.promise;
      await route.fulfill({ path: fixturePath }).catch(() => {});
    });

    try {
      await viewer.evaluate((el: Live2DViewer) => {
        el.startRecording();
        el.archivePath = './recording.zip';
      });
      await expect.poll(() => viewer.evaluate((el: Live2DViewer) => el.isRecording)).toBe(true);
      await expect(page.getByRole('progressbar')).toBeVisible();
      const stop = viewer.getByTestId('record-action').filter({ visible: true }).locator('button');
      await expect(stop).toBeEnabled();
      await stop.click();
      await expect.poll(() => viewer.evaluate((el: Live2DViewer) => el.isRecording)).toBe(false);
      await expect(stop).toBeDisabled();
    } finally {
      release.resolve();
    }
    await expect(page.getByTestId('status')).toContainText(/Loaded/, { timeout: 15000 });
  });

  test('releases archive textures after disconnect', async ({ page }) => {
    await loadFixture(page);
    const viewer = page.getByTestId('viewer');
    for (let cycle = 0; cycle < 3; cycle++) {
      const detached = await viewer.evaluateHandle(el => {
        const model = Reflect.get(el, 'currentModel') as import('untitled-pixi-live2d-engine').Live2DModel;
        const textures = model.textures.map(texture => ({ texture, source: texture.source }));
        const parent = el.parentElement!;
        el.remove();
        return { el, parent, textures };
      });
      await expect.poll(() => detached.evaluate(({ textures }) =>
        textures.length > 0 && textures.every(({ texture, source }) => texture.destroyed && source.destroyed)
      )).toBe(true);
      await detached.evaluate(({ el, parent }) => parent.append(el));
      await detached.dispose();
      await expect(page.getByTestId('status')).toContainText(/Loaded/, { timeout: 15000 });
      await expect.poll(() => viewer.evaluate(el => Boolean(Reflect.get(el, 'currentModel')))).toBe(true);
    }
  });

  test('import file via drag-and-drop', async ({ page }) => {
    await gotoViewer(page);
    const b64 = fs.readFileSync(fixturePath).toString('base64');
    const viewer = page.getByTestId('viewer');
    await viewer.evaluate(async (el: Live2DViewer, b64: string) => {
      const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const file = new File([bin], 'pacchivlnt.zip');
      const dt = new DataTransfer(); dt.items.add(file);
      el.dispatchEvent(new DragEvent('dragover', { bubbles: true, dataTransfer: dt }));
    }, b64);
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.isDragging)).toBe(true);
    await viewer.evaluate(async (el: Live2DViewer, b64: string) => {
      const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const file = new File([bin], 'pacchivlnt.zip');
      const dt = new DataTransfer(); dt.items.add(file);
      el.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: dt }));
    }, b64);
    await expect(page.getByTestId('status')).toContainText(/Loaded/, { timeout: 15000 });
  });

  test('selected Cubism motion can be played, paused, and scrubbed', async ({ page }) => {
    await loadFixture(page);
    const viewer = page.getByTestId('viewer');
    const bar = viewer.locator('stellar-playback-bar');
    const slider = bar.getByRole('slider');
    await expect.poll(() => viewer.evaluate((el: Live2DViewer) => el.selectedMotion)).toBe('0');
    await expect(bar.getByRole('button', { name: 'Stop playback' })).toBeVisible();

    await viewer.getByTestId('motion-collection').getByTestId('tile-btn').nth(1).click();
    await expect.poll(() => viewer.evaluate((el: Live2DViewer) => el.selectedMotion)).toBe('1');
    await expect.poll(() => slider.evaluate((el: HTMLInputElement) => el.valueAsNumber)).toBeGreaterThan(0);
    await bar.getByRole('button', { name: 'Stop playback' }).click();

    // Seeking must update the actual model pose as well as the slider.
    const canvas = viewer.locator('canvas');
    await slider.press('Home');
    const start = await canvas.evaluate(async (el: HTMLCanvasElement) => {
      // Allow Pixi to draw the pose at the start before capturing it.
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      return el.toDataURL();
    });
    await slider.press('End');
    await expect.poll(() => canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL())).not.toBe(start);
    await expect.poll(() => slider.evaluate((el: HTMLInputElement) => el.valueAsNumber - Number(el.max))).toBeCloseTo(0, 10);

    const loop = bar.getByRole('button', { name: 'Loop playback' });
    await expect(loop).toHaveAttribute('aria-pressed', 'true');
    await loop.click();
    await expect(loop).toHaveAttribute('aria-pressed', 'false');
    await bar.getByRole('button', { name: 'Start playback' }).click();
    await expect(bar.getByRole('button', { name: 'Stop playback' })).toBeVisible();
  });

  test('invalid archive doesn\'t load', async ({ page }) => {
    await gotoViewer(page);
    await page.getByTestId('zip-input').setInputFiles({ name: 'bad.zip', mimeType: 'application/zip', buffer: Buffer.from('not a zip') });
    await expect(page.getByTestId('status')).not.toContainText(/Loaded/);
    await page.getByTestId('zip-input').setInputFiles({ name: 'hello.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    await expect(page.getByTestId('status')).not.toContainText(/Loaded/);
  });

  test('archiveFile parameter loads file', async ({ page }) => {
    await gotoViewer(page);
    await page.getByTestId('viewer').evaluate((el: Live2DViewer) => el.archivePath = "https://cdn.jsdelivr.net/gh/ParasailNumerous/l2d-viewer@0.1.2/tests/fixtures/pacchivlnt.zip");
    await expect(page.getByTestId('status')).toContainText(/Loaded/, { timeout: 15000 });
  });

  test('modelPath parameter loads file', async ({ page }) => {
    await gotoViewer(page);
    const viewer = page.getByTestId('viewer');
    await viewer.evaluate((el: Live2DViewer) => el.modelPath = 'https://cdn.jsdelivr.net/gh/ParasailNumerous/StellaSoraLive2Ds@unzipped/assets/Nazuna%2003/live2d/base/15603_base.model3.json');
    await expect(page.getByTestId('status')).toContainText(/Loaded/, { timeout: 15000 });
  });

  // THIS TEST IS A MESS TwT
  test('fixture exposes Base/Talent/Full groups', async ({ page }) => {
    const zip = unzipSync(new Uint8Array(fs.readFileSync(fixturePath)));
    const modelKey = Object.keys(zip).find((k) => k.endsWith('.model3.json'))!;
    const baseDir = modelKey.substring(0, modelKey.lastIndexOf('/') + 1);
    const rootPrefix = baseDir.split('live2d/')[0];
    const newZip: Record<string, Uint8Array> = {};

    // check each variant
    for (const variant of ['base', 'talent', 'full']) {
      const groupName = variant.charAt(0).toUpperCase() + variant.slice(1);
      for (const [p, data] of Object.entries(zip)) {
        if (!p.startsWith(baseDir)) continue;
        const rel = p.substring(baseDir.length);
        let buf = data;
        if (rel.endsWith('.model3.json')) {
          const json = JSON.parse(new TextDecoder().decode(data));
          const sourceMotions = json.FileReferences.Motions;
          const motions = sourceMotions[Object.keys(sourceMotions)[0]];
          // Keep the Talent variant's motion list distinct so the test can observe the switch.
          json.FileReferences.Motions = {
            [groupName]: variant === 'talent' ? motions.slice(0, 1) : motions,
          };
          buf = strToU8(JSON.stringify(json));
        }
        const targetRel = rel.replace('_base.model3.json', `_${variant}.model3.json`);
        newZip[`${rootPrefix}live2d/${variant}/${targetRel}`] = buf;
      }
    }

    const tmpFile = path.join(os.tmpdir(), `l2d-multi-variant-${process.pid}.zip`);
    fs.writeFileSync(tmpFile, Buffer.from(zipSync(newZip)));

    await gotoViewer(page);
    const viewer = page.getByTestId('viewer');
    await page.getByTestId('zip-input').setInputFiles(tmpFile);
    await expect(page.getByTestId('status')).toContainText(/Loaded/, { timeout: 15000 });
    const groups = await viewer.evaluate((el: Live2DViewer) => el.motionGroups);
    expect(groups).toEqual(['Base', 'Talent', 'Full']);

    const motionsBefore = await viewer.evaluate((el: Live2DViewer) => el.motions.length);
    await viewer.getByTestId('motion-group-collection').getByTestId('tile-btn').nth(1).click();
    await expect(page.getByTestId('status')).toContainText(/Loaded/, { timeout: 15000 });
    const selectedGroup = await viewer.evaluate((el: Live2DViewer) => el.selectedGroup);
    expect(selectedGroup).toBe('Talent');
    const motionsAfter = await viewer.evaluate((el: Live2DViewer) => el.motions.length);
    expect(motionsAfter).not.toBe(motionsBefore);
  });
});
