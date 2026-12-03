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

test('zoomed mobile framing uses the visible viewport above the sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 340 });
  const viewer = page.getByTestId('viewer');
  await viewer.evaluate((el: Live2DViewer) => {
    el.exportResolution = '720p';
    el.scale = 6;
    el.panX = 20;
    el.panY = -30;
  });

  const guide = viewer.locator('.framing-overlay > div');
  await expect(guide).toBeVisible();
  const frame = (await guide.boundingBox())!;
  const host = (await viewer.boundingBox())!;
  const sheet = (await viewer.locator('aside').boundingBox())!;
  expect(frame.y + frame.height / 2).toBeCloseTo((host.y + sheet.y) / 2, 1);
  expect(frame.width / frame.height).toBeCloseTo(16 / 9, 2);

  const downloading = page.waitForEvent('download');
  const camera = await viewer.evaluate(async (el: Live2DViewer) => {
    const { currentModel: model } = el as unknown as { currentModel: { x: number; y: number } };
    const canvas = el.shadowRoot!.querySelector('canvas')!;
    const opening = el.shadowRoot!.querySelector('.framing-overlay > div')!.getBoundingClientRect();
    const viewport = canvas.getBoundingClientRect();
    const guideCenter = {
      x: (model.x + viewport.left - opening.left) / opening.width,
      y: (model.y + viewport.top - opening.top) / opening.height,
    };
    let snapshot = { x: 0, y: 0 };
    const toBlob = canvas.toBlob;
    canvas.toBlob = (...args) => {
      snapshot = { x: model.x / canvas.width, y: model.y / canvas.height };
      toBlob.call(canvas, ...args);
    };
    try {
      await el.captureScreenshot();
    } finally {
      delete (canvas as Partial<HTMLCanvasElement>).toBlob;
    }
    return { guideCenter, snapshot };
  });
  const png = await readFile((await (await downloading).path())!);
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1280, 720]);
  expect(await guide.boundingBox()).toEqual(frame);
  expect(camera.snapshot.x).toBeCloseTo(camera.guideCenter.x, 3);
  expect(camera.snapshot.y).toBeCloseTo(camera.guideCenter.y, 3);

  const canvas = viewer.locator('canvas');
  if (await supportsWebMRecording(canvas)) {
    const recording = await viewer.evaluate((el: Live2DViewer) => {
      el.startRecording();
      const { currentModel: model } = el as unknown as { currentModel: { x: number; y: number } };
      const canvas = el.shadowRoot!.querySelector('canvas')!;
      return { x: model.x / canvas.width, y: model.y / canvas.height };
    });
    expect(recording.x).toBeCloseTo(camera.snapshot.x, 4);
    expect(recording.y).toBeCloseTo(camera.snapshot.y, 4);
    await expect(guide).toBeHidden();
    const preview = (await canvas.boundingBox())!;
    expect(preview.x).toBeCloseTo(frame.x, 1);
    expect(preview.y).toBeCloseTo(frame.y, 1);
    expect(preview.width).toBeCloseTo(frame.width, 1);
    expect(preview.height).toBeCloseTo(frame.height, 1);
    await viewer.evaluate((el: Live2DViewer) => el.toggleRecording());
  }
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
    await viewer.evaluate((el: Live2DViewer) => {
      el.exportResolution = 'viewport';
    });
    await viewer.locator('summary').filter({ hasText: 'Advanced' }).click();
    await viewer.locator('#displayResolutionSelect').selectOption('1');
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
