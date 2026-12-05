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
        if (el.shadowRoot!.elementFromPoint(x, y)?.tagName !== "CANVAS") continue;
        const ids = hit(x, y);
        if (ids.length > 1) return { x, y, ids };
      }
    }
    throw new Error("Expected overlapping visible artwork in the fixture");
  });
}

test("finds and cycles visible layers while keeping the camera fixed", async ({ page, browserName, isMobile }) => {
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
  const centeringError = async () => list.evaluate(el => {
    const row = el.querySelector("[data-finder-highlight]")!.getBoundingClientRect();
    const ideal = el.scrollTop + row.top + row.height / 2 -
      (el.getBoundingClientRect().top + el.clientHeight / 2);
    return Math.abs(el.scrollTop - Math.max(0, Math.min(el.scrollHeight - el.clientHeight, ideal)));
  });
  expect(await centeringError()).toBeLessThanOrEqual(1);

  await page.keyboard.down("Control");
  await page.keyboard.down("Alt");
  for (const id of [...ids, ids[0]]) {
    await page.mouse.click(x, y);
    await expect(row).toHaveAttribute("data-layer-id", id);
  }
  await page.mouse.click(x, y);
  await page.keyboard.up("Alt");
  await page.keyboard.up("Control");
  await expect(row).toHaveAttribute("data-layer-id", ids[1]);
  expect(await centeringError()).toBeLessThanOrEqual(1);
  await page.clock.install();
  await page.mouse.click(x, y);
  await expect(finder).toHaveAttribute("aria-pressed", "false");
  await expect(row).toHaveAttribute("data-layer-id", ids[1]);
  await page.clock.fastForward(5000);
  await expect(row).toHaveCount(0);

  await finder.click();
  await page.mouse.move(x, y);
  await expect(row).toHaveCount(1);
  const scroll = await controls.evaluate(el => el.scrollTop);
  const blank = await viewer.evaluate(el => {
    const hit = Reflect.get(el, "layerHits").bind(el) as (x: number, y: number) => string[];
    const bounds = el.getBoundingClientRect();
    for (let y = Math.floor(bounds.bottom) - 12; y > bounds.top; y -= 12) {
      for (let x = Math.floor(bounds.right) - 12; x > bounds.left; x -= 12) {
        if (el.shadowRoot!.elementFromPoint(x, y)?.tagName === "CANVAS" && !hit(x, y).length) return { x, y };
      }
    }
    throw new Error("Expected exposed blank canvas");
  });
  await page.mouse.click(blank.x, blank.y);
  await expect(finder).toHaveAttribute("aria-pressed", "false");
  await expect(row).toHaveCount(0);
  expect(await controls.evaluate(el => el.scrollTop)).toBe(scroll);

  await finder.click();
  await page.keyboard.press("Escape");
  await expect(finder).toHaveAttribute("aria-pressed", "false");

  // Hide the front layer through its row and check the same point picks the next layer.
  const front = viewer.locator(`[data-layer-id="${ids[0]}"]`);
  await front.getByRole("button", { name: /Visibility for/ }).click();
  await expect(front).toHaveAttribute("data-hidden-layer", "");
  await finder.click();
  await page.mouse.move(x, y);
  await expect(row).toHaveAttribute("data-layer-id", ids[1]);
  const camera = () => viewer.evaluate(el => [el.panX, el.panY, el.scale]);
  const initialCamera = await camera();
  if (browserName === "webkit" && isMobile) {
    await viewport.dispatchEvent("wheel", { deltaY: -120, cancelable: true });
  } else {
    await page.mouse.wheel(0, -120);
  }
  await viewport.focus();
  await page.keyboard.press("d");
  expect(await camera()).toEqual(initialCamera);
  await page.mouse.click(x, y);
  await expect(row).toHaveAttribute("data-layer-id", ids[1]);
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
  await expect(viewer.locator("[data-finder-highlight]")).toHaveAttribute("data-layer-id", ids[1]);
  await expect(menu).toHaveCount(0);
  await expect(finder).toHaveAttribute("aria-pressed", "false");
  expect(await canvas.boundingBox()).toEqual(boundsBefore);
  expect(await viewer.evaluate(el => [el.panX, el.panY, el.scale])).toEqual(cameraBefore);
});

test("keeps the reset dialog's Escape behavior while the finder is armed", async ({ page }) => {
  await loadFixture(page);
  const viewer = page.getByTestId("viewer");
  const finder = viewer.getByRole("button", { name: "Find layer in viewport" });
  const reset = viewer.getByRole("button", { name: "Reset layers" });

  await finder.click();
  await reset.click();
  const dialog = viewer.getByRole("dialog", { name: "Reset layers?" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(reset).toBeFocused();
  await expect(finder).toHaveAttribute("aria-pressed", "true");
});

test("handles real touch presses, competing fingers and keyboard dismissal", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Uses Chromium's native touch input through CDP");
  await page.setViewportSize({ width: 420, height: 780 });
  await loadFixture(page);
  const viewer = page.getByTestId("viewer");
  await viewer.getByRole("button", { name: "Stop playback" }).click();
  const finder = viewer.getByRole("button", { name: "Find layer in viewport" });
  const menu = viewer.getByRole("menu", { name: "Layers at this point" });
  const highlighted = viewer.locator("[data-finder-highlight]");
  const nextControl = viewer.getByRole("spinbutton", { name: /Opacity percent for/ }).first();
  const { x, y, ids } = await overlappingArtwork(viewer);
  const session = await page.context().newCDPSession(page);
  const firstTouch = { x, y, id: 0 };
  const secondTouch = { x: x - 15, y: y - 15, id: 1 };
  const camera = () => viewer.evaluate(el => [el.panX, el.panY, el.scale]);

  await finder.click();
  const initialCamera = await camera();
  // Deliver both fingers together so assertion latency can't turn the first
  // press into a completed hold before the second finger arrives.
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [firstTouch, secondTouch] });
  await expect(highlighted).toHaveCount(0);
  await page.waitForTimeout(600); // Cross the 500 ms hold threshold with both fingers down.
  await expect(menu).toHaveCount(0);
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(finder).toHaveAttribute("aria-pressed", "true");
  expect(await camera()).toEqual(initialCamera);

  const hold = async () => {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [firstTouch] });
    await expect(menu.getByRole("menuitem").first()).toBeFocused();
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(menu.getByRole("menuitem")).toHaveCount(ids.length);
    await expect(menu.getByRole("menuitem").first()).toBeFocused();
  };
  await hold();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(finder).toBeFocused();

  await finder.click();
  await hold();
  await page.keyboard.press("Tab");
  await expect(menu).toHaveCount(0);
  await expect(nextControl).toBeFocused();
  await expect(finder).toHaveAttribute("aria-pressed", "false");
  expect(await camera()).toEqual(initialCamera);
});
