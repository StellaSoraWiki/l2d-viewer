import { expect, test } from "@playwright/test";
import { loadFixture } from "./helpers";

test("Camera controls preview quality independently of export framing", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("l2d-viewer:flag:december-ui", "true"));
  await loadFixture(page);
  const viewer = page.getByTestId("viewer");
  await viewer.locator("#viewer-tab-viewport").click();
  const camera = viewer.locator("#viewer-panel-viewport");
  const preview = camera.getByTestId("preview-resolution-group");
  const exports = camera.getByTestId("export-resolution-group");
  const guide = viewer.locator(".framing-overlay");

  await expect(guide).toBeHidden();
  await exports.locator('stellar-button[value="720p"]').click();
  await expect(guide).toBeVisible();
  await preview.locator('stellar-button[value="0.5"]').click();
  await expect(viewer).toHaveJSProperty("resolution", "0.5");
  await expect(viewer).toHaveJSProperty("exportResolution", "720p");
  await expect(guide).toBeVisible();

  await camera.getByTestId("framing-guide-group").locator('stellar-button[value="false"]').click();
  await expect(guide).toBeHidden();
  await camera.getByTestId("framing-guide-group").locator('stellar-button[value="true"]').click();
  await expect(guide).toBeVisible();
  await exports.locator('stellar-button[value="viewport"]').click();
  await expect(guide).toBeHidden();
});

test.describe("on a touch-capable device", () => {
  test.use({ hasTouch: true });

  test("the action bar pan toggle follows tracking and resets when disabled", async ({ page }, testInfo) => {
    await page.addInitScript(() => localStorage.setItem("l2d-viewer:flag:december-ui", "true"));
    await loadFixture(page);
    const viewer = page.getByTestId("viewer");
    await viewer.locator("#viewer-tab-viewport").click();

    const tracking = viewer.getByTestId("pointer-tracking-group");
    const pan = viewer.getByTestId("pan-viewport-action").getByRole("button");
    await expect(pan).toBeHidden();
    await tracking.locator('stellar-button[value="true"]').click();
    await expect(pan).toHaveAttribute("aria-pressed", "false");
    await page.screenshot({ path: testInfo.outputPath("camera-panning-off.png") });
    await pan.click();
    await expect(pan).toHaveAttribute("aria-pressed", "true");
    await page.screenshot({ path: testInfo.outputPath("camera-panning-on.png") });
    await tracking.locator('stellar-button[value="false"]').click();
    await expect(pan).toBeHidden();
    await tracking.locator('stellar-button[value="true"]').click();
    await expect(pan).toHaveAttribute("aria-pressed", "false");
  });
});
