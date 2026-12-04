import { localized, msg } from "@lit/localize";
import { LitElement, css, html } from "lit";
import { customElement, property, query } from "lit/decorators.js";

@localized()
@customElement("stellar-layer-finder-menu")
export class StellarLayerFinderMenu extends LitElement {
  @property({ attribute: false }) options: readonly { id: string; name: string }[] = [];
  @query(".anchor") private anchor!: HTMLElement;
  @query(".choices") private choices!: HTMLElement;

  private readonly listeners = new AbortController();

  override disconnectedCallback(): void {
    this.listeners.abort();
    super.disconnectedCallback();
  }

  static override styles = css`
    :host {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 20;
    }
    .anchor {
      position: absolute;
      width: 0;
      height: 0;
    }
    .choices {
      inset: auto;
      margin: 0;
      box-sizing: border-box;
      width: max-content;
      pointer-events: auto;
      overflow: auto;
      padding: 4px;
      border: 1px solid var(--stellar-inset);
      border-radius: 6px;
      background: var(--stellar-base);
      color: var(--stellar-foreground);
      font: inherit;
    }
    .choices:not([popover]) {
      position: absolute;
    }
    .choices[data-anchor] {
      position-area: bottom span-right;
      position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
    }
    button {
      display: block;
      width: 100%;
      min-height: var(--stellar-min-dense-touch-target);
      padding: 4px 8px;
      border: 0;
      border-radius: 4px;
      text-align: start;
      background: transparent;
      color: inherit;
      font: inherit;
      overflow-wrap: anywhere;
    }
    button:is(:hover, :focus-visible) {
      background: var(--stellar-inset);
    }
  `;

  async show(x: number, y: number, trigger: HTMLElement | null): Promise<void> {
    await this.updateComplete;
    if (!this.isConnected) return;

    const host = this.getBoundingClientRect();
    const viewport = window.visualViewport;
    const left = Math.max(host.left, viewport?.offsetLeft ?? 0);
    const top = Math.max(host.top, viewport?.offsetTop ?? 0);
    const right = Math.min(host.right, (viewport?.offsetLeft ?? 0) + (viewport?.width ?? document.documentElement.clientWidth));
    const bottom = Math.min(host.bottom, (viewport?.offsetTop ?? 0) + (viewport?.height ?? document.documentElement.clientHeight));
    this.anchor.style.left = `${x - host.left}px`;
    this.anchor.style.top = `${y - host.top}px`;
    const menu = this.choices;
    menu.style.maxWidth = `${Math.max(0, right - left)}px`;
    menu.style.maxHeight = `${Math.max(0, bottom - top)}px`;

    const native = typeof menu.showPopover === "function";
    if (native) {
      menu.setAttribute("popover", "manual");
      menu.toggleAttribute("data-anchor", CSS.supports("position-area", "bottom span-right"));
      menu.showPopover({ source: this.anchor });
    }
    // The touch that opened the menu is still down. Dismiss only on a new
    // outside press, and let the finder button handle its own toggle.
    this.ownerDocument.addEventListener("pointerdown", event => {
      const path = event.composedPath();
      if (!path.includes(menu) && (!trigger || !path.includes(trigger))) this.requestDismiss(false);
    }, { signal: this.listeners.signal });
    const rect = menu.getBoundingClientRect();
    if (!menu.hasAttribute("data-anchor") ||
      rect.left < left || rect.right > right || rect.top < top || rect.bottom > bottom) {
      menu.removeAttribute("data-anchor");
      const place = (point: number, size: number, min: number, max: number) =>
        Math.max(min, Math.min(max - size, point + size <= max ? point : point - size));
      menu.style.left = `${place(x, rect.width, left, right) - (native ? 0 : host.left)}px`;
      menu.style.top = `${place(y, rect.height, top, bottom) - (native ? 0 : host.top)}px`;
    }
    menu.querySelector("button")?.focus({ preventScroll: true });
  }

  private keydown(event: KeyboardEvent): void {
    if (event.key === "Tab") {
      // Move focus to the trigger before the browser continues tabbing.
      this.requestDismiss(true);
      return;
    }
    const buttons = Array.from(this.choices.querySelectorAll("button"));
    const current = buttons.indexOf(event.target as HTMLButtonElement);
    const last = buttons.length - 1;
    let next: number;
    switch (event.key) {
      case "ArrowDown": next = current === last ? 0 : current + 1; break;
      case "ArrowUp": next = current <= 0 ? last : current - 1; break;
      case "Home": next = 0; break;
      case "End": next = last; break;
      default: return;
    }
    event.preventDefault();
    buttons[next]?.focus();
  }

  private requestDismiss(restoreFocus: boolean): void {
    this.dispatchEvent(new CustomEvent("finder-dismiss", { detail: restoreFocus }));
  }

  override render() {
    return html`
      <span class="anchor" aria-hidden="true"></span>
      <div class="choices" role="menu" aria-label=${msg("Layers at this point", { id: "layer-finder-choices" })}
        @keydown=${this.keydown}>
        ${this.options.map(option => html`
          <button type="button" role="menuitem" tabindex="-1"
            @click=${() => this.dispatchEvent(new CustomEvent("finder-select", { detail: option.id }))}>
            ${option.name}
          </button>
        `)}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "stellar-layer-finder-menu": StellarLayerFinderMenu;
  }
}
