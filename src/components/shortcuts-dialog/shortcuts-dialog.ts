import { css, html, LitElement } from "lit";
import { customElement, property, query } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { Search, X } from "lucide-static";
import { modernNormalizeStyles } from "../../styles/modern-normalize-styles.js";

export interface ShortcutDialogGroup {
  label: string;
  rows: readonly { label: string; keycaps: readonly string[][] }[];
}

@customElement("stellar-shortcuts-dialog")
export class StellarShortcutsDialog extends LitElement {
  @property({ attribute: false }) groups: readonly ShortcutDialogGroup[] = [];
  @property() heading = "";
  @property() closeLabel = "";
  @property() searchLabel = "";
  @property() emptyLabel = "";
  @property() search = "";

  @query("dialog") private dialog!: HTMLDialogElement;
  @query(".results") private results!: HTMLElement;
  @query("input") private searchInput!: HTMLInputElement;
  @query("button") private closeButton!: HTMLButtonElement;

  private stopPositioning?: () => void;

  static override styles = [modernNormalizeStyles, css`
    dialog {
      position: fixed;
      inset: var(--dialog-y) auto auto var(--dialog-x);
      translate: -50% -50%;
      margin: 0;
      inline-size: min(28rem, var(--dialog-width));
      max-inline-size: none;
      max-block-size: min(32rem, var(--dialog-height));
      padding: 0;
      border: 1px solid var(--stellar-surface);
      border-radius: var(--stellar-radius-panel);
      background: linear-gradient(var(--stellar-base), var(--stellar-base)), var(--stellar-canvas);
      color: var(--stellar-foreground);
      box-shadow: 0 8px 32px var(--stellar-shadow);
      overflow: auto;
    }

    dialog[open] {
      display: flex;
      flex-direction: column;
    }

    dialog:modal {
      overscroll-behavior: contain;
    }

    dialog::backdrop {
      background: rgb(0 0 0 / 55%);
      overflow: hidden;
      overscroll-behavior: contain;
    }

    header {
      display: grid;
      flex-shrink: 0;
      gap: 8px;
      padding: 8px 12px;
    }

    .heading, .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    h1, h2, p {
      margin: 0;
    }

    h1 {
      font-size: 1.125rem;
      overflow-wrap: anywhere;
    }

    h2 {
      font-size: 0.875rem;
      margin-block: 12px 4px;
    }

    button, input {
      color: inherit;
      background: var(--stellar-surface);
      border: 0;
      font: inherit;
      min-block-size: var(--stellar-min-touch-target);
    }

    button {
      display: grid;
      place-items: center;
      min-inline-size: var(--stellar-min-touch-target);
      padding: 0;
      border-radius: var(--stellar-radius-base);
      cursor: pointer;
    }

    button:focus-visible, input:focus-visible, .results:focus-visible {
      outline: var(--stellar-focus-ring-width) solid var(--stellar-primary);
      outline-offset: calc(-1 * var(--stellar-focus-ring-width));
    }

    .search {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      border-radius: var(--stellar-radius-full);
      background: var(--stellar-inset);
      padding-inline-start: 12px;
    }

    input {
      background: transparent;
      min-inline-size: 0;
      border-radius: var(--stellar-radius-full);
      padding-inline: 8px 12px;
    }

    svg {
      width: 18px;
      height: 18px;
      display: block;
    }

    .results {
      overflow: auto;
      /* In short embeds the dialog can scroll to reveal the results. */
      min-block-size: min(4rem, var(--dialog-height));
      padding: 0 12px 12px;
    }

    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }

    .row {
      padding-block: 8px;
      overflow-wrap: anywhere;
    }

    .row + .row {
      border-block-start: 1px solid var(--stellar-surface);
    }

    .bindings {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 4px 8px;
      max-inline-size: 55%;
    }

    .binding {
      display: inline-flex;
      align-items: center;
      gap: 3px;
    }

    kbd > span {
      text-align: center;
      min-inline-size: 1.5em;
      font: inherit;
      font-size: 0.8rem;
      white-space: nowrap;
      padding-inline: 4px;
      border: 1px solid color-mix(in oklab, currentColor 45%, transparent);
      border-block-end-width: 2px;
      border-radius: var(--stellar-radius-base);
      background: var(--stellar-surface);
    }
  `];

  get open(): boolean {
    return this.dialog?.open ?? false;
  }

  show(anchor: HTMLElement, focusSearch: boolean): void {
    if (this.open || !this.dialog?.isConnected) return;

    this.stopPositioning?.();
    const view = anchor.ownerDocument.defaultView!;
    const visualViewport = view.visualViewport;
    const position = () => {
      const bounds = anchor.getBoundingClientRect();
      const viewport = anchor.ownerDocument.documentElement;
      const viewportX = visualViewport?.offsetLeft ?? 0;
      const viewportY = visualViewport?.offsetTop ?? 0;
      const left = Math.max(viewportX, bounds.left);
      const top = Math.max(viewportY, bounds.top);
      const right = viewportX + (visualViewport?.width ?? viewport.clientWidth);
      const bottom = viewportY + (visualViewport?.height ?? viewport.clientHeight);
      const width = Math.max(0, Math.min(bounds.right, right) - left);
      const height = Math.max(0, Math.min(bounds.bottom, bottom) - top);
      const style = this.dialog.style;
      style.setProperty("--dialog-x", `${left + width / 2}px`);
      style.setProperty("--dialog-y", `${top + height / 2}px`);
      style.setProperty("--dialog-width", `${Math.max(0, width - 12)}px`);
      style.setProperty("--dialog-height", `${Math.max(0, height - 12)}px`);
    };
    position();
    this.dialog.scrollTop = 0;
    this.results.scrollTop = 0;
    this.searchInput.autofocus = focusSearch;
    this.closeButton.autofocus = !focusSearch;
    this.dialog.showModal();

    const observer = new ResizeObserver(position);
    observer.observe(anchor);
    const events = new AbortController();
    const options = { signal: events.signal };
    view.addEventListener("resize", position, options);
    view.addEventListener("scroll", position, { ...options, capture: true });
    visualViewport?.addEventListener("resize", position, options);
    visualViewport?.addEventListener("scroll", position, options);
    this.stopPositioning = () => {
      observer.disconnect();
      events.abort();
    };
  }

  override disconnectedCallback(): void {
    this.dialog?.close();
    this.stopPositioning?.();
    this.stopPositioning = undefined;
    super.disconnectedCallback();
  }

  private onClose(): void {
    if (this.open) return;
    this.stopPositioning?.();
    this.stopPositioning = undefined;
    this.dispatchEvent(new Event("shortcuts-close"));
  }

  private onSearch(event: Event): void {
    this.results.scrollTop = 0;
    this.dispatchEvent(new CustomEvent("shortcuts-search", {
      detail: (event.currentTarget as HTMLInputElement).value,
    }));
  }

  override render() {
    return html`
      <dialog aria-labelledby="title" closedby="closerequest" @close=${this.onClose}>
        <header>
          <div class="heading">
            <h1 id="title">${this.heading}</h1>
            <form method="dialog">
              <button autofocus aria-label=${this.closeLabel}>
                <span aria-hidden="true">${unsafeHTML(X)}</span>
              </button>
            </form>
          </div>
          <label class="search">
            <span aria-hidden="true">${unsafeHTML(Search)}</span>
            <!-- A search input can consume Escape before the modal receives it. -->
            <input
              type="text"
              role="searchbox"
              inputmode="search"
              aria-label=${this.searchLabel}
              placeholder=${this.searchLabel}
              .value=${live(this.search)}
              @input=${this.onSearch}
            >
          </label>
        </header>
        <div class="results" tabindex="0">
          <p role="status">${this.groups.length ? "" : this.emptyLabel}</p>
          ${this.groups.map(group => html`
            <h2>${group.label}</h2>
            <ul role="list">
              ${group.rows.map(row => html`
                <li class="row">
                  <span>${row.label}</span>
                  <span class="bindings">
                    ${row.keycaps.map(keys => html`
                      <kbd class="binding">${keys.map(key => html`<span>${key}</span>`)}</kbd>
                    `)}
                  </span>
                </li>
              `)}
            </ul>
          `)}
        </div>
      </dialog>
    `;
  }
}
