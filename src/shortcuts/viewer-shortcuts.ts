import { msg } from "@lit/localize";

type Modifier = "ctrlKey" | "metaKey" | "altKey" | "shiftKey";

interface Modifiers {
  required?: readonly Modifier[];
  allowExtraShift?: boolean;
}

export type ShortcutBinding = Modifiers & (
  | { kind: "key"; key: string }
  | { kind: "code"; code: string; keycap: string; arrowPan?: boolean; showInHint?: boolean }
  | { kind: "click"; button: number }
);

export interface ShortcutDefinition {
  id: string;
  group: keyof typeof shortcutGroups;
  label: () => string;
  bindings: readonly ShortcutBinding[];
  allowInEditable?: boolean;
  cameraDelta?: readonly [x: number, y: number, zoom: number];
}

export const shortcutGroups = {
  actions: () => msg("Actions", { desc: "Shortcut group label" }),
  camera: () => msg("Camera"),
};

function actionKey(key: string): ShortcutBinding {
  return { kind: "key", key, allowExtraShift: true };
}

function cameraKey(code: string, keycap: string, options: { arrowPan?: boolean; showInHint?: boolean } = {}) {
  return { kind: "code", code, keycap, allowExtraShift: true, ...options } as const;
}

export const cycleLayerBinding = { kind: "click", button: 0, required: ["ctrlKey", "altKey"] } as const;

export const viewerShortcuts = [
  {
    id: "cycleLayer", group: "actions",
    label: () => msg("Cycle layers at pointer", { id: "layer-finder-cycle" }),
    bindings: [cycleLayerBinding],
  },
  {
    id: "shortcuts", group: "actions", label: () => msg("Keyboard shortcuts"), allowInEditable: true,
    bindings: [
      { kind: "key", key: "/", required: ["ctrlKey"] },
      { kind: "key", key: "/", required: ["metaKey"] },
    ],
  },
  {
    id: "panUp", group: "camera", label: () => msg("Pan up"), cameraDelta: [0, 1, 0],
    bindings: [cameraKey("KeyW", "W"), cameraKey("ArrowUp", "↑", { arrowPan: true, showInHint: false })],
  },
  {
    id: "panLeft", group: "camera", label: () => msg("Pan left"), cameraDelta: [-1, 0, 0],
    bindings: [cameraKey("KeyA", "A"), cameraKey("ArrowLeft", "←", { arrowPan: true, showInHint: false })],
  },
  {
    id: "panDown", group: "camera", label: () => msg("Pan down"), cameraDelta: [0, -1, 0],
    bindings: [cameraKey("KeyS", "S"), cameraKey("ArrowDown", "↓", { arrowPan: true, showInHint: false })],
  },
  {
    id: "panRight", group: "camera", label: () => msg("Pan right"), cameraDelta: [1, 0, 0],
    bindings: [cameraKey("KeyD", "D"), cameraKey("ArrowRight", "→", { arrowPan: true, showInHint: false })],
  },
  {
    id: "zoomOut", group: "camera", label: () => msg("Zoom out"), cameraDelta: [0, 0, 1],
    bindings: [cameraKey("Minus", "-"), cameraKey("NumpadSubtract", "-", { showInHint: false })],
  },
  {
    id: "zoomIn", group: "camera", label: () => msg("Zoom in"), cameraDelta: [0, 0, -1],
    bindings: [cameraKey("Equal", "="), cameraKey("NumpadAdd", "+", { showInHint: false })],
  },
  { id: "import", group: "actions", label: () => msg("Import"), bindings: [actionKey("i")] },
  { id: "screenshot", group: "actions", label: () => msg("Screenshot"), bindings: [actionKey("e")] },
  { id: "record", group: "actions", label: () => msg("Toggle recording"), bindings: [actionKey("r")] },
  { id: "fullscreen", group: "actions", label: () => msg("Toggle fullscreen", { desc: "Icon button label" }), bindings: [actionKey("f")] },
] as const satisfies readonly ShortcutDefinition[];

export type ViewerShortcutId = typeof viewerShortcuts[number]["id"];

const modifiers = ["ctrlKey", "metaKey", "altKey", "shiftKey"] as const;

export function matchesShortcut(binding: ShortcutBinding, event: KeyboardEvent | MouseEvent): boolean {
  if (!modifiers.every(modifier => {
    if (binding.required?.includes(modifier)) return event[modifier];
    return !event[modifier] || (modifier === "shiftKey" && binding.allowExtraShift);
  })) return false;

  switch (binding.kind) {
    case "key": return "key" in event && event.key.toLowerCase() === binding.key;
    case "code": return "code" in event && event.code === binding.code;
    case "click": return event.type === "click" && "button" in event && event.button === binding.button;
  }
}

const modifierLabels: Record<Modifier, () => string> = {
  ctrlKey: () => msg("Ctrl", { desc: "Control keycap" }),
  metaKey: () => msg("Cmd", { desc: "Command keycap" }),
  altKey: () => msg("Alt", { desc: "Alt keycap" }),
  shiftKey: () => msg("Shift", { desc: "Shift keycap" }),
};

export function formatShortcut(binding: ShortcutBinding): string[] {
  const keys = modifiers
    .filter(modifier => binding.required?.includes(modifier))
    .map(modifier => modifierLabels[modifier]());
  switch (binding.kind) {
    case "key": return [...keys, binding.key.toUpperCase()];
    case "code": return [...keys, binding.keycap];
    case "click": return [...keys, msg("Click", { desc: "Pointer gesture keycap" })];
  }
}

export function getShortcutHint(id: ViewerShortcutId): string[] {
  const shortcut = viewerShortcuts.find(shortcut => shortcut.id === id);
  return shortcut?.bindings
    .filter(binding => binding.kind !== "code" || binding.showInHint !== false)
    .flatMap(formatShortcut) ?? [];
}

export function matchViewerKeys(event: KeyboardEvent, enableArrowKeyPan: boolean): ViewerShortcutId[] {
  const editing = event.composedPath().some(target =>
    target instanceof HTMLElement &&
    (target.matches("input, textarea, select") || target.isContentEditable)
  );

  // Physical camera codes and character-based actions can overlap on other layouts.
  return viewerShortcuts.filter(shortcut =>
    (!editing || ("allowInEditable" in shortcut && shortcut.allowInEditable)) &&
    shortcut.bindings.some(binding =>
      (binding.kind !== "code" || !binding.arrowPan || enableArrowKeyPan) &&
      matchesShortcut(binding, event)
    )
  ).map(shortcut => shortcut.id);
}

export function dispatchViewerKey(
  event: KeyboardEvent,
  enableArrowKeyPan: boolean,
  handlers: Partial<Record<ViewerShortcutId, ((event: KeyboardEvent) => false | void) | undefined>>,
): void {
  for (const id of matchViewerKeys(event, enableArrowKeyPan)) {
    const activate = handlers[id];
    if (activate && activate(event) !== false) event.preventDefault();
  }
}

export function getCameraKeyDelta(pressedCodes: ReadonlySet<string>, enableArrowKeyPan: boolean): [number, number, number] {
  let x = 0;
  let y = 0;
  let zoom = 0;
  for (const shortcut of viewerShortcuts) {
    if (!("cameraDelta" in shortcut)) continue;
    const [dx, dy, dz] = shortcut.cameraDelta;
    const isPressed = shortcut.bindings.some(binding =>
      binding.kind === "code" && !binding.arrowPan && pressedCodes.has(binding.code)
    );
    const isArrowPressed = enableArrowKeyPan && shortcut.bindings.some(binding =>
      binding.kind === "code" && binding.arrowPan && pressedCodes.has(binding.code)
    );
    const presses = Number(isPressed) + Number(isArrowPressed);
    x += dx * presses;
    y += dy * presses;
    zoom += dz * presses;
  }
  return [x, y, zoom];
}
