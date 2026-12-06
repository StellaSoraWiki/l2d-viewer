export type ViewerEdition = "november" | "december";

const storageKey = "l2d-viewer:edition";

export function readViewerEdition(): ViewerEdition {
  try {
    if (window.localStorage.getItem(storageKey) === "december") return "december";
  } catch {
    // Use November when storage is unavailable.
  }
  return "november";
}

export function saveViewerEdition(edition: ViewerEdition): void {
  try {
    window.localStorage.setItem(storageKey, edition);
  } catch {
    // The current viewer can still switch editions.
  }
}
