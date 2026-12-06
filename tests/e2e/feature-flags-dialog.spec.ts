import { expect, test } from "@playwright/test";
import { gotoViewer, loadFixture } from "./helpers";

interface ViewerTestState {
  currentModel: unknown;
  app: unknown;
  editionTestSnapshot?: { model: unknown; app: unknown; canvas: HTMLCanvasElement | null | undefined };
}

for (const small of [true, false]) {
  const size = small ? "small" : "desktop";

  test(`switches viewer editions in both directions at ${size} width`, async ({ page }, testInfo) => {
    await page.setViewportSize(small ? { width: 390, height: 844 } : { width: 1280, height: 800 });
    await loadFixture(page);

    const viewer = page.getByTestId("viewer");
    const shell = page.getByTestId("controls");
    const viewport = page.getByTestId("viewport");
    const playback = shell.locator("stellar-playback-bar");
    const seek = playback.getByRole("slider");
    const togglePlayback = playback.getByTestId("playback-toggle");
    await expect(playback).toHaveJSProperty("playing", true);
    await togglePlayback.click();
    await seek.press("End");
    const pausedTime = await seek.inputValue();
    expect(Number(pausedTime)).toBeGreaterThan(0);

    const featureFlags = viewer.locator("[data-feature-flags-entry]");
    const dialog = viewer.locator("stellar-feature-flags-dialog").getByRole("dialog", { includeHidden: true });
    const redesign = dialog.locator('[data-feature-flag="december-ui"]');
    const november = redesign.locator('stellar-button[value="false"]').getByRole("radio");
    const december = redesign.locator('stellar-button[value="true"]').getByRole("radio");

    await expect(shell).not.toHaveClass("december-shell");
    await viewer.locator('[part="advanced-summary"]').click();
    await viewer.locator("#displayResolutionSelect").selectOption("1.5");
    await viewer.evaluate(el => {
      const state = el as unknown as ViewerTestState;
      state.editionTestSnapshot = {
        model: state.currentModel,
        app: state.app,
        canvas: el.shadowRoot?.querySelector("canvas"),
      };
    });
    const expectStatePreserved = async () => {
      expect(await viewer.evaluate(el => {
        const state = el as unknown as ViewerTestState;
        const previous = state.editionTestSnapshot;
        if (!previous) return false;
        return state.currentModel === previous.model && state.app === previous.app &&
          el.shadowRoot?.querySelector("canvas") === previous.canvas;
      })).toBe(true);
      await expect(viewer.locator("#displayResolutionSelect")).toHaveValue("1.5");
      await expect(viewport.locator("canvas")).toBeVisible();
      await expect(seek).toBeEnabled();
      await expect(seek).toHaveValue(pausedTime);
      await expect(togglePlayback).toBeEnabled();
      await expect(playback).toHaveJSProperty("playing", false);
    };

    await featureFlags.click();
    await expect(november).toBeChecked();
    const search = dialog.locator("header").getByRole("textbox");
    await search.fill("unmatched");
    await expect(redesign).toBeHidden();
    await expect(dialog.getByRole("status")).toBeVisible();
    await search.clear();
    await expect(redesign).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`feature-flags-${size}.png`) });

    await december.click();
    await expect(shell).toHaveClass("december-shell");
    await expect(december).toBeChecked();
    await expectStatePreserved();
    await dialog.locator("header").getByRole("button").click();
    await expect(featureFlags).toBeFocused();
    await expect(featureFlags).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath(`december-edition-${size}.png`) });

    await featureFlags.click();
    await november.click();
    await expect(shell).not.toHaveClass("december-shell");
    await expectStatePreserved();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(featureFlags).toBeFocused();
    await expect(featureFlags).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath(`november-edition-${size}.png`) });

    await gotoViewer(page);
    await expect(shell).not.toHaveClass("december-shell");
    await viewer.locator('[part="advanced-summary"]').click();
    await featureFlags.click();
    await december.click();
    await gotoViewer(page);
    await expect(shell).toHaveClass("december-shell");
    await shell.locator("#viewer-tab-about").click();
    await featureFlags.click();
    await expect(december).toBeChecked();
  });
}

test("edits public flag values and ignores URL overrides", async ({ page }) => {
  await page.route("**/src/feature-flags.ts*", async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/const featureFlags = \{/, `const featureFlags = {
      "sample-internal": { defaultValue: true, visibility: "internal" },
      "sample-boolean": { defaultValue: false, visibility: "public", label: () => "Sample boolean" },
      "sample-number": { defaultValue: 2, visibility: "public", label: () => "Sample number" },
      "sample-string": { defaultValue: "original", visibility: "public", label: () => "Sample string" },`);
    await route.fulfill({ response, body });
  });
  await page.goto("/?sample-boolean=true&sample-number=99&sample-string=url&december-ui=true&edition=december");
  const viewer = page.getByTestId("viewer");
  const open = async () => {
    await viewer.locator('[part="advanced-summary"]').click();
    await viewer.locator("[data-feature-flags-entry]").click();
  };
  await open();

  const dialog = viewer.locator("stellar-feature-flags-dialog").getByRole("dialog", { includeHidden: true });
  const boolean = dialog.locator('[data-feature-flag="sample-boolean"]');
  const bool = boolean.locator('stellar-button[value="true"]').getByRole("radio");
  const numeric = dialog.locator('[data-feature-flag="sample-number"]').getByRole("spinbutton");
  const string = dialog.locator('[data-feature-flag="sample-string"]').getByRole("textbox");
  await expect(dialog.locator('[data-feature-flag="december-ui"]').locator('stellar-button[value="false"]').getByRole("radio")).toBeChecked();
  await expect(dialog.getByRole("listitem")).toHaveCount(4);
  await expect(bool).not.toBeChecked();
  await expect(numeric).toHaveValue("2");
  await expect(string).toHaveValue("original");

  await bool.click();
  await string.fill("updated");
  await string.press("Enter");
  await numeric.fill("");
  await numeric.press("Enter");
  await expect(numeric).toHaveValue("2");
  await expect(numeric).toHaveAttribute("aria-invalid", "true");
  await expect(dialog.getByRole("alert")).toBeVisible();
  await numeric.fill("4.5");
  await numeric.blur();
  await expect(dialog.getByRole("alert")).toHaveCount(0);

  await page.reload();
  await open();
  await expect(bool).toBeChecked();
  await expect(numeric).toHaveValue("4.5");
  await expect(string).toHaveValue("updated");
});
