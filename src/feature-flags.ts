import { msg } from "@lit/localize";

export type FlagValue = string | number | boolean;

type FlagDefinition<T extends FlagValue> = { defaultValue: T } & (
  | { visibility: "internal" }
  | { visibility: "public"; label: () => string }
);

interface FeatureFlagValues {
  "december-ui": boolean;
}

export type FeatureFlag = keyof FeatureFlagValues;

const featureFlags: { [K in FeatureFlag]: FlagDefinition<FeatureFlagValues[K]> } = {
  "december-ui": { defaultValue: false, visibility: "public", label: () => msg("Dec 2026 Design") },
};

const unsavedFlags = new Map<FeatureFlag, FlagValue>();

export function getFeatureFlag<K extends FeatureFlag>(flag: K): FeatureFlagValues[K] {
  const { defaultValue, visibility } = featureFlags[flag];
  if (visibility === "public" && typeof window !== "undefined") {
    if (unsavedFlags.has(flag)) return unsavedFlags.get(flag) as FeatureFlagValues[K];
    try {
      const stored = window.localStorage.getItem(`l2d-viewer:flag:${flag}`);
      if (stored !== null) {
        const value: unknown = JSON.parse(stored);
        if (typeof value === typeof defaultValue && (typeof value !== "number" || Number.isFinite(value))) {
          return value as FeatureFlagValues[K];
        }
      } else if (flag === "december-ui" && window.localStorage.getItem("l2d-viewer:edition") === "december") {
        return true as FeatureFlagValues[K];
      }
    } catch {
      // Use the default when storage is unavailable or the saved value is invalid.
    }
  }
  return defaultValue;
}

export function getPublicFeatureFlags() {
  return (Object.keys(featureFlags) as FeatureFlag[]).flatMap(flag => {
    const definition = featureFlags[flag];
    return definition.visibility === "public"
      ? [{ flag, label: definition.label(), value: getFeatureFlag(flag) as FlagValue }]
      : [];
  });
}

export function setPublicFeatureFlag(flag: FeatureFlag, value: FlagValue): void {
  const definition = featureFlags[flag];
  if (definition.visibility !== "public" || typeof value !== typeof definition.defaultValue ||
      (typeof value === "number" && !Number.isFinite(value))) return;
  try {
    window.localStorage.setItem(`l2d-viewer:flag:${flag}`, JSON.stringify(value));
  } catch {
    unsavedFlags.set(flag, value);
    return;
  }
  unsavedFlags.delete(flag);
}
