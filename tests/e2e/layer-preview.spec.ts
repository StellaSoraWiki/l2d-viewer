import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { Application } from "pixi.js";
import type { CubismInternalModel, Live2DModel } from "untitled-pixi-live2d-engine/cubism";
import type { Live2DViewer } from "../../src/live2d-viewer";
import { loadFixture, supportsWebMRecording } from "./helpers";

type ViewerRuntime = {
  app: Application;
  currentModel: Live2DModel<CubismInternalModel>;
};

test("previews one layer by hover or keyboard and excludes it from captures", async ({ page, hasTouch }) => {
  test.skip(hasTouch, "Uses a mouse and keyboard");
  await loadFixture(page);
  const viewer = page.getByTestId("viewer");
  await viewer.evaluate(el => (el as unknown as ViewerRuntime).app.stop());
  const panel = viewer.locator("stellar-layers-panel");
  const toggle = panel.getByRole("button", { name: "Highlight layer on hover" });
  const highlighted = panel.locator("[data-previewed]");
  const rows = panel.getByRole("listitem");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await rows.first().hover();
  await expect(highlighted).toHaveCount(0);

  await toggle.press("Space");
  await toggle.press("Tab");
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
    await expect(page.getByTestId("status")).toContainText("Video export complete");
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
  const toggle = panel.getByRole("button", { name: "Highlight layer on hover" });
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
