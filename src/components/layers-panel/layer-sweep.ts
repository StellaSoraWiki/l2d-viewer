interface Point {
  x: number;
  y: number;
}

interface SweepAction {
  visit: (id: string) => void;
  revisit?: boolean;
  end?: () => void;
}

interface Sweep {
  pointerId: number;
  button: HTMLButtonElement;
  list: HTMLElement;
  id: string;
  scrollport: HTMLElement;
  clippers: Element[];
  action: SweepAction;
  point: Point;
  visited: Set<string>;
  dragging: boolean;
}

function clippingAncestors(element: Element): Element[] {
  const clippers: Element[] = [];
  for (let node = element; ;) {
    const root = node.getRootNode();
    const parent = node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
    if (!parent) return clippers;
    if (getComputedStyle(parent).overflowY !== "visible") clippers.push(parent);
    node = parent;
  }
}

function visibleBounds({ scrollport, clippers }: Sweep) {
  const { left, right, top, bottom } = scrollport.getBoundingClientRect();
  let visibleTop = Math.max(top, 0);
  let visibleBottom = Math.min(bottom, scrollport.ownerDocument.documentElement.clientHeight);
  for (const clipper of clippers) {
    const rect = clipper.getBoundingClientRect();
    const clipTop = rect.top + clipper.clientTop;
    visibleTop = Math.max(visibleTop, clipTop);
    visibleBottom = Math.min(visibleBottom, clipTop + clipper.clientHeight);
  }
  return { left, right, top: visibleTop, bottom: visibleBottom };
}

const dragThreshold = 4;
const edgeSize = 32;
const maxScrollPerFrame = 16;

export class LayerSweep {
  private sweep?: Sweep;
  private frame?: number;
  private clickToSuppress?: HTMLButtonElement;

  start(event: PointerEvent, id: string, list: HTMLElement, scrollport: HTMLElement, action: SweepAction): void {
    if (!event.isPrimary || event.button !== 0 || this.sweep) return;

    const button = event.composedPath().find(node => node instanceof HTMLButtonElement);
    if (!button) return;
    // Capture on the native button so a stationary release still activates it.
    button.setPointerCapture(event.pointerId);
    this.sweep = {
      pointerId: event.pointerId,
      button,
      list,
      id,
      scrollport,
      clippers: clippingAncestors(scrollport),
      action,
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
      this.clickToSuppress = sweep.button;
      sweep.scrollport.setAttribute("data-sweeping", "");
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
    if (sweep?.dragging) {
      sweep.scrollport.removeAttribute("data-sweeping");
      sweep.action.end?.();
    }
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
  }

  pointerDown(event: PointerEvent): void {
    if (event.isPrimary && !this.sweep) this.clickToSuppress = undefined;
  }

  allowsClick(event: MouseEvent): boolean {
    // Keyboard and assistive technology can activate a button without a pointer.
    return event.detail === 0 || !this.clickToSuppress || !event.composedPath().includes(this.clickToSuppress);
  }

  private visit(sweep: Sweep, id: string): void {
    if (!sweep.action.revisit && sweep.visited.has(id)) return;
    sweep.visited.add(id);
    sweep.action.visit(id);
  }

  private crossRows(sweep: Sweep, point: Point): void {
    const { list, point: previous } = sweep;
    sweep.point = point;
    const bounds = visibleBounds(sweep);
    const from = previous.y <= point.y ? previous : point;
    const to = previous.y <= point.y ? point : previous;
    const xAt = (y: number) => from.x + (to.x - from.x) * (y - from.y) / (to.y - from.y);

    // Intersect the movement segment with the visible part of each row.
    // A fast move can cross several rows between pointer events.
    const rows = [...list.querySelectorAll<HTMLElement>(":scope > [data-layer-id]")];
    if (point.y < previous.y) rows.reverse();
    for (const row of rows) {
      const id = row.dataset.layerId!;
      if (!sweep.action.revisit && sweep.visited.has(id)) continue;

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
      const { scrollport, point } = sweep;
      const bounds = visibleBounds(sweep);
      const height = bounds.bottom - bounds.top;
      if (point.x < bounds.left || point.x >= bounds.right || height <= 0) return;

      const edge = Math.min(edgeSize, height / 3);
      if (point.y < bounds.top - edge || point.y > bounds.bottom + edge) return;

      const up = Math.max(0, bounds.top + edge - point.y);
      const down = Math.max(0, point.y - bounds.bottom + edge);
      const offset = Math.sign(down - up) *
        Math.ceil(maxScrollPerFrame * Math.min(1, Math.abs(down - up) / edge));
      if (!offset) return;

      const before = scrollport.scrollTop;
      scrollport.scrollTop += offset;
      if (scrollport.scrollTop === before) return;

      // The pointer is stationary, but the rows moved beneath it.
      const y = Math.max(bounds.top, Math.min(point.y, bounds.bottom - 1));
      sweep.point = { x: point.x, y: y + before - scrollport.scrollTop };
      this.crossRows(sweep, { x: point.x, y });
      sweep.point = point;
      if (this.sweep === sweep) this.queueScroll(sweep);
    });
  }
}
