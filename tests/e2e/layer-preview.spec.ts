import { expect, test, type Locator } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { Application } from "pixi.js";
import type { CubismInternalModel, Live2DModel } from "untitled-pixi-live2d-engine/cubism";
import type { StellarLayersPanel } from "../../src/components/layers-panel/layers-panel";
import type { Live2DViewer } from "../../src/live2d-viewer";
import { loadFixture, supportsWebMRecording } from "./helpers";

type ViewerRuntime = {
  app: Application;
  currentModel: Live2DModel<CubismInternalModel>;
};

test("resizes layer rows in both directions and skips motion when requested", async ({ page }) => {
  await loadFixture(page);
  const viewer = page.getByTestId("viewer");
  const panel = viewer.locator("stellar-layers-panel");
  const toggle = panel.getByRole("button", { name: "Highlight layers" });

  const toggleAndMeasure = () => toggle.evaluate(async button => {
    const panel = (button.getRootNode() as ShadowRoot).host.getRootNode() as ShadowRoot;
    const layers = panel.host as StellarLayersPanel;
    const viewer = (layers.getRootNode() as ShadowRoot).host as Live2DViewer;
    const list = panel.querySelector("stellar-list")!;
    const row = list.querySelectorAll("stellar-list-item")[1];
    const measure = () => {
      const { top, height } = row.getBoundingClientRect();
      return { top: top - list.getBoundingClientRect().top, height };
    };
    const before = measure();
    (button as HTMLButtonElement).click();
    await viewer.updateComplete;
    await layers.updateComplete;
    await new Promise(requestAnimationFrame);
    const animation = row.getAnimations()[0];
    if (animation) animation.currentTime = 0;
    const start = measure();
    animation?.finish();
    return { before, start, end: measure(), animated: !!animation };
  });

  for (const direction of [1, -1]) {
    const { before, start, end, animated } = await toggleAndMeasure();
    expect(animated).toBe(true);
    expect(start.top).toBeCloseTo(before.top, 1);
    expect(start.height).toBeCloseTo(before.height, 1);
    expect(direction * (end.top - before.top)).toBeGreaterThan(0);
    expect(direction * (end.height - before.height)).toBeGreaterThan(0);
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  const { before, start, end, animated } = await toggleAndMeasure();
  expect(animated).toBe(false);
  expect(start).toEqual(end);
  expect(end.height).toBeGreaterThan(before.height);
});

test("previews one layer by hover or keyboard and excludes it from captures", async ({ page, hasTouch }) => {
  test.skip(hasTouch, "Uses a mouse and keyboard");
  await loadFixture(page);
  const viewer = page.getByTestId("viewer");
  await viewer.evaluate(el => (el as unknown as ViewerRuntime).app.stop());
  const panel = viewer.locator("stellar-layers-panel");
  const toggle = panel.getByRole("button", { name: "Highlight layers" });
  const highlighted = panel.locator("[data-previewed]");
  const rows = panel.getByRole("listitem");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await rows.first().hover();
  await expect(highlighted).toHaveCount(0);

  await toggle.press("Space");
  await toggle.press("Tab");
  await expect(panel.getByRole("button", { name: "Find layer in viewport" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(rows.first()).toHaveAttribute("data-previewed", "");
  await rows.nth(1).hover();
  await expect(highlighted).toHaveCount(1);
  await expect(rows.nth(1)).toHaveAttribute("data-previewed", "");
  await page.mouse.move(1, 1);
  await expect(rows.first()).toHaveAttribute("data-previewed", "");

  await toggle.press("Space");
  await expect(highlighted).toHaveCount(0);
  const name = await viewer.evaluate(el => {
    const { currentModel } = el as unknown as ViewerRuntime;
    const { parts, drawables } = currentModel.internalModel.coreModel.getModel();
    const index = drawables.opacities.findIndex((opacity, i) =>
      opacity > 0 && drawables.parentPartIndices[i] >= 0,
    );
    if (index < 0) throw new Error("Fixture has no visible drawable with a parent part");
    return parts.ids[drawables.parentPartIndices[index]];
  });
  const row = rows.filter({ has: page.getByRole("button", { name: `Visibility for ${name}`, exact: true }) });
  const displayFrame = () => viewer.evaluate(el => {
    const { app } = el as unknown as ViewerRuntime;
    app.render();
    return app.canvas.toDataURL();
  });
  const screenshot = async () => {
    const download = page.waitForEvent("download");
    await viewer.evaluate((el: Live2DViewer) => el.captureScreenshot());
    return readFile((await (await download).path())!);
  };

  await row.scrollIntoViewIfNeeded();
  const normal = await displayFrame();
  const cleanScreenshot = await screenshot();
  await toggle.click();
  await row.locator(".layer-name").hover();
  await page.mouse.down();
  await page.mouse.move(1, 1);
  await expect(highlighted).toHaveCount(0);
  await page.mouse.up();
  await row.hover();
  await expect(row).toHaveAttribute("data-previewed", "");
  expect(await displayFrame()).not.toBe(normal);
  expect((await screenshot()).equals(cleanScreenshot)).toBe(true);
  expect(await displayFrame()).not.toBe(normal);

  if (await supportsWebMRecording(viewer.locator("canvas"))) {
    const recorded = await viewer.evaluate((el: Live2DViewer) => {
      const { app } = el as unknown as ViewerRuntime;
      el.startRecording();
      app.render();
      const during = app.canvas.toDataURL();
      el.toggleRecording();
      return during;
    });
    expect(recorded === `data:image/png;base64,${cleanScreenshot.toString("base64")}`).toBe(true);
    await expect(page.getByTestId("status")).toContainText("Video exported");
  }

  const visibility = row.getByRole("button", { name: `Visibility for ${name}` });
  await visibility.click();
  await expect(visibility).toHaveAttribute("aria-pressed", "false");
  const hidden = await displayFrame();
  await toggle.click();
  expect(await displayFrame()).toBe(hidden);
});

test("holds and clears the preview by tapping names in a compact embed", async ({ page, hasTouch }) => {
  test.skip(!hasTouch, "Uses touch input");
  await loadFixture(page);
  const viewer = page.getByTestId("viewer");
  await viewer.evaluate(el => { el.style.width = "280px"; });
  await viewer.evaluate(el => (el as unknown as ViewerRuntime).app.stop());
  const panel = viewer.locator("stellar-layers-panel");
  const toggle = panel.getByRole("button", { name: "Highlight layers" });
  const rows = panel.getByRole("listitem");
  const first = rows.first().locator(".layer-name");
  const second = rows.nth(1).locator(".layer-name");
  const highlighted = panel.locator("[data-previewed]");

  await toggle.tap();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  const header = (await panel.locator('[part="header"]').boundingBox())!;
  expect(header.x + header.width).toBeLessThanOrEqual(280);
  await first.tap();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await expect(rows.first()).toHaveAttribute("data-previewed", "");
  await second.tap();
  await expect(second).toHaveAttribute("aria-pressed", "true");
  await expect(first).toHaveAttribute("aria-pressed", "false");
  await expect(highlighted).toHaveCount(1);
  await second.tap();
  await expect(highlighted).toHaveCount(0);

  await rows.nth(1).getByRole("spinbutton").tap();
  await expect(highlighted).toHaveCount(0);
  const visibility = rows.nth(1).getByRole("button", { name: /^Visibility for / });
  await visibility.tap();
  await expect(visibility).toHaveAttribute("aria-pressed", "false");
  await expect(highlighted).toHaveCount(0);
});

test("sweeps directly across layer names and preserves scrolling when preview is off", async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== "chromium" || !isMobile, "Requires Chromium touch input");
  await loadFixture(page);
  const viewer = page.getByTestId("viewer");
  const panel = viewer.locator("stellar-layers-panel");
  await panel.evaluate(el => el.scrollIntoView({ block: "end" }));
  const scrollport = panel.getByRole("list");
  const rows = panel.getByRole("listitem");
  const highlighted = panel.locator("[data-previewed]");
  const touch = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", point?: { x: number; y: number }) =>
    touch.send("Input.dispatchTouchEvent", { type, touchPoints: point ? [point] : [] });
  const center = async (locator: Locator) => {
    const box = (await locator.boundingBox())!;
    return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
  };

  const toggle = panel.getByRole("button", { name: "Highlight layers" });
  await toggle.tap();
  const first = rows.first().locator(".layer-name");
  await rows.first().evaluate(async row => {
    await new Promise(requestAnimationFrame);
    await Promise.all(row.getAnimations().map(animation => animation.finished));
  });
  const target = (await first.boundingBox())!;
  const rowWidth = (await rows.first().boundingBox())!.width;
  expect(target.width).toBeGreaterThan(rowWidth / 2);
  expect(target.height).toBeGreaterThanOrEqual(44);

  await first.tap();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  const start = await center(first);
  const second = await center(rows.nth(1).locator(".layer-name"));
  const fourth = await center(rows.nth(3).locator(".layer-name"));
  await send("touchStart", start);
  await send("touchMove", second);
  await expect(rows.nth(1)).toHaveAttribute("data-previewed", "");
  await send("touchMove", fourth);
  await expect(rows.nth(3)).toHaveAttribute("data-previewed", "");
  await send("touchMove", second);
  await expect(rows.nth(1)).toHaveAttribute("data-previewed", "");
  await send("touchEnd");
  await expect(rows.first()).toHaveAttribute("data-previewed", "");
  await expect(first).toHaveAttribute("aria-pressed", "true");

  await send("touchStart", start);
  const bounds = (await scrollport.boundingBox())!;
  await send("touchMove", { x: start.x, y: Math.floor(bounds.y + bounds.height - 4) });
  await expect.poll(() => scrollport.evaluate(el => el.scrollTop)).toBeGreaterThan(44);
  await send("touchCancel");
  await expect(rows.first()).toHaveAttribute("data-previewed", "");
  await expect(panel.locator("[data-hidden-layer]")).toHaveCount(0);
  await expect(rows.nth(1).getByRole("spinbutton")).toHaveValue("100");

  await scrollport.evaluate(el => { el.scrollTop = 0; });
  await first.tap();
  await expect(highlighted).toHaveCount(0);
  await toggle.tap();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  const label = await center(rows.nth(2).locator('[slot="label"]'));
  await send("touchStart", label);
  await send("touchMove", { x: label.x, y: label.y - 60 });
  await send("touchMove", { x: label.x, y: label.y - 105 });
  await send("touchEnd");
  await expect.poll(() => scrollport.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await expect(highlighted).toHaveCount(0);

  await scrollport.evaluate(el => { el.scrollTop = 0; });
  await toggle.tap();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  const opacity = rows.first().getByRole("spinbutton");
  await opacity.fill("35");
  await opacity.press("Enter");
  const firstEye = rows.first().getByRole("button", { name: /^Visibility for / });
  const secondEye = rows.nth(1).getByRole("button", { name: /^Visibility for / });
  await send("touchStart", await center(firstEye));
  await send("touchMove", await center(secondEye));
  await send("touchEnd");
  await expect(firstEye).toHaveAttribute("aria-pressed", "false");
  await expect(secondEye).toHaveAttribute("aria-pressed", "false");
  await expect(highlighted).toHaveCount(0);

  await panel.getByRole("button", { name: "Reset layers" }).tap();
  await panel.getByRole("button", { name: "Reset", exact: true }).tap();
  await expect(firstEye).toHaveAttribute("aria-pressed", "true");
  await expect(secondEye).toHaveAttribute("aria-pressed", "true");
  await expect(opacity).toHaveValue("100");
  await expect(highlighted).toHaveCount(0);
});

test("limits motion to scrolled-in rows and keeps offscreen controls reachable", async ({ page, hasTouch }) => {
  test.skip(hasTouch, "Uses sequential keyboard navigation");
  await loadFixture(page);
  const viewer = page.getByTestId("viewer");
  await viewer.evaluate(el => {
    const panel = document.createElement("stellar-layers-panel");
    panel.id = "long-layer-list";
    panel.style.setProperty("--layers-max-height", "170px");
    panel.layers = Array.from({ length: 150 }, (_, index) => ({
      id: String(index), name: `Layer ${index}`, opacity: 1, visible: true,
    }));
    el.shadowRoot!.append(panel);
  });
  const panel = viewer.locator("#long-layer-list");
  const result = await panel.evaluate(async (el: StellarLayersPanel) => {
    await el.updateComplete;
    const list = el.shadowRoot!.querySelector("stellar-list")!;
    const rows = Array.from(list.querySelectorAll("stellar-list-item"));
    const visible = () => {
      const top = list.getBoundingClientRect().top + list.clientTop;
      const bottom = top + list.clientHeight;
      return rows.filter(row => {
        const rect = row.getBoundingClientRect();
        return rect.bottom > top && rect.top < bottom;
      });
    };

    // Scroll and toggle in the same turn, before the scroll event is delivered.
    list.scrollTop = 10;
    const before = visible();
    el.previewEnabled = true;
    await el.updateComplete;
    const animated = rows.filter(row => row.getAnimations().length);
    const partialRowAnimated = animated.includes(rows[0]);

    el.highlightedLayer = "120";
    el.centerLayer("120");
    await el.updateComplete;
    const target = rows[120];
    const targetBounds = target.getBoundingClientRect();
    const listBounds = list.getBoundingClientRect();
    return {
      partialRowAnimated,
      animatedCount: animated.length,
      onlyVisibleAnimated: animated.every(row => before.includes(row)),
      centered: Math.abs(targetBounds.top + targetBounds.height / 2 - listBounds.top - list.clientHeight / 2) < 1,
      previewLabel: target.querySelector("button")?.textContent,
      highlightApplied: target.hasAttribute("data-finder-highlight"),
      staleMotion: rows.some(row => row.getAnimations().length),
    };
  });
  expect(result).toMatchObject({
    partialRowAnimated: true,
    onlyVisibleAnimated: true,
    centered: true,
    previewLabel: "Layer 120",
    highlightApplied: true,
    staleMotion: false,
  });
  expect(result.animatedCount).toBeGreaterThan(1);

  const nextRow = panel.locator('[data-layer-id="121"]');
  const previousVisibility = panel.getByRole("button", { name: "Visibility for Layer 120", exact: true });
  await previousVisibility.focus();
  const startsOutsideScroller = await nextRow.evaluate(row => {
    const list = row.parentElement!;
    list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().bottom;
    return row.getBoundingClientRect().top >= list.getBoundingClientRect().top + list.clientHeight;
  });
  expect(startsOutsideScroller).toBe(true);
  await page.keyboard.press("Tab");
  await expect(nextRow.getByRole("button", { name: "Layer 121", exact: true })).toBeFocused();
});
