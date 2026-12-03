import { readFile, stat } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Live2DViewer } from '../../src/live2d-viewer';
import { loadFixture, supportsWebMRecording } from './helpers';

test.beforeEach(async ({ page }) => {
  await loadFixture(page);
  await page.getByTestId('viewer').evaluate((viewer: Live2DViewer) => {
    viewer.exportResolution = '4k';
  });
});

test('screenshot exports the selected resolution and restores the preview', async ({ page }) => {
  const viewer = page.getByTestId('viewer');
  const canvas = viewer.locator('canvas');
  const original = await canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height]);

  const downloading = page.waitForEvent('download');
  await viewer.evaluate((el: Live2DViewer) => el.captureScreenshot());
  const download = await downloading;
  const png = await readFile((await download.path())!);

  expect(png.readUInt32BE(16)).toBe(3840);
  expect(png.readUInt32BE(20)).toBe(2160);
  expect(await canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual(original);
});

test('recording preview fits after resize and preserves its capture resolution', async ({ page }) => {
  test.setTimeout(45000);
  const viewer = page.getByTestId('viewer');
  const canvas = viewer.locator('canvas');
  const original = await canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height]);
  const canRecord = await supportsWebMRecording(canvas);
  await viewer.evaluate((el: Live2DViewer) => {
    el.exportResolution = '1080p';
    el.startRecording();
  });
  if (!canRecord) {
    await expect(page.getByTestId('status')).toContainText('Video recording is unavailable');
    expect(await canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual(original);
    return;
  }
  await expect.poll(() => viewer.evaluate((el: Live2DViewer) => el.isRecording)).toBe(true);

  await page.setViewportSize({ width: 390, height: 720 });
  await expect.poll(() => viewer.evaluate((el: Live2DViewer) => {
    const canvas = el.shadowRoot!.querySelector('canvas')!;
    const sheet = el.shadowRoot!.querySelector('aside')!;
    const preview = canvas.getBoundingClientRect();
    const host = el.getBoundingClientRect();
    return {
      fits: preview.left >= host.left - 1 && preview.right <= host.right + 1 &&
        preview.top >= host.top - 1 && preview.bottom <= sheet.getBoundingClientRect().top + 1,
      aspect: Math.round(preview.width / preview.height * 100),
      pixels: [canvas.width, canvas.height],
    };
  })).toEqual({ fits: true, aspect: 178, pixels: [1920, 1080] });

  const downloading = page.waitForEvent('download');
  await viewer.evaluate((el: Live2DViewer) => el.toggleRecording());
  const download = await downloading;
  expect((await stat((await download.path())!)).size).toBeGreaterThan(0);
  await expect.poll(async () => (await canvas.boundingBox())?.height).toBe(720);
});

test.describe('high-density exports', () => {
  test.use({ deviceScaleFactor: 2, viewport: { width: 800, height: 600 } });

  test('Viewport snapshots use canvas CSS dimensions at device density', async ({ page }) => {
    const viewer = page.getByTestId('viewer');
    const canvas = viewer.locator('canvas');
    await viewer.evaluate((el: Live2DViewer) => {
      el.exportResolution = 'viewport';
      el.resolution = 'device';
    });
    const original = await canvas.evaluate((el: HTMLCanvasElement) => {
      const { width, height } = el.getBoundingClientRect();
      return { css: [width, height], pixels: [el.width, el.height] };
    });
    const expected = original.css.map(size => Math.round(size * 2));
    expect(original.pixels).toEqual(expected);

    const downloading = page.waitForEvent('download');
    await viewer.evaluate((el: Live2DViewer) => el.captureScreenshot());
    const png = await readFile((await (await downloading).path())!);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(expected);
    expect(await canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual(original.pixels);
  });

  test('Viewport recording uses device density with a 1x preview buffer', async ({ page }) => {
    const viewer = page.getByTestId('viewer');
    const canvas = viewer.locator('canvas');
    test.skip(!await supportsWebMRecording(canvas), 'This browser cannot record a canvas to WebM');
    await viewer.evaluate(async (el: Live2DViewer) => {
      el.exportResolution = 'viewport';
      el.resolution = '1';
      await el.updateComplete;
    });
    const original = await canvas.evaluate((el: HTMLCanvasElement) => {
      const { width, height } = el.getBoundingClientRect();
      return { css: [width, height], pixels: [el.width, el.height] };
    });
    expect(original.pixels).toEqual(original.css);
    const expected = original.css.map(size => Math.round(size * 2));

    await viewer.evaluate((el: Live2DViewer) => el.startRecording());
    expect(await canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual(expected);
    const downloading = page.waitForEvent('download');
    await viewer.evaluate((el: Live2DViewer) => el.toggleRecording());
    const download = await downloading;
    expect(download.suggestedFilename()).toContain(`recording-${expected.join('x')}-`);
    expect((await stat((await download.path())!)).size).toBeGreaterThan(0);
  });
});

test.describe('small-screen viewport exports', () => {
  test.use({ deviceScaleFactor: 2, viewport: { width: 390, height: 720 } });

  test('Viewport snapshots exclude the controls sheet', async ({ page }) => {
    const viewer = page.getByTestId('viewer');
    const canvas = viewer.locator('canvas');
    await viewer.evaluate(async (el: Live2DViewer) => {
      el.exportResolution = 'viewport';
      el.resolution = '1';
      await el.updateComplete;
    });
    const originalPixels = await canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height]);
    const dimensions = await viewer.evaluate((el: Live2DViewer) => {
      const canvas = el.shadowRoot!.querySelector('canvas')!;
      const sheet = el.shadowRoot!.querySelector('aside')!;
      const rect = canvas.getBoundingClientRect();
      return {
        expected: [Math.round(rect.width * 2), Math.round((sheet.getBoundingClientRect().top - rect.top) * 2)],
        fullCanvasHeight: Math.round(rect.height * 2),
      };
    });
    expect(dimensions.expected[1]).toBeLessThan(dimensions.fullCanvasHeight);

    const downloading = page.waitForEvent('download');
    await viewer.evaluate((el: Live2DViewer) => el.captureScreenshot());
    const png = await readFile((await (await downloading).path())!);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)], JSON.stringify(dimensions)).toEqual(dimensions.expected);
    expect(await canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual(originalPixels);
  });
});
