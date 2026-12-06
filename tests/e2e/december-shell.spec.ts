import { expect, test, type Locator } from "@playwright/test";
import { loadFixture } from "./helpers";

for (const small of [true, false]) {
  test(`December shell follows the visual keyboard order at ${small ? "small" : "desktop"} width`, async ({ page, browserName }, testInfo) => {
    await page.setViewportSize(small ? { width: 390, height: 844 } : { width: 1280, height: 800 });
    await page.addInitScript(() => localStorage.setItem("l2d-viewer:edition", "december"));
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
      await tabThrough(page.getByTestId("viewer").getByTestId("fullscreen-action").getByRole("button"), importButton, screenshot, record);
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
    await expect(shell.locator("#viewer-tab-viewport")).toBeFocused();
    await expect(panel).toBeHidden();
    await expect(shell.locator("#viewer-panel-viewport")).toBeVisible();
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
        const fullscreen = await bounds(page.getByTestId("viewer").getByTestId("fullscreen-action"));
        const status = await bounds(page.getByTestId("status"));
        expect(fullscreen.top).toBe(28);
        expect(fullscreen.right).toBe(390 - 24);
        expect(status.top).toBeGreaterThanOrEqual(fullscreen.bottom);
        const importBounds = await bounds(importButton);
        expect(importBounds.left).toBe(33);
        const panelBounds = await bounds(shell.locator(".december-content"));
        expect(panelBounds.bottom).toBeLessThanOrEqual(844 - 34);
      } else {
        expect(playBounds.top).toBe(28);
        const fullscreen = await bounds(page.getByTestId("viewer").locator(".fullscreen-action"));
        expect(fullscreen.right).toBe(1280 - 24);
        expect(fullscreen.bottom).toBe(800 - 34);
      }
      await testInfo.attach("simulated safe area", { body: await page.screenshot(), contentType: "image/png" });
    }

    await page.setViewportSize(small ? { width: 1280, height: 800 } : { width: 390, height: 844 });
    await expect(shell.getByRole("tablist")).toHaveAttribute("aria-orientation", small ? "vertical" : "horizontal");
    await expect(seek).toBeEnabled();
  });

  test(`December headings and Layers scrolling at ${small ? "small" : "desktop"} width`, async ({ page }, testInfo) => {
    await page.setViewportSize(small ? { width: 390, height: 844 } : { width: 1280, height: 800 });
    await page.addInitScript(() => localStorage.setItem("l2d-viewer:edition", "december"));
    await loadFixture(page);

    const shell = page.getByTestId("controls");
    const expectHeadingStyle = async (heading: Locator) => {
      await expect(heading).toHaveCSS("font-size", "24px");
      await expect(heading).toHaveCSS("font-weight", "600");
    };

    const home = shell.getByRole("tabpanel", { name: "Home" });
    const size = small ? "small" : "desktop";
    const homeScreenshot = testInfo.outputPath(`december-home-${size}.png`);
    await expectHeadingStyle(home.getByTestId("motion-group-collection").locator('[part="section-label"]'));
    await page.screenshot({ path: homeScreenshot });
    await testInfo.attach("December Home", { path: homeScreenshot, contentType: "image/png" });

    await shell.locator("#viewer-tab-viewport").click();
    const viewport = shell.locator("#viewer-panel-viewport");
    await expectHeadingStyle(viewport.locator("#backgroundLabel"));

    await shell.getByRole("tab", { name: "Layers" }).click();
    const layers = shell.getByRole("tabpanel", { name: "Layers" });
    const heading = layers.getByRole("heading", { name: "Layers" });
    const list = layers.getByRole("list");
    const rows = list.getByRole("listitem");
    const header = layers.locator("stellar-panel-header");
    await expectHeadingStyle(heading);
    await expect.poll(() => list.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);
    const layersScreenshot = testInfo.outputPath(`december-layers-${size}.png`);
    await page.screenshot({ path: layersScreenshot });
    await testInfo.attach("December Layers", { path: layersScreenshot, contentType: "image/png" });

    const headerTop = await header.evaluate(el => el.getBoundingClientRect().top);
    const lastRow = rows.last();
    await lastRow.getByRole("spinbutton").focus();
    await page.keyboard.press("Tab");
    await expect(lastRow.getByRole("button")).toBeFocused();
    await expect(list).toBeInViewport();
    await expect(lastRow).toBeInViewport();
    await expect.poll(() => list.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    expect(await shell.locator(".december-content").evaluate(el => el.scrollTop)).toBe(0);
    expect(await layers.evaluate(el => el.scrollTop)).toBe(0);
    expect(await header.evaluate(el => el.getBoundingClientRect().top)).toBe(headerTop);
    await expect(heading).toBeInViewport({ ratio: 1 });
  });
}
