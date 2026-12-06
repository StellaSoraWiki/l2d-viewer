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
    await playback.getByRole("button", { name: "Stop playback" }).click();
    await seek.press("End");
    const pausedTime = await seek.inputValue();
    expect(Number(pausedTime)).toBeGreaterThan(0);

    const featureFlags = page.getByRole("button", { name: "Feature flags", exact: true });
    const dialog = page.getByRole("dialog", { name: "Feature flags" });
    const november = dialog.getByRole("radio", { name: "November 2026" });
    const december = dialog.getByRole("radio", { name: "December 2026" });

    await expect(shell).not.toHaveClass("december-shell");
    await viewer.locator("summary").filter({ hasText: "Advanced" }).click();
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
      await expect(playback.getByRole("button", { name: "Start playback" })).toBeEnabled();
    };

    await featureFlags.click();
    await expect(november).toBeChecked();
    await expect(dialog.getByText("No public feature flags are available.")).toBeVisible();
    await expect(dialog.locator("input")).toHaveCount(2);
    await page.screenshot({ path: testInfo.outputPath(`feature-flags-${size}.png`) });

    await december.check();
    await expect(shell).toHaveClass("december-shell");
    await expect(december).toBeChecked();
    await expectStatePreserved();
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(featureFlags).toBeFocused();
    await expect(featureFlags).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath(`december-edition-${size}.png`) });

    await featureFlags.click();
    await november.check();
    await expect(shell).not.toHaveClass("december-shell");
    await expectStatePreserved();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(featureFlags).toBeFocused();
    await expect(featureFlags).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath(`november-edition-${size}.png`) });

    await gotoViewer(page);
    await expect(shell).not.toHaveClass("december-shell");
    await viewer.locator("summary").filter({ hasText: "Advanced" }).click();
    await featureFlags.click();
    await december.check();
    await gotoViewer(page);
    await expect(shell).toHaveClass("december-shell");
    await shell.getByRole("tab", { name: "About" }).click();
    await featureFlags.click();
    await expect(december).toBeChecked();
  });
}

test("edits public flag values and ignores URL overrides", async ({ page }) => {
  await page.route("**/src/feature-flags.ts*", async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/const featureFlags = \{/, `const featureFlags = {
      "sample-boolean": { defaultValue: false, visibility: "public", label: () => "Sample boolean" },
      "sample-number": { defaultValue: 2, visibility: "public", label: () => "Sample number" },
      "sample-string": { defaultValue: "original", visibility: "public", label: () => "Sample string" },`);
    await route.fulfill({ response, body });
  });
  await page.goto("/?sample-boolean=true&sample-number=99&sample-string=url&december-ui=false&edition=december");
  const viewer = page.getByTestId("viewer");
  const open = async () => {
    await viewer.locator("summary").filter({ hasText: "Advanced" }).click();
    await viewer.getByRole("button", { name: "Feature flags" }).click();
  };
  await open();

  const dialog = page.getByRole("dialog", { name: "Feature flags" });
  const bool = dialog.getByRole("checkbox", { name: "Sample boolean" });
  const numeric = dialog.getByRole("spinbutton", { name: "Sample number" });
  const string = dialog.getByRole("textbox", { name: "Sample string" });
  await expect(dialog.getByRole("radio", { name: "November 2026" })).toBeChecked();
  await expect(bool).not.toBeChecked();
  await expect(numeric).toHaveValue("2");
  await expect(string).toHaveValue("original");
  await expect(dialog.locator("input")).toHaveCount(5);

  await bool.check();
  await string.fill("updated");
  await string.press("Enter");
  await numeric.fill("");
  await numeric.press("Enter");
  await expect(numeric).toHaveValue("2");
  await expect(dialog.getByRole("status")).toHaveText("Enter a valid number.");
  await numeric.fill("4.5");
  await numeric.blur();
  await expect(dialog.getByRole("status")).toHaveCount(0);

  await page.reload();
  await open();
  await expect(bool).toBeChecked();
  await expect(numeric).toHaveValue("4.5");
  await expect(string).toHaveValue("updated");
});
