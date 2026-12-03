import { resolveURL } from "untitled-pixi-live2d-engine/cubism";

export async function loadPartNames(
  source: string | File[],
  displayInfo: unknown,
  signal: AbortSignal,
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  if (typeof displayInfo !== "string" || !displayInfo) return names;

  try {
    let json;
    if (typeof source === "string") {
      const response = await fetch(resolveURL(source, displayInfo), { signal });
      if (!response.ok) return names;
      json = await response.json();
    } else {
      const settings = source.find(file => file.name.endsWith(".model3.json"));
      if (!settings) return names;
      const path = decodeURI(resolveURL(settings.webkitRelativePath, displayInfo));
      const file = source.find(file => file.webkitRelativePath === path);
      if (!file) return names;
      json = JSON.parse(await file.text());
    }
    if (Array.isArray(json?.Parts)) {
      for (const part of json.Parts) {
        if (typeof part?.Id === "string" && typeof part.Name === "string" && part.Name.trim()) {
          names.set(part.Id, part.Name.trim());
        }
      }
    }
  } catch {
    // Display info is optional. Fall back to the model's part IDs.
  }

  return names;
}
