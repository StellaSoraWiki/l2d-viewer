type FlagValue = string | number | boolean;

interface FlagDefinition<T extends FlagValue> {
  defaultValue: T;
  visibility: "internal" | "public";
}

interface FeatureFlagValues {
  "december-ui": boolean;
}

export type FeatureFlag = keyof FeatureFlagValues;

const featureFlags: { [K in FeatureFlag]: FlagDefinition<FeatureFlagValues[K]> } = {
  "december-ui": { defaultValue: false, visibility: "internal" },
};

export function getFeatureFlag<K extends FeatureFlag>(flag: K): FeatureFlagValues[K] {
  const { defaultValue, visibility } = featureFlags[flag];
  if (visibility === "public" && typeof window !== "undefined") {
    try {
      const stored = window.localStorage.getItem(`l2d-viewer:flag:${flag}`);
      if (stored !== null) {
        const value: unknown = JSON.parse(stored);
        if (typeof value === typeof defaultValue && (typeof value !== "number" || Number.isFinite(value))) {
          return value as FeatureFlagValues[K];
        }
      }
    } catch {
      // Use the default when storage is unavailable or the saved value is invalid.
    }
  }
  return defaultValue;
}
