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
  await expect(search).toBeFocused();
  await page.keyboard.type("screen");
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

test("keeps page controls out of the modal tab order", async ({ page }) => {
  const viewer = await gotoViewer(page);
  const viewport = viewer.getByTestId("viewport");
  const trigger = viewer.getByRole("button", { name: "Keyboard shortcuts" });
  const dialog = viewer.getByRole("dialog", { name: "Keyboard shortcuts" });
  const search = dialog.getByRole("searchbox");
  const results = dialog.locator(".results");
  const close = dialog.getByRole("button", { name: "Close" });

  await trigger.click();
  await expect(close).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(search).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(results).toBeFocused();

  for (const key of ["Tab", "Tab", "Shift+Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    await expect(viewport).not.toBeFocused();
    await expect(trigger).not.toBeFocused();
  }
  await viewport.evaluate(element => element.focus());
  await expect(viewport).not.toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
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

test("keeps search inside a narrow embed and reveals results in a short embed", async ({ page }) => {
  const viewer = await gotoViewer(page);
  const viewport = viewer.getByTestId("viewport");
  await viewer.evaluate(element => {
    element.style.width = "140px";
    element.style.height = "110px";
  });
  await viewport.focus();
  await page.keyboard.press("Control+/");

  const dialog = viewer.getByRole("dialog", { name: "Keyboard shortcuts" });
  const search = dialog.getByRole("searchbox");
  const results = dialog.locator(".results");
  await expect(search).toBeFocused();
  const dialogBounds = (await dialog.boundingBox())!;
  const searchBounds = (await search.boundingBox())!;
  expect(searchBounds.x + searchBounds.width).toBeLessThan(dialogBounds.x + dialogBounds.width);

  await page.keyboard.type("screen");
  await page.keyboard.press("Tab");
  await expect(results).toBeFocused();
  const firstMatch = dialog.getByText("Screenshot", { exact: true });
  await firstMatch.scrollIntoViewIfNeeded();
  await expect(firstMatch).toBeInViewport();
  const matchBounds = (await firstMatch.boundingBox())!;
  expect(matchBounds.y + matchBounds.height).toBeLessThanOrEqual(dialogBounds.y + dialogBounds.height);

  await page.keyboard.press("Escape");
  await expect(viewport).toBeFocused();
});

test("keeps shortcut labels and bindings separate and omits final dividers", async ({ page }) => {
  const viewer = await gotoViewer(page);
  await viewer.evaluate(element => { element.style.width = "320px"; });
  await viewer.getByRole("button", { name: "Keyboard shortcuts" }).click();
  const dialog = viewer.getByRole("dialog", { name: "Keyboard shortcuts" });
  const lists = dialog.locator("stellar-list");
  for (const list of await lists.all()) {
    const rows = list.locator("stellar-list-item");
    await expect(rows.last().locator(".row")).toHaveCSS("box-shadow", "none");
    for (const row of await rows.all()) {
      const label = (await row.locator('[slot="label"]').boundingBox())!;
      const bindings = (await row.locator('.bindings').boundingBox())!;
      expect(label.x + label.width <= bindings.x || label.y + label.height <= bindings.y).toBe(true);
    }
  }
});
