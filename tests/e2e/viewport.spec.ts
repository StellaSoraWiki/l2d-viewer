import { test, expect } from '@playwright/test';
import { loadFixture, dispatchPinchZoom, dispatchPointerPan, dispatchWheelZoom } from './helpers';

import type { Live2DViewer } from '../../src/live2d-viewer';

test.describe('Viewport interactions', () => {
  test('diagonal up left pan', async ({ page }) => {
    await loadFixture(page);
    const viewer = page.getByTestId('viewer');
    const before = await viewer.evaluate((el: Live2DViewer) => ({ x: el.panX, y: el.panY }));
    await dispatchPointerPan(page, 100, 100);
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.panX)).toBeGreaterThan(before.x);
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.panY)).toBeGreaterThan(before.y);
  });

  test('two pointer pinch zoom changes scale', async ({ page }) => {
    await loadFixture(page);
    const viewer = page.getByTestId('viewer');
    const before = await viewer.evaluate((el: Live2DViewer) => el.scale);
    await dispatchPinchZoom(page, 1.8); // zoom in  
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.scale)).toBeGreaterThan(before);
    await dispatchPinchZoom(page, 0.6); // zoom out
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.scale)).toBeLessThan(before * 1.8);
  });

  test('mouse scroll wheel zoom changes scale', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit' && test.info().project.name.includes('Mobile'), 'mouse wheel not supported on mobile WebKit - covered by pinch test');
    await loadFixture(page);
    const viewer = page.getByTestId('viewer');
    const before = await viewer.evaluate((el: Live2DViewer) => el.scale);
    await dispatchWheelZoom(page, -200); // zoom in
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.scale)).toBeGreaterThan(before);
    await dispatchWheelZoom(page, 400); // zoom out
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.scale)).toBeLessThan(before * 1.5);
  });

  test('mouse wheel zoom keeps the model point under the cursor anchored', async ({ page, browserName, isMobile }) => {
    await loadFixture(page);
    const viewer = page.getByTestId('viewer');

    const cursor = await viewer.evaluate((el: Live2DViewer) => {
      const vp = el.shadowRoot!.querySelector('#viewport') as HTMLElement;
      const r = vp.getBoundingClientRect();
      return { x: Math.round(r.left + r.width * 0.3), y: Math.round(r.top + r.height * 0.35) };
    });

    const sample = (point: { x: number; y: number }) =>
      viewer.evaluate((el: Live2DViewer, p) => {
        const model = (el as unknown as {
          currentModel: { toLocal: (point: { x: number; y: number }) => { x: number; y: number } };
        }).currentModel;
        const r = el.getBoundingClientRect();
        const local = model.toLocal({ x: p.x - r.left, y: p.y - r.top });
        return { x: local.x, y: local.y, scale: el.scale };
      }, point);

    const before = await sample(cursor);
    if (browserName === 'webkit' && isMobile) {
      await viewer.getByTestId('viewport').evaluate((viewport, { x, y }) => {
        viewport.dispatchEvent(new WheelEvent('wheel', {
          clientX: x, clientY: y, deltaY: -200, bubbles: true, cancelable: true,
        }));
      }, cursor);
    } else {
      await page.mouse.move(cursor.x, cursor.y);
      await page.mouse.wheel(0, -200);
    }
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.scale)).toBeGreaterThan(before.scale);
    const after = await sample(cursor);

    expect(Math.abs(after.x - before.x)).toBeLessThan(2);
    expect(Math.abs(after.y - before.y)).toBeLessThan(2);
  });

  test('keeps shortcuts scoped to the focused compact viewer', async ({ page }) => {
    await loadFixture(page);
    const viewer = page.getByTestId('viewer');
    await viewer.evaluate((el: Live2DViewer) => {
      el.style.width = '380px';
      let imports = 0;
      el.shadowRoot!.querySelector('#zipInput')!.addEventListener('click', event => {
        event.preventDefault();
        el.dataset.imports = String(++imports);
      });
      const outside = document.createElement('button');
      outside.textContent = 'Outside viewer';
      el.after(outside);
    });

    const record = viewer.locator('.small-screen-actions [data-testid="record-action"]');
    const hint = record.locator('kbd');
    await expect(record).toBeVisible();
    await expect(hint).toHaveText('R');

    await page.getByRole('button', { name: 'Outside viewer' }).focus();
    await page.keyboard.press('i');
    await expect(viewer).not.toHaveAttribute('data-imports', /.+/);

    const viewport = viewer.getByTestId('viewport');
    await viewport.focus();
    if (await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches)) {
      await expect(hint).toBeVisible();
    } else {
      await expect(hint).toBeHidden();
    }
    await page.keyboard.press('Control+i');
    await expect(viewer).not.toHaveAttribute('data-imports', /.+/);
    await page.keyboard.press('Shift+i');
    await expect(viewer).toHaveAttribute('data-imports', '1');

    await viewer.evaluate(el => {
      const input = document.createElement('input');
      input.setAttribute('aria-label', 'Shortcut test input');
      el.shadowRoot!.append(input);
    });
    const input = viewer.getByRole('textbox', { name: 'Shortcut test input' });
    await input.focus();
    await page.keyboard.press('i');
    await expect(input).toHaveValue('i');
    await expect(viewer).toHaveAttribute('data-imports', '1');
  });

  test('keyboard pan and zoom', async ({ page }) => {
    await loadFixture(page);
    const viewer = page.getByTestId('viewer');
    await viewer.getByTestId('viewport').focus();
    const before = await viewer.evaluate((el: Live2DViewer) => ({ x: el.panX, y: el.panY, s: el.scale }));

    await page.keyboard.down('KeyA');
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.panX)).toBeGreaterThan(before.x);
    await page.keyboard.up('KeyA');

    await page.keyboard.down('KeyD');
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.panX)).toBeLessThan(before.x);
    await page.keyboard.up('KeyD');

    await page.keyboard.down('KeyW');
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.panY)).toBeGreaterThan(before.y);
    await page.keyboard.up('KeyW');

    await page.keyboard.down('KeyS');
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.panY)).toBeLessThan(before.y);
    await page.keyboard.up('KeyS');

    await page.keyboard.down('Equal');
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.scale)).toBeGreaterThan(before.s);
    await page.keyboard.up('Equal');

    await page.keyboard.down('Minus');
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.scale)).toBeLessThan(before.s);
    await page.keyboard.up('Minus');
  });

  test('keyboard pan arrow keys argument', async ({ page }) => {
    await loadFixture(page);
    const viewer = page.getByTestId('viewer');
    await viewer.evaluate((el: Live2DViewer) => {
      el.enableArrowKeyPan = true;
    });
    await viewer.getByTestId('viewport').focus();
    const before = await viewer.evaluate((el: Live2DViewer) => ({ x: el.panX, y: el.panY, s: el.scale }));

    await page.keyboard.down('ArrowLeft');
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.panX)).toBeGreaterThan(before.x);
    await page.keyboard.up('ArrowLeft');

    await page.keyboard.down('ArrowRight');
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.panX)).toBeLessThan(before.x);
    await page.keyboard.up('ArrowRight');

    await page.keyboard.down('ArrowUp');
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.panY)).toBeGreaterThan(before.y);
    await page.keyboard.up('ArrowUp');

    await page.keyboard.down('ArrowDown');
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.panY)).toBeLessThan(before.y);
    await page.keyboard.up('ArrowDown');
  });

  test('camera inputs and reset', async ({ page }) => {
    await loadFixture(page);
    const viewer = page.getByTestId('viewer');
    await viewer.evaluate((el: Live2DViewer) => { el.panX = 50; el.panY = -30; el.scale = 1.5; });
    await viewer.getByTestId('reset-action').locator('button').click();
    const vals = await viewer.evaluate((el: Live2DViewer) => ({ x: el.panX, y: el.panY, s: el.scale }));
    expect(vals).toEqual({ x: 0, y: 0, s: 0.9 });
  });

  test('fullscreen toggle via button', async ({ page }) => {
    await loadFixture(page);
    const viewer = page.getByTestId('viewer');
    await viewer.evaluate((el: Live2DViewer) => {
      // stub el.requestFullscreen
      el.requestFullscreen = function () {
        Object.defineProperty(document, 'fullscreenElement', { value: el, configurable: true });
        document.dispatchEvent(new Event('fullscreenchange'));
        return Promise.resolve();
      };
    });
    // stub document.exitFullscreen
    await page.evaluate(() => {
      document.exitFullscreen = () => {
        Object.defineProperty(document, 'fullscreenElement', { value: null, configurable: true });
        document.dispatchEvent(new Event('fullscreenchange'));
        return Promise.resolve();
      };
    });
    const btn = viewer.getByTestId('fullscreen-action').filter({ visible: true }).locator('button');
    await btn.click();
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.isFullscreen)).toBe(true);
    await btn.click();
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.isFullscreen)).toBe(false);
  });

  test('fullscreen toggle via keyboard shortcut', async ({ page }) => {
    await loadFixture(page);
    const viewer = page.getByTestId('viewer');
    await viewer.evaluate((el: Live2DViewer) => {
      el.requestFullscreen = function () {
        Object.defineProperty(document, 'fullscreenElement', { value: el, configurable: true });
        document.dispatchEvent(new Event('fullscreenchange'));
        return Promise.resolve();
      };
    });
    await page.evaluate(() => {
      document.exitFullscreen = () => {
        Object.defineProperty(document, 'fullscreenElement', { value: null, configurable: true });
        document.dispatchEvent(new Event('fullscreenchange'));
        return Promise.resolve();
      };
    });
    await viewer.getByTestId('viewport').focus();
    await page.keyboard.press('KeyF');
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.isFullscreen)).toBe(true);
    await page.keyboard.press('KeyF');
    await expect.poll(async () => await viewer.evaluate((el: Live2DViewer) => el.isFullscreen)).toBe(false);
  });
});

test('December touch tracking, pan mode and pinch keep their gestures separate', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('l2d-viewer:edition', 'december'));
  await loadFixture(page);
  const viewer = page.getByTestId('viewer');
  const result = await viewer.evaluate((el: Live2DViewer) => {
    const viewer = el as any;
    const model = viewer.currentModel;
    const focus = model.internalModel.focusController;
    const viewport = el.shadowRoot!.querySelector('#viewport')!;
    const rect = viewport.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const dispatch = (type: string, id: number, px: number, py: number) => viewport.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: id, clientX: px, clientY: py, bubbles: true }));
    viewer.setMouseTracking(true);
    const originalModel = viewer.currentModel;
    const pan = [el.panX, el.panY];
    dispatch('pointerdown', 1, x, y);
    dispatch('pointermove', 1, x + 80, y + 40);
    const tracking = [focus.targetX, focus.targetY];
    const trackedPan = [el.panX, el.panY];
    dispatch('pointerdown', 2, x - 40, y);
    const neutralDuringPinch = [focus.targetX, focus.targetY];
    const scale = el.scale;
    dispatch('pointermove', 2, x - 100, y);
    const pinchedScale = el.scale;
    dispatch('pointerup', 2, x - 100, y);
    dispatch('pointercancel', 1, x + 80, y + 40);
    const neutralAfterCancel = [focus.targetX, focus.targetY];
    viewer.setPanViewport(true);
    const beforePan = [el.panX, el.panY];
    dispatch('pointerdown', 3, x, y);
    dispatch('pointermove', 3, x + 80, y + 40);
    dispatch('pointerup', 3, x + 80, y + 40);
    const afterPan = [el.panX, el.panY];
    viewer.setMouseTracking(false);
    return { tracking, pan, trackedPan, neutralDuringPinch, neutralAfterCancel, scale, pinchedScale, beforePan, afterPan, sameModel: originalModel === viewer.currentModel, autoFocus: model.automator.autoFocus };
  });
  expect(result.tracking.some((v: number) => Math.abs(v) > 0.01)).toBe(true);
  expect(result.trackedPan).toEqual(result.pan);
  expect(result.neutralDuringPinch).toEqual([0, 0]);
  expect(result.neutralAfterCancel).toEqual([0, 0]);
  expect(result.pinchedScale).toBeGreaterThan(result.scale);
  expect(result.afterPan).not.toEqual(result.beforePan);
  expect(result.sameModel).toBe(true);
  expect(result.autoFocus).toBe(false);
});
