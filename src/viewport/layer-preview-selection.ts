export type LayerPreviewIntent = {
  id: string;
  source: "hover" | "focus";
  active: boolean;
} | {
  id: string;
  source: "hold";
} | {
  id?: string;
  source: "sweep";
};

export class LayerPreviewSelection {
  private readonly transient = new Map<"hover" | "focus", string>();
  private held?: string;
  private swept?: string;

  get heldId(): string | undefined {
    return this.held;
  }

  get id(): string | undefined {
    return this.swept ?? [...this.transient.values()].at(-1) ?? this.held;
  }

  apply(intent: LayerPreviewIntent): void {
    if (intent.source === "sweep") {
      this.swept = intent.id;
    } else if (intent.source === "hold") {
      this.transient.clear();
      this.held = this.held === intent.id ? undefined : intent.id;
    } else if (intent.active) {
      this.transient.delete(intent.source);
      this.transient.set(intent.source, intent.id);
    } else if (this.transient.get(intent.source) === intent.id) {
      this.transient.delete(intent.source);
    }
  }

  clear(): void {
    this.transient.clear();
    this.held = undefined;
    this.swept = undefined;
  }
}
