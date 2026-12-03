import { expect, test } from "vitest";
import {
  getCameraKeyDelta,
  matchesShortcut,
  matchViewerKeys,
} from "../../src/shortcuts/viewer-shortcuts.js";

test("matches physical camera codes alongside logical action keys", () => {
  const event = {
    key: "E",
    code: "KeyD",
    shiftKey: true,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    composedPath: () => [],
  } as unknown as KeyboardEvent;

  expect(matchViewerKeys(event, false)).toEqual(["panRight", "screenshot"]);
});

test("keeps arrow pan additive and numpad zoom equivalent to the main keys", () => {
  const codes = new Set(["KeyW", "ArrowUp", "Equal", "NumpadAdd"]);
  expect(getCameraKeyDelta(codes, true)).toEqual([0, 2, -1]);
  expect(getCameraKeyDelta(codes, false)).toEqual([0, 1, -1]);
});

test("matches a registered click with the specified button and modifiers", () => {
  const binding = { kind: "click", button: 0, required: ["shiftKey"] } as const;
  const click = {
    type: "click",
    button: 0,
    shiftKey: true,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
  };

  expect(matchesShortcut(binding, click as MouseEvent)).toBe(true);
  expect(matchesShortcut(binding, { ...click, ctrlKey: true } as MouseEvent)).toBe(false);
  expect(matchesShortcut(binding, { ...click, type: "mousedown" } as MouseEvent)).toBe(false);
});
