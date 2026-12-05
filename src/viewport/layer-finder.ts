type Point = { x: number; y: number };
export type FinderChoices = Point & { ids: readonly string[] };

const HOLD_MS = 500;
const HOLD_SLOP = 8;

interface FinderCallbacks {
  hit: (point: Point) => string[];
  preview: (id?: string) => void;
  finish: (id?: string) => void;
  open: (choices: FinderChoices) => void;
  isCycleClick: (event: MouseEvent) => boolean;
}

export class LayerFinder {
  private choices?: FinderChoices;
  private point?: Point;
  private cycleId?: string;
  private touch?: { id: number; origin: Point; point: Point; timer: ReturnType<typeof setTimeout> };

  private readonly callbacks: FinderCallbacks;

  constructor(callbacks: FinderCallbacks) {
    this.callbacks = callbacks;
  }

  reset(): void {
    this.choices = undefined;
    this.point = undefined;
    this.cycleId = undefined;
    this.clearTouch();
  }

  down(event: PointerEvent): void {
    if (this.choices || event.pointerType !== "touch") return;
    if (!event.isPrimary) {
      if (this.touch) this.cancelTouch(this.touch.id);
      return;
    }
    if (this.touch) return;
    const point = { x: event.clientX, y: event.clientY };
    this.callbacks.preview(this.callbacks.hit(point)[0]);
    this.touch = { id: event.pointerId, origin: point, point, timer: this.startHold() };
  }

  private startHold(): ReturnType<typeof setTimeout> {
    return setTimeout(() => {
      if (!this.touch) return;
      const at = this.touch.point;
      const ids = this.callbacks.hit(at);
      if (ids.length <= 1) return;
      this.choices = { ...at, ids };
      this.callbacks.open(this.choices);
    }, HOLD_MS);
  }

  move(event: PointerEvent): void {
    if (this.choices) return;
    const point = { x: event.clientX, y: event.clientY };
    if (event.pointerType === "touch") {
      const touch = this.touch;
      if (!touch || touch.id !== event.pointerId) return;
      touch.point = point;
      if (Math.hypot(point.x - touch.origin.x, point.y - touch.origin.y) > HOLD_SLOP) {
        clearTimeout(touch.timer);
        touch.origin = point;
        touch.timer = this.startHold();
      }
    } else if (this.touch) return;
    const ids = this.hitsAt(point);
    this.callbacks.preview(this.cycleId ?? ids[0]);
  }

  up(event: PointerEvent): void {
    if (this.touch?.id !== event.pointerId) return;
    this.clearTouch();
    if (!this.choices) this.callbacks.finish(this.callbacks.hit({ x: event.clientX, y: event.clientY })[0]);
  }

  click(event: MouseEvent): void {
    if (this.choices || this.touch) return;
    const ids = this.hitsAt({ x: event.clientX, y: event.clientY });
    if (this.callbacks.isCycleClick(event)) {
      const current = this.cycleId ? ids.indexOf(this.cycleId) : -1;
      this.cycleId = ids.length ? ids[(current + 1) % ids.length] : undefined;
      this.callbacks.preview(this.cycleId);
      return;
    }
    this.callbacks.finish(this.cycleId ?? ids[0]);
  }

  cancelTouch(pointerId: number): void {
    if (this.touch?.id !== pointerId) return;
    this.clearTouch();
    if (!this.choices) this.callbacks.preview();
  }

  leave(): void {
    if (this.choices || this.touch) return;
    this.point = undefined;
    this.cycleId = undefined;
    this.callbacks.preview();
  }

  private hitsAt(point: Point): string[] {
    const ids = this.callbacks.hit(point);
    if (point.x !== this.point?.x || point.y !== this.point.y || !ids.includes(this.cycleId ?? "")) {
      this.cycleId = undefined;
    }
    this.point = point;
    return ids;
  }

  private clearTouch(): void {
    clearTimeout(this.touch?.timer);
    this.touch = undefined;
  }
}
