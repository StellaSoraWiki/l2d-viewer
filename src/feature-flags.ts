export type FeatureFlag = "december-ui";

const featureFlags: Record<FeatureFlag, {
  defaultEnabled: boolean;
  visibility: "internal" | "public";
}> = {
  "december-ui": { defaultEnabled: false, visibility: "internal" },
};

const storageKey = (flag: FeatureFlag) => `l2d-viewer:flag:${flag}`;

function parseFlag(value: string | null): boolean | undefined {
  if (value === "1") return true;
  if (value === "0") return false;
  return undefined;
}

export function isFeatureEnabled(flag: FeatureFlag): boolean {
  const definition = featureFlags[flag];
  if (typeof window === "undefined") return definition.defaultEnabled;

  const override = parseFlag(new URLSearchParams(window.location.search).get(storageKey(flag)));
  if (override !== undefined) return override;

  if (definition.visibility === "public") {
    try {
      return parseFlag(window.localStorage.getItem(storageKey(flag))) ?? definition.defaultEnabled;
    } catch {
      // Embedded viewers can run with browser storage disabled.
    }
  }

  return definition.defaultEnabled;
}
