export class ModelLoadRequest {
  private active: AbortController | null = null;

  get pending(): boolean {
    return this.active !== null;
  }

  get signal(): AbortSignal | null {
    return this.active?.signal ?? null;
  }

  begin(): AbortSignal {
    const previous = this.active;
    const controller = new AbortController();
    this.active = controller;
    previous?.abort();
    return controller.signal;
  }

  finish(signal: AbortSignal): void {
    if (this.active?.signal === signal) this.active = null;
  }

  cancel(): void {
    const controller = this.active;
    this.active = null;
    controller?.abort();
  }
}
