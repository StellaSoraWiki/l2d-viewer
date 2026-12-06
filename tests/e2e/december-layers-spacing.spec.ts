import { expect, test } from "@playwright/test";
import { loadFixture } from "./helpers";

test("December mobile Layers trims the top inset and keeps its header fixed", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("l2d-viewer:edition", "december"));
  await loadFixture(page);
  const shell = page.getByTestId("controls");
  const content = shell.locator(".december-content");
  const inset = async (target: typeof content) => (await target.boundingBox())!.y - (await content.boundingBox())!.y;
  await shell.locator("#viewer-tab-layers").click();
  const layers = shell.locator("#viewer-panel-layers");
  const header = layers.locator("stellar-panel-header");
  expect(await inset(header)).toBe(4);
  await page.screenshot({ path: testInfo.outputPath("december-layers-mobile.png") });
  const list = layers.getByRole("list");
  const top = (await header.boundingBox())!.y;
  await list.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect.poll(() => list.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  expect((await header.boundingBox())!.y).toBe(top);
  expect(await content.evaluate(el => el.scrollTop)).toBe(0);
});
