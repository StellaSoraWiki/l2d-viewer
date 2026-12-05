import { expect, test, type Locator, type Page } from "@playwright/test";
import type { LayerChangeEvent, StellarLayersPanel } from "../../src/components/layers-panel/layers-panel";
import { gotoViewer, loadFixture } from "./helpers";

async function mountLayers(page: Page) {
  await gotoViewer(page);
  await page.evaluate(() => {
    const panel = document.createElement("stellar-layers-panel") as StellarLayersPanel;
    // Use a compact scrollport to exercise the gesture independently of the viewer.
    panel.style.cssText = `
      position: fixed;
      inset: 0 auto auto 0;
      width: 240px;
      z-index: 1000;
      background: white;
      --layers-max-height: 210px;
      --stellar-min-dense-touch-target: 32px;
    `;
    panel.layers = Array.from({ length: 20 }, (_, index) => ({
      id: String(index),
      name: `Layer ${index}`,
      visible: index !== 1,
      opacity: 1,
    }));
    panel.addEventListener("layer-change", event => {
      const change = (event as LayerChangeEvent).detail;
      panel.layers = panel.layers.map(layer => layer.id === change.id ? { ...layer, ...change } : layer);
    });
    document.body.append(panel);
  });
  return page.locator("body > stellar-layers-panel");
}

async function center(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
}

test("sweeps across mixed rows and back with a fixed visibility", async ({ page }) => {
  const panel = await mountLayers(page);
  const eyes = panel.getByRole("button", { name: "Visibility for Layer" });
  const first = await center(eyes.nth(0));
  const third = await center(eyes.nth(2));
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  // Jump over a row in one pointer move.
  await page.mouse.move(third.x, third.y);
  await page.mouse.move(first.x, first.y);
  await page.mouse.up();
  for (const index of [0, 1, 2]) await expect(eyes.nth(index)).toHaveAttribute("aria-pressed", "false");
  await expect(eyes.nth(3)).toHaveAttribute("aria-pressed", "true");

  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  await page.mouse.move(third.x, third.y);
  await page.mouse.up();
  for (const index of [0, 1, 2]) await expect(eyes.nth(index)).toHaveAttribute("aria-pressed", "true");
  await eyes.nth(0).click();
  await expect(eyes.nth(0)).toHaveAttribute("aria-pressed", "false");
  await eyes.nth(0).press("Space");
  await expect(eyes.nth(0)).toHaveAttribute("aria-pressed", "true");
});

test("touch sweeps auto-scroll at both edges and stop on release or cancellation", async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== "chromium" || !isMobile, "Requires Chromium touch input");
  const panel = await mountLayers(page);
  const list = panel.getByRole("region", { name: "Layers" });
  const eyes = panel.getByRole("button", { name: "Visibility for Layer" });
  const bounds = (await list.boundingBox())!;
  const first = await center(eyes.nth(0));
  const touch = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", point?: { x: number; y: number }) =>
    touch.send("Input.dispatchTouchEvent", { type, touchPoints: point ? [point] : [] });

  await eyes.nth(0).tap();
  await expect(eyes.nth(0)).toHaveAttribute("aria-pressed", "false");
  await eyes.nth(0).tap();
  await expect(eyes.nth(0)).toHaveAttribute("aria-pressed", "true");

  await send("touchStart", first);
  await send("touchMove", { x: first.x, y: Math.floor(bounds.y + bounds.height - 6) });
  await expect(eyes.nth(8)).toHaveAttribute("aria-pressed", "false");
  await send("touchEnd");
  const down = await list.evaluate(el => el.scrollTop);
  expect(down).toBeGreaterThan(0);
  await expect(eyes.nth(0)).toHaveAttribute("aria-pressed", "false");

  // Start the reverse sweep from a hidden row currently inside the scrollport.
  const start = await panel.evaluate(el => {
    const list = el.shadowRoot!.querySelector("section")!;
    const { top, bottom } = list.getBoundingClientRect();
    const row = [...list.querySelectorAll("[data-hidden-layer]")].find(row => {
      const rect = row.getBoundingClientRect();
      return rect.top > top + 32 && rect.bottom < bottom - 32;
    })!;
    const rect = row.querySelector("stellar-icon-button")!.getBoundingClientRect();
    return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) };
  });
  await send("touchStart", start);
  await send("touchMove", { x: start.x, y: Math.ceil(bounds.y + 6) });
  await expect(eyes.nth(0)).toHaveAttribute("aria-pressed", "true");
  await send("touchCancel");
  const stopped = await list.evaluate(el => el.scrollTop);
  expect(stopped).toBeLessThan(down);
  await list.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await list.evaluate(el => el.scrollTop)).toBe(stopped);

  await list.evaluate(el => { el.scrollTop = 0; });
  const rowNameX = Math.round(bounds.x + 35);
  await send("touchStart", { x: rowNameX, y: Math.round(bounds.y + 140) });
  await send("touchMove", { x: rowNameX, y: Math.round(bounds.y + 90) });
  await send("touchMove", { x: rowNameX, y: Math.round(bounds.y + 40) });
  await send("touchEnd");
  await expect.poll(() => list.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await expect(eyes.nth(0)).toHaveAttribute("aria-pressed", "true");
});

test("sweeps through a scrolling Layers list in a compact viewer embed", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await loadFixture(page);
  const viewer = page.getByTestId("viewer");
  await viewer.evaluate(el => {
    el.style.width = "360px";
    el.style.height = "280px";
  });

  const panel = viewer.locator("stellar-layers-panel");
  const controls = viewer.getByTestId("controls");
  await panel.evaluate(el => {
    const controls = el.parentElement!;
    // Show the heading and a few rows. The controls sheet clips the rest.
    controls.scrollTop += el.getBoundingClientRect().top - controls.getBoundingClientRect().top - 60;
  });
  const list = panel.getByRole("region", { name: "Layers" });
  const eyes = list.getByRole("button", { name: "Visibility for" });
  const first = await center(eyes.first());
  const listBox = (await list.boundingBox())!;
  const controlsBox = (await controls.boundingBox())!;
  const visibleBottom = controlsBox.y + controlsBox.height;
  expect(visibleBottom).toBeLessThan(listBox.y + listBox.height - 32);
  const belowFold = eyes.nth(8);
  expect((await belowFold.boundingBox())!.y).toBeGreaterThan(listBox.y + listBox.height);

  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  await page.mouse.move(first.x, visibleBottom - 6);
  await expect(belowFold).toHaveAttribute("aria-pressed", "false");
  await page.mouse.up();
  await expect(eyes.first()).toHaveAttribute("aria-pressed", "false");
});
