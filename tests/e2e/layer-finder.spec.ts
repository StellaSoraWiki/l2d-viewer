import { expect, test, type Locator } from "@playwright/test";

import { loadFixture } from "./helpers";

async function overlappingArtwork(viewer: Locator) {
  return viewer.evaluate(el => {
    const rect = el.getBoundingClientRect();
    const controls = el.shadowRoot!.querySelector("aside")!.getBoundingClientRect();
    const hit = Reflect.get(el, "layerHits").bind(el) as (x: number, y: number) => string[];
    const compact = rect.width < 768;
    const left = compact ? rect.left : controls.right;
    const bottom = compact ? controls.top : rect.bottom;
    for (let y = Math.floor(bottom) - 2; y >= rect.top; y -= 4) {
      for (let x = Math.floor(rect.right) - 2; x >= left; x -= 4) {
        const ids = hit(x, y);
        if (ids.length > 1) return { x, y, ids };
      }
    }
    throw new Error("Expected overlapping visible artwork in the fixture");
  });
}

test("finds and cycles visible layers while keeping the camera fixed", async ({ page }) => {
  await page.setViewportSize({ width: 1150, height: 850 });
  await loadFixture(page);
  const viewer = page.getByTestId("viewer");
  await viewer.getByRole("button", { name: "Stop playback" }).click();
  const { x, y, ids } = await overlappingArtwork(viewer);
  const finder = viewer.getByRole("button", { name: "Find layer in viewport" });
  const controls = viewer.getByTestId("controls");
  const viewport = viewer.getByTestId("viewport");
  const row = viewer.locator("[data-finder-highlight]");
  await finder.click();
  await expect(finder).toHaveAttribute("aria-pressed", "true");
  await expect(viewport).toHaveCSS("cursor", "crosshair");
  await controls.evaluate(el => { el.scrollTop = 0; });
  await page.mouse.move(x, y);
  await expect(row).toHaveAttribute("data-layer-id", ids[0]);
  const list = viewer.locator("stellar-layers-panel").getByRole("list");
  expect(await list.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  expect(await controls.evaluate(el => el.scrollTop)).toBeGreaterThan(0);

  await page.keyboard.down("Control");
  await page.keyboard.down("Alt");
  for (const id of [...ids, ids[0]]) {
    await page.mouse.click(x, y);
    await expect(row).toHaveAttribute("data-layer-id", id);
  }
  await page.mouse.click(x, y);
  await page.keyboard.up("Alt");
  await page.keyboard.up("Control");
  await page.mouse.click(x, y);
  await expect(finder).toHaveAttribute("aria-pressed", "false");
  await expect(row).toHaveAttribute("data-layer-id", ids[1]);
  await expect(row).toHaveCount(0);

  await finder.click();
  await page.mouse.move(x, y);
  await expect(row).toHaveCount(1);
  const scroll = await controls.evaluate(el => el.scrollTop);
  await page.mouse.click(1148, 848);
  await expect(finder).toHaveAttribute("aria-pressed", "false");
  await expect(row).toHaveCount(0);
  expect(await controls.evaluate(el => el.scrollTop)).toBe(scroll);

  await finder.click();
  await page.keyboard.press("Escape");
  await expect(finder).toHaveAttribute("aria-pressed", "false");
});

test("keeps frozen touch choices inside a compact embed after lifting", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await loadFixture(page);
  const viewer = page.getByTestId("viewer");
  await viewer.getByRole("button", { name: "Stop playback" }).click();
  await viewer.evaluate(el => {
    el.style.width = "360px";
    el.style.height = "320px";
    el.style.margin = "25px";
  });
  const finder = viewer.getByRole("button", { name: "Find layer in viewport" });
  await finder.click();
  const { x, y, ids } = await overlappingArtwork(viewer);
  const viewport = viewer.getByTestId("viewport");
  const point = { pointerType: "touch", pointerId: 8, clientX: x, clientY: y, isPrimary: true };
  const canvas = viewport.locator("canvas");
  const boundsBefore = await canvas.boundingBox();
  const cameraBefore = await viewer.evaluate(el => [el.panX, el.panY, el.scale]);
  await viewport.dispatchEvent("pointerdown", point);
  const menu = viewer.getByRole("menu", { name: "Layers at this point" });
  await expect(menu).toBeVisible();
  await viewport.dispatchEvent("pointerup", point);
  const options = menu.getByRole("menuitem");
  await expect(options).toHaveCount(ids.length);
  const rect = (await menu.boundingBox())!;
  const embed = (await viewer.boundingBox())!;
  expect(rect.x).toBeGreaterThanOrEqual(embed.x - 1);
  expect(rect.y).toBeGreaterThanOrEqual(embed.y - 1);
  expect(rect.x + rect.width).toBeLessThanOrEqual(embed.x + embed.width + 1);
  expect(rect.y + rect.height).toBeLessThanOrEqual(embed.y + embed.height + 1);
  await expect(options.first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(options.nth(1)).toBeFocused();
  await options.nth(1).click();
  await expect(menu).toHaveCount(0);
  await expect(finder).toHaveAttribute("aria-pressed", "false");
  await expect(viewer.locator("[data-finder-highlight]")).toHaveAttribute("data-layer-id", ids[1]);
  expect(await canvas.boundingBox()).toEqual(boundsBefore);
  expect(await viewer.evaluate(el => [el.panX, el.panY, el.scale])).toEqual(cameraBefore);
});
