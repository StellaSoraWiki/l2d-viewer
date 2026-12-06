import { localized, msg, str } from "@lit/localize";
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { customElement, property, query } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { Blend, Eye, EyeClosed, RotateCcw, ScanEye } from "lucide-static";

import type { LayerChange, ModelLayer } from "../../model/layers-controller.js";
import type { LayerPreviewIntent } from "../../viewport/layer-preview-selection.js";
import type { StellarConfirmationDialog } from "../confirmation-dialog/confirmation-dialog.js";
import "../confirmation-dialog/confirmation-dialog.js";
import type { StellarField } from "../field/field.js";
import "../field/field.js";
import "../icon-button/icon-button.js";
import "../list-item/list-item.js";
import "../list/list.js";
import "../panel-header/panel-header.js";

import { LayerSweep } from "./layer-sweep.js";

export type LayerChangeEvent = CustomEvent<LayerChange>;
export type LayerPreviewIntentEvent = CustomEvent<LayerPreviewIntent>;

@localized()
@customElement("stellar-layers-panel")
export class StellarLayersPanel extends LitElement {
  @property({ attribute: false }) layers: readonly ModelLayer[] = [];
  @query("stellar-confirmation-dialog") private resetDialog!: StellarConfirmationDialog;

  @query("stellar-list") private list!: HTMLElement;

  private readonly sweep = new LayerSweep();
  private readonly rowAnimations = new Set<Animation>();
  private motionScrollTop = 0;
  private rowBoundsBefore?: ReturnType<StellarLayersPanel["visibleRows"]>;

  @property({ type: Boolean }) previewEnabled = false;
  @property({ attribute: false }) previewLayerId?: string;

  @property({ attribute: false }) heldPreviewLayerId?: string;

  private namePointerType = "";
  private pointerFocusTarget?: Element;

  @property({ attribute: false }) highlightedLayer?: string;

  centerLayer(id: string): void {
    const list = this.renderRoot.querySelector("stellar-list");
    const row = this.renderRoot.querySelector<HTMLElement>(`[data-layer-id="${CSS.escape(id)}"]`);
    if (!list || !row) return;
    const scroller = list.getBoundingClientRect();
    this.finishRowMotion();
    const bounds = row.getBoundingClientRect();
    list.scrollTop += bounds.top + bounds.height / 2 - (scroller.top + list.clientHeight / 2);
  }

  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      flex: none;
      max-block-size: var(--layers-max-height, none);
    }

    section {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-block-size: 0;
    }

    stellar-panel-header {
      flex: none;
      scroll-snap-align: start;
    }

    stellar-list {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      grid-auto-rows: var(--stellar-min-dense-touch-target);
      align-content: start;
      min-block-size: 0;
      overflow: auto;
      overscroll-behavior-y: contain;
    }

    stellar-list[data-preview-enabled] {
      grid-auto-rows: var(--stellar-min-touch-target);
    }

    stellar-list-item {
      content-visibility: auto;
      contain-intrinsic-block-size: var(--stellar-min-dense-touch-target);
      transform-origin: top left;
    }

    [data-preview-enabled] > stellar-list-item {
      contain-intrinsic-block-size: var(--stellar-min-touch-target);
    }

    h2 {
      min-inline-size: min-content;
      overflow-wrap: normal;
      margin: 0;
      font: inherit;
      font-weight: 500;
    }

    stellar-list-item[data-finder-highlight] {
      background: color-mix(in oklab, var(--stellar-primary) 30%, transparent);
    }

    stellar-list-item[data-hidden-layer] {
      opacity: 0.5;
    }

    stellar-list-item[data-previewed]::part(row) {
      background: color-mix(in oklab, currentColor 16%, transparent);
    }

    stellar-list-item::part(label) {
      inline-size: 100%;
    }

    .layer-name {
      display: block;
      inline-size: 100%;
      min-block-size: var(--stellar-min-touch-target);
      padding: 0;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;
      touch-action: pan-x pinch-zoom;
      -webkit-user-select: none;
      user-select: none;
    }

    .layer-name:focus-visible {
      outline: var(--stellar-focus-ring-width) solid var(--stellar-primary);
      outline-offset: calc(-1 * var(--stellar-focus-ring-width));
    }

    stellar-field {
      font-variant-numeric: tabular-nums;
    }

    stellar-field::part(field) {
      min-block-size: var(--stellar-min-dense-touch-target);
      background: transparent;
      gap: 0;
    }

    stellar-field:focus-within::part(field) {
      background: var(--stellar-inset);
    }

    stellar-field::part(input) {
      min-block-size: var(--stellar-min-dense-touch-target);
      inline-size: 3ch;
      text-align: end;
      padding: 0;
      appearance: textfield;
    }

    stellar-field::part(input)::-webkit-inner-spin-button,
    stellar-field::part(input)::-webkit-outer-spin-button {
      appearance: none;
      margin: 0;
    }

    stellar-list-item stellar-icon-button::part(button) {
      inline-size: var(--stellar-min-dense-touch-target);
      block-size: var(--stellar-min-dense-touch-target);
      padding: 0;
    }

    .visibility-toggle::part(button) {
      touch-action: none;
      user-select: none;
    }

    .icon {
      display: inline-flex;
      flex: none;
    }

    .opacity-icon {
      margin-inline-end: 4px;
    }

    stellar-list-item svg {
      inline-size: 20px;
      block-size: 20px;
    }
  `;

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.sweep.cancel();
    this.finishRowMotion();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("previewEnabled")) {
      this.finishRowMotion();
      if (this.list && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        this.rowBoundsBefore = this.visibleRows(this.list);
      }
    }
    if (!this.layers.length || (changed.has("previewEnabled") && !this.previewEnabled)) {
      this.sweep.cancel();
    }
  }

  private visibleRows(list: HTMLElement): Map<Element, { top: number; height: number }> {
    const rows = new Map<Element, { top: number; height: number }>();
    const style = getComputedStyle(list);
    const height = parseFloat(style.gridAutoRows);
    if (!(height > 0)) return rows;

    // Grid tracks keep every row the same height, including skipped content.
    // Read the current scroll position so this also works before a scroll event.
    const top = parseFloat(style.paddingTop) - list.scrollTop;
    const first = Math.max(0, Math.floor(-top / height));
    const end = Math.min(list.children.length, Math.ceil((list.clientHeight - top) / height));
    for (let index = first; index < end; index++) {
      rows.set(list.children[index], { top: top + index * height, height });
    }
    return rows;
  }

  protected override updated(): void {
    const before = this.rowBoundsBefore;
    this.rowBoundsBefore = undefined;
    if (!before?.size || !this.list) return;

    const list = this.list;
    this.motionScrollTop = list.scrollTop;
    for (const [row, to] of this.visibleRows(list)) {
      const from = before.get(row);
      if (!from || (from.top === to.top && from.height === to.height)) continue;
      const animation = row.animate(
        [{ transform: `translateY(${from.top - to.top}px) scaleY(${from.height / to.height})` }, { transform: "none" }],
        // Material 3 Expressive Fast Spatial web curve.
        { duration: 350, easing: "cubic-bezier(0.42, 1.67, 0.21, 0.90)" },
      );
      this.rowAnimations.add(animation);
      const forget = () => this.rowAnimations.delete(animation);
      animation.finished.then(forget, forget);
    }
  }

  private finishRowMotion(): void {
    for (const animation of this.rowAnimations) animation.cancel();
    this.rowAnimations.clear();
  }

  private onListScroll(): void {
    if (this.list.scrollTop !== this.motionScrollTop) this.finishRowMotion();
  }

  override render() {
    if (this.layers.length === 0) return nothing;

    return html`
      <section
        aria-labelledby="layers-heading"
        @pointerdown=${this.noteSweepPointerDown}
        @pointermove=${(event: PointerEvent) => this.sweep.move(event)}
        @pointerup=${(event: PointerEvent) => this.sweep.finish(event)}
        @pointercancel=${(event: PointerEvent) => this.sweep.finish(event)}
        @lostpointercapture=${(event: PointerEvent) => this.sweep.finish(event)}
      >
        <stellar-panel-header exportparts="header, actions">
          <h2 id="layers-heading" part="heading">${msg("Layers", { id: "layers-heading" })}</h2>
          <stellar-icon-button
            slot="actions"
            variant="text"
            title=${msg("Reset layers", { id: "layers-reset-label" })}
            @click=${this.openResetDialog}
          >
            <span class="icon" aria-hidden="true">${unsafeHTML(RotateCcw)}</span>
          </stellar-icon-button>
          ${this.renderPreviewToggle()}
          <slot name="actions" slot="actions"></slot>
        </stellar-panel-header>
        <stellar-list
          role="list"
          part="list"
          ?data-preview-enabled=${this.previewEnabled}
          @scroll=${this.onListScroll}
        >
          ${repeat(this.layers, layer => layer.id, layer => this.renderLayer(layer))}
        </stellar-list>
        <stellar-confirmation-dialog
          .heading=${msg("Reset layers?", { id: "layers-reset-heading" })}
          .confirmLabel=${msg("Reset")}
          .cancelLabel=${msg("Cancel", { id: "layers-reset-cancel" })}
          @confirm=${this.requestReset}
        ></stellar-confirmation-dialog>
      </section>
    `;
  }

  private openResetDialog(event: Event): void {
    this.resetDialog.showModal(event.currentTarget as HTMLElement);
  }

  private requestReset(): void {
    this.dispatchEvent(new Event("layers-reset", { bubbles: true, composed: true }));
  }

  private renderPreviewToggle() {
    const label = msg("Highlight layers", { id: "layer-preview-toggle" });
    return html`
      <stellar-icon-button
        slot="actions"
        variant=${this.previewEnabled ? "selected" : "text"}
        .pressed=${this.previewEnabled}
        aria-label=${label}
        title=${label}
        @click=${() => this.dispatchEvent(new CustomEvent("layer-preview-toggle", { bubbles: true, composed: true }))}
      >
        <span class="icon" aria-hidden="true">${unsafeHTML(ScanEye)}</span>
      </stellar-icon-button>
    `;
  }

  private renderLayer(layer: ModelLayer) {
    return html`
      <stellar-list-item
        role="listitem"
        data-layer-id=${layer.id}
        ?data-finder-highlight=${layer.id === this.highlightedLayer}
        title=${layer.name}
        ?data-hidden-layer=${!layer.visible}
        ?data-previewed=${this.previewEnabled && this.previewLayerId === layer.id}
        @pointerenter=${(event: PointerEvent) => this.previewHover(event, layer.id, true)}
        @pointerleave=${(event: PointerEvent) => this.previewHover(event, layer.id, false)}
        @pointerdown=${this.notePointerFocus}
        @pointercancel=${this.clearPointerFocus}
        @click=${this.clearPointerFocus}
        @focusin=${(event: FocusEvent) => this.previewFocus(event, layer.id, true)}
        @focusout=${(event: FocusEvent) => this.previewFocus(event, layer.id, false)}
      >
        ${this.previewEnabled ? html`
          <button
            slot="label"
            class="layer-name"
            type="button"
            aria-pressed=${this.heldPreviewLayerId === layer.id}
            @pointerdown=${(event: PointerEvent) => this.startPreviewSweep(event, layer.id)}
            @click=${(event: PointerEvent) => this.holdPreview(event, layer.id)}
          >${layer.name}</button>
        ` : html`<span slot="label">${layer.name}</span>`}
        <stellar-field
          slot="end"
          type="number"
          min="0"
          max="100"
          step="1"
          inputmode="numeric"
          aria-label=${msg(str`Opacity percent for ${layer.name}`, { id: "layer-opacity" })}
          .value=${String(Math.round(layer.opacity * 100))}
          @scrub=${(event: Event) => this.commitOpacity(event, layer)}
          @change=${(event: Event) => this.commitOpacity(event, layer)}
          @keydown=${this.handleOpacityKeydown}
        >
          <span slot="start" class="icon opacity-icon" aria-hidden="true">${unsafeHTML(Blend)}</span>
          <span slot="end" aria-hidden="true">%</span>
        </stellar-field>
        <stellar-icon-button
          slot="end"
          variant="text"
          class="visibility-toggle"
          .pressed=${layer.visible}
          aria-label=${msg(str`Visibility for ${layer.name}`, { id: "layer-visibility" })}
          @pointerdown=${(event: PointerEvent) => {
            this.sweep.start(event, layer.id, this.list, {
              visit: id => this.changeLayer({ id, visible: !layer.visible }),
            });
          }}
          @click=${(event: MouseEvent) => {
            if (this.sweep.allowsClick(event)) this.changeLayer({ id: layer.id, visible: !layer.visible });
          }}
        >
          <span class="icon" aria-hidden="true">${unsafeHTML(layer.visible ? Eye : EyeClosed)}</span>
        </stellar-icon-button>
      </stellar-list-item>
    `;
  }

  private previewHover(event: PointerEvent, id: string, active: boolean): void {
    if (event.pointerType !== "touch") this.emitPreviewIntent({ id, source: "hover", active });
  }

  private notePointerFocus(event: PointerEvent): void {
    this.namePointerType = event.pointerType;
    this.pointerFocusTarget = event.composedPath().find(
      (target): target is Element => target instanceof Element && target.matches("button, input"),
    );
  }

  private clearPointerFocus(): void {
    this.pointerFocusTarget = undefined;
  }

  private previewFocus(event: FocusEvent, id: string, active: boolean): void {
    if (active) {
      const target = event.composedPath()[0];
      const fromPointer = target === this.pointerFocusTarget;
      this.clearPointerFocus();
      active = !fromPointer && target instanceof Element && target.matches(":focus-visible");
    } else if (event.relatedTarget instanceof Node && (event.currentTarget as Node).contains(event.relatedTarget)) {
      return;
    }
    this.emitPreviewIntent({ id, source: "focus", active });
  }

  private readonly noteSweepPointerDown = {
    capture: true,
    handleEvent: (event: PointerEvent) => this.sweep.pointerDown(event),
  };

  private startPreviewSweep(event: PointerEvent, id: string): void {
    if (event.pointerType !== "touch") return;

    this.sweep.start(event, id, this.list, {
      visit: id => this.emitPreviewIntent({ source: "sweep", id }),
      revisit: true,
      end: () => this.emitPreviewIntent({ source: "sweep" }),
    });
  }

  private holdPreview(event: PointerEvent, id: string): void {
    if (!this.sweep.allowsClick(event)) return;
    // WebKit can report a touch-generated click as mouse input.
    const pointerType = this.namePointerType || event.pointerType;
    this.namePointerType = "";
    if (pointerType === "touch" || event.detail === 0) this.emitPreviewIntent({ id, source: "hold" });
  }

  private emitPreviewIntent(detail: LayerPreviewIntent): void {
    if (!this.previewEnabled) return;
    this.dispatchEvent(new CustomEvent("layer-preview-intent", { detail, bubbles: true, composed: true }));
  }

  private commitOpacity(event: Event, layer: ModelLayer): void {
    const field = event.currentTarget as StellarField;
    const value = field.value.trim() ? Number(field.value) : NaN;
    if (!Number.isFinite(value)) {
      field.value = String(Math.round(layer.opacity * 100));
      return;
    }
    const percent = Math.min(100, Math.max(0, Math.round(value)));
    field.value = String(percent);
    this.changeLayer({ id: layer.id, opacity: percent / 100 });
  }

  private handleOpacityKeydown(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      (event.currentTarget as StellarField).blur();
    }
  }

  private changeLayer(detail: LayerChange): void {
    this.dispatchEvent(new CustomEvent<LayerChange>("layer-change", { detail, bubbles: true, composed: true }));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "stellar-layers-panel": StellarLayersPanel;
  }
}
