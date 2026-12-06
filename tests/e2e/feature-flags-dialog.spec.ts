import { expect, test } from "@playwright/test";
import { gotoViewer, loadFixture } from "./helpers";

for (const small of [true, false]) {
  const size = small ? "small" : "desktop";

  test(`switches viewer editions in both directions at ${size} width`, async ({ page }, testInfo) => {
    await page.setViewportSize(small ? { width: 390, height: 844 } : { width: 1280, height: 800 });
    await loadFixture(page);

    const viewer = page.getByTestId("viewer");
    const shell = page.getByTestId("controls");
    const viewport = page.getByTestId("viewport");
    const featureFlags = page.getByRole("button", { name: "Feature flags", exact: true });
    const dialog = page.getByRole("dialog", { name: "Feature flags" });
    const november = dialog.getByRole("radio", { name: "November 2026" });
    const december = dialog.getByRole("radio", { name: "December 2026" });

    await expect(shell).not.toHaveClass("december-shell");
    await viewer.locator("summary").filter({ hasText: "Advanced" }).click();
    await viewer.locator("#displayResolutionSelect").selectOption("1.5");
    const before = await viewer.evaluateHandle(el => {
      const state = el as unknown as { currentModel: unknown; app: unknown };
      return { model: state.currentModel, app: state.app, canvas: el.shadowRoot?.querySelector("canvas") };
    });
    const expectStatePreserved = async () => {
      expect(await viewer.evaluate((el, previous) => {
        const state = el as unknown as { currentModel: unknown; app: unknown };
        return state.currentModel === previous.model && state.app === previous.app &&
          el.shadowRoot?.querySelector("canvas") === previous.canvas;
      }, before)).toBe(true);
      await expect(viewer.locator("#displayResolutionSelect")).toHaveValue("1.5");
      await expect(viewport.locator("canvas")).toBeVisible();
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
    await expect(featureFlags).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`december-edition-${size}.png`) });

    await featureFlags.click();
    await november.check();
    await expect(shell).not.toHaveClass("december-shell");
    await expectStatePreserved();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(featureFlags).toBeFocused();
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
