interface Point {
  x: number;
  y: number;
}

interface Sweep {
  pointerId: number;
  button: HTMLButtonElement;
  list: HTMLElement;
  id: string;
  visible: boolean;
  point: Point;
  visited: Set<string>;
  dragging: boolean;
}

const dragThreshold = 4;
const edgeSize = 32;
const maxScrollPerFrame = 16;

export class VisibilitySweep {
  private sweep?: Sweep;
  private frame?: number;
  private suppressClick = false;
  private readonly apply: (id: string, visible: boolean) => void;

  constructor(apply: (id: string, visible: boolean) => void) {
    this.apply = apply;
  }

  start(event: PointerEvent, id: string, visible: boolean, list: HTMLElement): void {
    if (!event.isPrimary || event.button !== 0 || this.sweep) return;

    const button = event.composedPath().find(node => node instanceof HTMLButtonElement);
    if (!button) return;
    // Capture on the native button so a stationary release still activates it.
    button.setPointerCapture(event.pointerId);
    this.suppressClick = false;
    this.sweep = {
      pointerId: event.pointerId,
      button,
      list,
      id,
      visible,
      point: { x: event.clientX, y: event.clientY },
      visited: new Set(),
      dragging: false,
    };
  }

  move(event: PointerEvent): void {
    const sweep = this.sweep;
    if (!sweep || sweep.pointerId !== event.pointerId) return;

    const point = { x: event.clientX, y: event.clientY };
    if (!sweep.dragging) {
      if (Math.hypot(point.x - sweep.point.x, point.y - sweep.point.y) < dragThreshold) return;
      sweep.dragging = true;
      this.suppressClick = true;
      this.visit(sweep, sweep.id);
    }

    this.crossRows(sweep, point);
    if (this.sweep === sweep && this.frame === undefined) this.queueScroll(sweep);
  }

  finish(event: PointerEvent): void {
    if (this.sweep?.pointerId !== event.pointerId) return;
    if (event.type === "pointerup" && this.sweep.dragging) this.move(event);
    this.cancel();
  }

  cancel(): void {
    const sweep = this.sweep;
    this.sweep = undefined;
    if (sweep?.button.hasPointerCapture(sweep.pointerId)) {
      sweep.button.releasePointerCapture(sweep.pointerId);
    }
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
  }

  allowsClick(event: MouseEvent): boolean {
    // Keyboard and assistive technology can activate a button without a pointer.
    return event.detail === 0 || !this.suppressClick;
  }

  private visit(sweep: Sweep, id: string): void {
    if (sweep.visited.has(id)) return;
    sweep.visited.add(id);
    this.apply(id, sweep.visible);
  }

  private crossRows(sweep: Sweep, point: Point): void {
    const { list, point: previous } = sweep;
    sweep.point = point;
    const bounds = list.getBoundingClientRect();
    const from = previous.y <= point.y ? previous : point;
    const to = previous.y <= point.y ? point : previous;
    const xAt = (y: number) => from.x + (to.x - from.x) * (y - from.y) / (to.y - from.y);

    // Intersect the movement segment with the visible part of each row.
    // A fast move can cross several rows between pointer events.
    for (const row of list.querySelectorAll<HTMLElement>(":scope > [data-layer-id]")) {
      const id = row.dataset.layerId!;
      if (sweep.visited.has(id)) continue;

      const rect = row.getBoundingClientRect();
      const top = Math.max(rect.top, bounds.top, from.y);
      const bottom = Math.min(rect.bottom, bounds.bottom, to.y);
      if (top > bottom || top >= rect.bottom || top >= bounds.bottom) continue;

      const startX = from.y === to.y ? from.x : xAt(top);
      const endX = from.y === to.y ? to.x : xAt(bottom);
      if (Math.max(startX, endX) >= Math.max(rect.left, bounds.left) &&
          Math.min(startX, endX) < Math.min(rect.right, bounds.right)) {
        this.visit(sweep, id);
      }
    }
  }

  private queueScroll(sweep: Sweep): void {
    this.frame = requestAnimationFrame(() => {
      this.frame = undefined;
      const { list, point } = sweep;
      const bounds = list.getBoundingClientRect();
      if (point.x < bounds.left || point.x >= bounds.right || bounds.height === 0) return;

      const edge = Math.min(edgeSize, bounds.height / 3);
      if (point.y < bounds.top - edge || point.y > bounds.bottom + edge) return;

      const up = Math.max(0, bounds.top + edge - point.y);
      const down = Math.max(0, point.y - bounds.bottom + edge);
      const offset = Math.sign(down - up) *
        Math.ceil(maxScrollPerFrame * Math.min(1, Math.abs(down - up) / edge));
      if (!offset) return;

      const before = list.scrollTop;
      list.scrollTop += offset;
      if (list.scrollTop === before) return;

      // The pointer is stationary, but the rows moved beneath it.
      const y = Math.max(bounds.top, Math.min(point.y, bounds.bottom - 1));
      sweep.point = { x: point.x, y: y + before - list.scrollTop };
      this.crossRows(sweep, { x: point.x, y });
      sweep.point = point;
      if (this.sweep === sweep) this.queueScroll(sweep);
    });
  }
}
