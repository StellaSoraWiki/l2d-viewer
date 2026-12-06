import { expect, test, type Page } from "@playwright/test";
import { loadFixture } from "./helpers";

async function enableDecemberUI(page: Page) {
  await page.route("**/src/feature-flags.ts*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()).replace(
        /("december-ui":\s*\{\s*defaultValue:\s*)false/,
        "$1true",
      ),
    });
  });
}

for (const small of [true, false]) {
  test(`December shell follows the visual keyboard order at ${small ? "small" : "desktop"} width`, async ({ page, browserName }, testInfo) => {
    await page.setViewportSize(small ? { width: 390, height: 844 } : { width: 1280, height: 800 });
    await enableDecemberUI(page);
    await loadFixture(page);

    const shell = page.getByTestId("controls");
    const playback = shell.locator("stellar-playback-bar");
    const panel = shell.getByRole("tabpanel", { name: "Home" });
    const tab = shell.getByRole("tab", { name: "Home" });
    const importButton = shell.getByRole("button", { name: "Import" });
    const screenshot = shell.getByRole("button", { name: "Screenshot" });
    const record = shell.getByRole("button", { name: "Record", exact: false });
    const toggle = playback.getByRole("button", { name: /^(Start|Stop) playback$/ });
    const seek = playback.getByRole("slider");
    const loop = playback.getByRole("button", { name: "Loop playback" });

    await expect(shell).toHaveClass("december-shell");
    await expect(shell.getByRole("tablist")).toHaveAttribute("aria-orientation", small ? "horizontal" : "vertical");
    await expect(seek).toBeEnabled();
    const tabThrough = async (...targets: typeof tab[]) => {
      for (const target of targets) {
        await page.keyboard.press("Tab");
        await expect(target).toBeFocused();
      }
    };

    await page.getByTestId("viewport").focus();
    await testInfo.attach("December shell", { body: await page.screenshot(), contentType: "image/png" });
    if (small) {
      await tabThrough(importButton, shell.getByRole("button", { name: "Toggle fullscreen" }), screenshot, record);
    }
    await tabThrough(toggle, seek, loop, tab, panel);
    if (!small) {
      // Browsers may include a scrollable tile grid in the sequence.
      for (let step = 0; step < 6; step += 1) {
        await page.keyboard.press("Tab");
        if (await importButton.evaluate((el) => el.matches(":focus"))) break;
        expect(await panel.evaluate((el) => el.matches(":focus-within"))).toBe(true);
      }
      await expect(importButton).toBeFocused();
      await tabThrough(screenshot, record);
    }

    await tab.focus();
    await page.keyboard.press(small ? "ArrowRight" : "ArrowDown");
    await expect(shell.getByRole("tab", { name: "Viewport" })).toBeFocused();
    await expect(panel).toBeHidden();
    await expect(shell.getByRole("tabpanel", { name: "Viewport" })).toBeVisible();
    await page.keyboard.press(small ? "ArrowLeft" : "ArrowUp");
    await expect(tab).toBeFocused();

    if (browserName === "chromium") {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setSafeAreaInsetsOverride", {
        insets: { top: 28, right: 24, bottom: 34, left: 20 },
      });
      await expect.poll(() => shell.evaluate((el) => {
        const style = getComputedStyle(el);
        return [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft];
      })).toEqual([small ? "0px" : "28px", "24px", "34px", "20px"]);
      const bounds = (target: typeof playback) => target.evaluate((el) => {
        const { top, right, bottom, left } = el.getBoundingClientRect();
        return { top, right, bottom, left };
      });
      const playBounds = await bounds(playback);
      expect(playBounds.left).toBe(20);
      expect(playBounds.right).toBe((small ? 390 : 1280) - 24);
      if (small) {
        const importBounds = await bounds(importButton);
        expect(importBounds.left).toBe(33);
        const panelBounds = await bounds(shell.locator(".december-content"));
        expect(panelBounds.bottom).toBeLessThanOrEqual(844 - 34);
      } else {
        expect(playBounds.top).toBe(28);
        const fullscreen = await bounds(page.getByRole("button", { name: "Toggle fullscreen" }));
        expect(fullscreen.right).toBe(1280 - 24);
        expect(fullscreen.bottom).toBe(800 - 34);
      }
      await testInfo.attach("simulated safe area", { body: await page.screenshot(), contentType: "image/png" });
    }

    await page.setViewportSize(small ? { width: 1280, height: 800 } : { width: 390, height: 844 });
    await expect(shell.getByRole("tablist")).toHaveAttribute("aria-orientation", small ? "vertical" : "horizontal");
    await expect(seek).toBeEnabled();
  });
}
