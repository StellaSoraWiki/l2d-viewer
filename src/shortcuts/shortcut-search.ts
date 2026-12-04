import { formatShortcut, shortcutGroups, viewerShortcuts } from "./viewer-shortcuts.js";
import type { ShortcutBinding } from "./viewer-shortcuts.js";

interface ShortcutAvailability {
  importEnabled: boolean;
  arrowPanEnabled: boolean;
}

export function searchViewerShortcuts(
  search: string,
  { importEnabled, arrowPanEnabled }: ShortcutAvailability,
) {
  const query = search.trim().toLocaleLowerCase();
  const chordQuery = query.replace(/\s+/g, "");
  const groups = new Map<keyof typeof shortcutGroups, {
    label: string;
    rows: { label: string; keycaps: string[][] }[];
  }>();

  for (const shortcut of viewerShortcuts) {
    if (shortcut.id === "import" && !importEnabled) continue;
    const bindings: readonly ShortcutBinding[] = shortcut.bindings;
    const keycaps = bindings
      .filter(binding => binding.kind !== "code" || !binding.arrowPan || arrowPanEnabled)
      .map(formatShortcut);
    const label = shortcut.label();

    if (!label.toLocaleLowerCase().includes(query) && !keycaps.some(keys => {
      const chord = keys.join("+").toLocaleLowerCase();
      return chord.includes(chordQuery) || keys.join("").toLocaleLowerCase().includes(chordQuery);
    })) continue;

    let group = groups.get(shortcut.group);
    if (!group) {
      group = { label: shortcutGroups[shortcut.group](), rows: [] };
      groups.set(shortcut.group, group);
    }
    group.rows.push({ label, keycaps });
  }

  return [...groups.values()];
}
