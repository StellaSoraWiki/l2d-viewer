import { expect, test } from "@playwright/test";
import { gotoViewer } from "./helpers";
// The dev server fetches Cubism before the browser tests start.
test.beforeEach(async ({ page }) => {
  await page.route("https://cubism.live2d.com/sdk-web/core/05/live2dcubismcore.min.js", route =>
    route.fulfill({ path: "public/live2dcubismcore.min.js" }),
  );
});

test("opens keyboard shortcuts only from inside the viewer and restores focus", async ({ page }) => {
  const viewer = await gotoViewer(page);
  const viewport = viewer.getByTestId("viewport");
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await page.evaluate(() => {
    const outside = document.createElement("button");
    outside.textContent = "Outside viewer";
    document.body.append(outside);
    outside.focus();
  });
  await page.keyboard.press("Control+/");
  await expect(dialog).toBeHidden();

  await viewport.focus();
  await page.keyboard.press("Control+/");
  await expect(dialog).toBeVisible();
  const search = dialog.getByRole("searchbox", { name: "Search shortcuts" });
  await search.fill("screen");
  await expect(dialog.getByText("Screenshot", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Toggle fullscreen")).toBeVisible();
  await expect(dialog.getByText("Pan up")).toHaveCount(0);

  await search.fill("Ctrl + /");
  await expect(dialog.getByRole("listitem")).toHaveCount(1);
  await expect(dialog.getByRole("listitem")).toContainText("Keyboard shortcuts");

  await search.fill("missing command");
  await expect(dialog.getByRole("status")).toHaveText("No matching shortcuts");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(viewport).toBeFocused();

  await page.keyboard.press("Meta+/");
  await expect(dialog).toBeVisible();
  await expect(search).toHaveValue("");
});

test("fits a compact embed and scrolls shortcuts below the controls", async ({ page }, testInfo) => {
  const viewer = await gotoViewer(page);
  await viewer.evaluate(element => {
    element.style.width = "250px";
    element.style.height = "230px";
    element.style.margin = "12px";
  });

  const trigger = viewer.getByRole("button", { name: "Keyboard shortcuts" });
  if (testInfo.project.use.hasTouch) {
    await trigger.tap();
  } else {
    await trigger.click();
  }
  const dialog = viewer.getByRole("dialog", { name: "Keyboard shortcuts" });
  const heading = dialog.getByRole("heading", { name: "Keyboard shortcuts" });
  const close = dialog.getByRole("button", { name: "Close" });
  await expect(close).toBeFocused();
  await expect(dialog.getByRole("searchbox")).not.toBeFocused();

  const embedBounds = (await viewer.boundingBox())!;
  const dialogBounds = (await dialog.boundingBox())!;
  expect(dialogBounds.x).toBeGreaterThan(embedBounds.x);
  expect(dialogBounds.y).toBeGreaterThan(embedBounds.y);
  expect(dialogBounds.x + dialogBounds.width).toBeLessThan(embedBounds.x + embedBounds.width);
  expect(dialogBounds.y + dialogBounds.height).toBeLessThan(embedBounds.y + embedBounds.height);

  const initialHeading = await heading.boundingBox();
  const results = dialog.locator(".results");
  await results.evaluate(element => { element.scrollTop = element.scrollHeight; });
  expect(await results.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  expect(await heading.boundingBox()).toEqual(initialHeading);
  await close.click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});
