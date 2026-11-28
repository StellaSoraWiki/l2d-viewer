import { expect, it } from "vitest";
import { applyBackground, BackgroundPreference } from "../../src/viewport/background.js";

it("starts with no background", () => {
  const preference = new BackgroundPreference();
  expect(preference.selection).toBe("none");
  expect(preference.color).toBeNull();
});

it("uses the selected preset color", () => {
  const preference = new BackgroundPreference();
  preference.select("black");
  expect(preference.color).toBe("#000000");
  preference.select("blue");
  expect(preference.color).toBe("#0000FF");
  preference.select("green");
  expect(preference.color).toBe("#00FF00");
  preference.select("green");
  expect(preference.selection).toBe("green");
});

it("restores no background when selected", () => {
  const preference = new BackgroundPreference();
  preference.select("blue");
  preference.select("none");
  expect(preference.color).toBeNull();
});

it("remembers the custom color when switching options", () => {
  const preference = new BackgroundPreference();
  preference.select("custom");
  preference.setCustomColor("#2458c6");
  expect(preference.color).toBe("#2458c6");
  preference.select("none");
  preference.select("custom");
  expect(preference.color).toBe("#2458c6");
});

it("applies a solid renderer background", () => {
  const renderer = { background: { color: 0, alpha: 0, clearBeforeRender: false } };
  applyBackground(renderer, "#2458c6");
  expect(renderer.background).toEqual({ color: 0x2458c6, alpha: 1, clearBeforeRender: true });
});

it("restores a transparent renderer background", () => {
  const renderer = { background: { color: 0xffffff, alpha: 1, clearBeforeRender: false } };
  applyBackground(renderer, null);
  expect(renderer.background.alpha).toBe(0);
  expect(renderer.background.clearBeforeRender).toBe(true);
});
