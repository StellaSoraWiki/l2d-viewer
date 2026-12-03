import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import type { CubismInternalModel, Live2DModel } from "untitled-pixi-live2d-engine/cubism";
import { fixturePath, loadFixture } from "./helpers";

test("keeps the Layers heading and slotted actions aligned in a narrow embed", async ({ page }) => {
  await loadFixture(page);

  const viewer = page.getByTestId("viewer");
  await viewer.evaluate(el => { el.style.inlineSize = "280px"; });
  await expect(viewer).toHaveCSS("inline-size", "280px");
  const panel = viewer.locator("stellar-layers-panel");
  const header = panel.locator("stellar-panel-header");
  const heading = header.getByRole("heading", { name: "Layers" });
  await expect(heading).toBeVisible();
  await expect(header.getByRole("button", { name: "Reset layers" })).toBeVisible();
  await expect(header.getByRole("button", { name: "Highlight layers" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Find layer in viewport" })).toBeVisible();
  const headingHeight = (await heading.boundingBox())!.height;

  await panel.evaluate(el => {
    const action = document.createElement("button");
    action.slot = "actions";
    action.textContent = "Example action";
    el.append(action);
  });

  const action = panel.getByRole("button", { name: "Example action" });
  await expect(action).toBeVisible();
  const headingBox = (await heading.boundingBox())!;
  const actionBox = (await action.boundingBox())!;
  const headerBox = (await header.boundingBox())!;
  const actionsBox = (await header.locator('[part="actions"]').boundingBox())!;
  expect(headingBox.x + headingBox.width).toBeLessThan(actionBox.x);
  expect(actionBox.x + actionBox.width).toBeCloseTo(headerBox.x + headerBox.width, 0);
  expect(actionsBox.y + actionsBox.height / 2).toBeCloseTo(headingBox.y + headingBox.height / 2, 0);
  expect(headingBox.height).toBe(headingHeight);
  expect(headingBox.y + headingBox.height / 2).toBeCloseTo(headerBox.y + headerBox.height / 2, 0);
  expect(actionBox.y + actionBox.height).toBeLessThanOrEqual(headerBox.y + headerBox.height);
});

test("confirms a layer reset and restores focus in a compact embed", async ({ page }) => {
  await page.route("**/compact-embed", route => route.fulfill({
    contentType: "text/html",
    body: '<iframe title="Compact viewer" src="/" width="290" height="240"></iframe>',
  }));
  await page.goto("/compact-embed");

  const embed = page.frameLocator('iframe[title="Compact viewer"]');
  await embed.getByTestId("zip-input").setInputFiles(fixturePath);
  await expect(embed.getByTestId("status")).toContainText(/Loaded/, { timeout: 15000 });
  await embed.getByRole("button", { name: "Stop playback" }).click();

  const panel = embed.locator("stellar-layers-panel");
  const fields = panel.getByRole("spinbutton");
  const visibility = panel.getByRole("button", { name: /^Visibility for / });
  const trigger = panel.getByRole("button", { name: "Reset layers", exact: true });
  const dialog = panel.getByRole("dialog", { name: "Reset layers?" });
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  const confirm = dialog.getByRole("button", { name: "Reset", exact: true });

  await fields.first().fill("35");
  await fields.first().press("Enter");
  await visibility.first().click();
  await fields.nth(1).fill("60");
  await fields.nth(1).press("Enter");

  await trigger.click();
  await expect(cancel).toBeFocused();
  const bounds = await dialog.evaluate(el => {
    const { top, right, bottom, left } = el.getBoundingClientRect();
    return { top, right, bottom, left, width: window.innerWidth, height: window.innerHeight };
  });
  expect(bounds.left).toBeGreaterThanOrEqual(0);
  expect(bounds.top).toBeGreaterThanOrEqual(0);
  expect(bounds.right).toBeLessThanOrEqual(bounds.width);
  expect(bounds.bottom).toBeLessThanOrEqual(bounds.height);
  await cancel.click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(fields.first()).toHaveValue("35");
  await expect(visibility.first()).toHaveAttribute("aria-pressed", "false");

  await trigger.press("Enter");
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(fields.nth(1)).toHaveValue("60");

  await trigger.click();
  await confirm.click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(fields.first()).toHaveValue("100");
  await expect(fields.nth(1)).toHaveValue("100");
  await expect(panel.locator("[data-hidden-layer]")).toHaveCount(0);
});

test("edits the opacity and visibility of a paused Cubism layer", async ({ page }) => {
  await loadFixture(page);

  const viewer = page.getByTestId("viewer");
  const stop = viewer.getByRole("button", { name: "Stop playback" });
  await stop.click();
  await expect(viewer.getByRole("button", { name: "Start playback" })).toBeVisible();

  const initial = await viewer.evaluate(el => {
    const model = Reflect.get(el, "currentModel") as Live2DModel<CubismInternalModel>;
    const { parts, drawables } = model.internalModel.coreModel.getModel();
    const index = drawables.opacities.findIndex((opacity, index) =>
      opacity > 0 && drawables.parentPartIndices[index] >= 0,
    );
    if (index < 0) throw new Error("Fixture has no visible drawable with a parent part");
    return { index, name: parts.ids[drawables.parentPartIndices[index]], opacity: drawables.opacities[index] };
  });
  const drawableOpacity = () => viewer.evaluate((el, index) => {
    const model = Reflect.get(el, "currentModel") as Live2DModel<CubismInternalModel>;
    return model.internalModel.coreModel.getDrawableOpacity(index);
  }, initial.index);

  const panel = viewer.locator("stellar-layers-panel");
  await expect(panel.getByRole("heading", { name: "Layers" })).toBeVisible();
  const row = panel.getByRole("listitem").filter({
    has: page.getByRole("button", { name: `Visibility for ${initial.name}`, exact: true }),
  });
  const field = row.getByRole("spinbutton", { name: `Opacity percent for ${initial.name}` });
  const toggle = row.getByRole("button");
  const label = row.locator('span[slot="label"]');
  await expect(label).toHaveText(initial.name);
  await expect(label).toBeVisible();
  await expect(field).toHaveValue("100");
  const fieldFrame = row.locator('[part="field"]');
  await expect(fieldFrame).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

  const icon = row.locator(".opacity-icon");
  await icon.scrollIntoViewIfNeeded();
  const iconBox = (await icon.boundingBox())!;
  const x = iconBox.x + iconBox.width / 2;
  const y = iconBox.y + iconBox.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 42, y);
  await expect(field).toHaveValue("90");
  await expect.poll(drawableOpacity).toBeCloseTo(initial.opacity * 0.9);
  await page.mouse.up();

  await field.fill("35");
  await expect(fieldFrame).toHaveCSS("outline-style", "solid");
  await field.press("Enter");
  await expect.poll(drawableOpacity).toBeCloseTo(initial.opacity * 0.35);
  await expect(field).toHaveValue("35");
  await expect(fieldFrame).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(row).toHaveCSS("opacity", "0.5");
  await expect.poll(drawableOpacity).toBe(0);

  await toggle.press("Space");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect.poll(drawableOpacity).toBeCloseTo(initial.opacity * 0.35);

  await field.fill("");
  await field.press("Tab");
  await expect(field).toHaveValue("35");

  const files = unzipSync(await readFile(fixturePath));
  const settingsPath = Object.keys(files).find(path => path.endsWith(".model3.json"))!;
  const settings = JSON.parse(strFromU8(files[settingsPath]));
  settings.FileReferences.DisplayInfo = "names.cdi3.json";
  files[settingsPath] = strToU8(JSON.stringify(settings));
  const namesPath = settingsPath.replace(/[^/]+$/, "names.cdi3.json");
  const name = "Named layer with a deliberately long display name";
  files[namesPath] = strToU8(JSON.stringify({ Parts: [{ Id: initial.name, Name: name }] }));
  await viewer.evaluate(el => { el.style.inlineSize = "240px"; });
  await page.getByTestId("zip-input").setInputFiles({
    name: "named-model.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(zipSync(files)),
  });
  const namedRow = panel.getByRole("listitem").filter({
    has: page.getByRole("button", { name: `Visibility for ${name}`, exact: true }),
  });
  const namedLabel = namedRow.locator('span[slot="label"]');
  await expect(namedLabel).toHaveText(name, { timeout: 15000 });
  await expect(namedLabel).toBeVisible();
  await expect(namedRow.getByRole("spinbutton", { name: `Opacity percent for ${name}`, exact: true })).toHaveValue("100");
  await expect(namedRow).toHaveAttribute("title", name);
  await expect.poll(() => namedRow.evaluate(el => {
    const label = el.shadowRoot!.querySelector<HTMLElement>('[part="label"]')!;
    const controls = el.shadowRoot!.querySelector<HTMLElement>('[part="end"]')!;
    return label.clientWidth > 0
      && label.scrollWidth > label.clientWidth
      && label.getBoundingClientRect().right <= controls.getBoundingClientRect().left
      && controls.getBoundingClientRect().right <= el.getBoundingClientRect().right;
  })).toBe(true);
});

for (const width of [800, 360]) {
  test(`scrolls Layers independently in a ${width}px-wide embed`, async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 700 });
    await loadFixture(page);

    const viewer = page.getByTestId("viewer");
    await viewer.evaluate((el, width) => {
      el.style.width = `${width}px`;
      el.style.height = "280px";
    }, width);

    const controls = viewer.getByTestId("controls");
    const panel = viewer.locator("stellar-layers-panel");
    const heading = panel.getByRole("heading", { name: "Layers" });
    await panel.evaluate(el => el.scrollIntoView({ block: "start" }));

    const controlsHeight = await controls.evaluate(el => el.clientHeight);
    const panelHeight = await panel.evaluate(el => el.getBoundingClientRect().height);
    expect(Math.abs(panelHeight - controlsHeight)).toBeLessThan(3);

    const list = panel.getByRole("list");
    const scrollport = panel.getByRole("region", { name: "Layers" });
    const header = panel.locator("stellar-panel-header");
    await expect(header).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(controls).toHaveCSS("scroll-snap-type", /^y(?: proximity)?$/);
    await expect(header).toHaveCSS("scroll-snap-align", "start");
    const snappedTop = await controls.evaluate(el => el.scrollTop);
    expect(snappedTop).toBeGreaterThan(12);
    await controls.evaluate((el, top) => el.scrollTo({ top: top - 12 }), snappedTop);
    await expect.poll(() => controls.evaluate(el => el.scrollTop)).toBe(snappedTop);
    await expect(scrollport).toHaveCSS("overflow-y", "visible");
    await expect(list).toHaveCSS("scroll-snap-type", "none");
    await expect(list.getByRole("listitem").first()).toHaveCSS("scroll-snap-align", "none");
    await expect(list).toHaveCSS("overscroll-behavior-y", "contain");
    const lastToggle = list.getByRole("button").last();
    await lastToggle.focus();
    await expect(lastToggle).toBeFocused();
    await expect(lastToggle).toBeInViewport({ ratio: 1 });
    await expect(heading).toBeInViewport({ ratio: 1 });
    expect(await list.evaluate(el => el.scrollTop)).toBeGreaterThan(0);

    await list.evaluate(el => { el.scrollTop = 13; });
    expect(await list.evaluate(el => el.scrollTop)).toBe(13);
    await list.getByRole("button").first().focus();
    await expect(heading).toBeInViewport({ ratio: 1 });

    await panel.evaluate(el => {
      el.layers = el.layers.slice(0, 1);
    });
    await expect(list.getByRole("listitem")).toHaveCount(1);
    expect(await list.evaluate(el => el.scrollHeight)).toBe(await list.evaluate(el => el.clientHeight));
    expect(await panel.evaluate(el => el.getBoundingClientRect().height)).toBeLessThan(panelHeight);
  });
}
