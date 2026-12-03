const presetColors = {
  black: "#000000",
  blue: "#0000FF",
  green: "#00FF00",
} as const;

export class BackgroundPreference {
  private option = "none";
  private custom = "#ffffff";

  get selection(): string {
    return this.option;
  }

  get customColor(): string {
    return this.custom;
  }

  get color(): string | null {
    if (this.option === "custom") return this.custom;
    return presetColors[this.option as keyof typeof presetColors] ?? null;
  }

  select(option: string): void {
    if (option === "none" || option === "custom" || Object.hasOwn(presetColors, option)) {
      this.option = option;
    }
  }

  setCustomColor(color: string): void {
    if (/^#[\da-f]{6}$/i.test(color)) this.custom = color;
  }
}

interface BackgroundRenderer {
  background: { color: unknown; alpha: number; clearBeforeRender: boolean };
}

export function applyBackground(renderer: BackgroundRenderer, color: string | null): void {
  const { background } = renderer;
  background.color = color === null ? 0 : Number.parseInt(color.slice(1), 16);
  background.alpha = color === null ? 0 : 1;
  background.clearBeforeRender = true;
}
