import { expect, test, type Page } from "@playwright/test";
import { zipSync } from "fflate";
import { fixturePath, gotoViewer } from "./helpers.js";

async function changeLanguages(page: Page, languages: string[]) {
  await page.evaluate(preferences => {
    Object.defineProperty(navigator, "languages", { configurable: true, value: preferences });
    window.dispatchEvent(new Event("languagechange"));
  }, languages);
}

test("localizes controls and keeps them within a compact viewer", async ({ page }) => {
  const viewer = await gotoViewer(page);
  await viewer.evaluate(element => { element.style.width = "280px"; });
  await page.getByTestId("zip-input").setInputFiles(fixturePath);
  await expect(page.getByTestId("status")).toHaveText("Loaded model", { timeout: 15_000 });

  const locales = [
    { preferences: ["en-GB"], lang: "en-GB", importLabel: "Import" },
    { preferences: ["zh-Hans"], lang: "zh-Hans", importLabel: "导入" },
    { preferences: ["ko-KR"], lang: "ko-KR", importLabel: "가져오기" },
    { preferences: ["ja-JP"], lang: "ja-JP", importLabel: "インポート" },
    { preferences: ["th-TH"], lang: "th-TH", importLabel: "นำเข้า" },
    { preferences: ["vi-VN"], lang: "vi-VN", importLabel: "Nhập" },
    { preferences: ["de-DE", "fil-PH"], lang: "fil-PH", importLabel: "I-import" },
    { preferences: ["en-US", "en-GB"], lang: "en-US", importLabel: "Import" },
    { preferences: ["ja-JP"], lang: "ja-JP", importLabel: "インポート" },
    { preferences: ["de-DE"], lang: "en-US", importLabel: "Import" },
  ];

  for (const { preferences, lang, importLabel } of locales) {
    await changeLanguages(page, preferences);
    await expect(viewer).toHaveAttribute("lang", lang);
    await expect(page.getByRole("button", { name: importLabel, exact: true })).toBeVisible();
    await expect(page.locator(".small-screen-actions").getByTestId("record-action")).toBeVisible();
    await expect.poll(() => viewer.evaluate(element => {
      const controls = element.shadowRoot!.querySelector("aside")!;
      const toolbar = element.shadowRoot!.querySelector(".small-screen-actions-container")!;
      return Math.max(controls.scrollWidth - controls.clientWidth, toolbar.scrollWidth - toolbar.clientWidth);
    })).toBeLessThanOrEqual(1);
  }
});

test("shows localized ZIP feedback when a model is missing", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "languages", { configurable: true, value: ["vi-VN"] });
  });
  const viewer = await gotoViewer(page);
  await expect(viewer).toHaveAttribute("lang", "vi-VN");
  await viewer.evaluate(element => { element.style.width = "280px"; });
  await page.getByTestId("zip-input").setInputFiles({
    name: "empty.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(zipSync({})),
  });
  const status = page.getByTestId("status");
  await expect(status).toHaveText("Tệp ZIP không chứa tệp .model3.json hoặc .model.json");
  await expect.poll(() => status.evaluate(element => element.offsetWidth)).toBeLessThanOrEqual(280);
  await changeLanguages(page, ["en-US"]);
  await expect(status).toHaveText("The ZIP file has no .model3.json or .model.json file");
});
