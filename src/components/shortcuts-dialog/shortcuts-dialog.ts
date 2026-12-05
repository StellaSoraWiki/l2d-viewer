import { css, html } from "lit";
import { customElement, property, query } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { Search, X } from "lucide-static";
import "../icon-button/icon-button.js";
import "../field/field.js";
import "../list/list.js";
import "../list-item/list-item.js";
import { StellarDialog } from "../dialog/dialog.js";
import { modernNormalizeStyles } from "../../styles/modern-normalize-styles.js";
import type { StellarField } from "../field/field.js";

export interface ShortcutDialogGroup {
  label: string;
  rows: readonly { label: string; keycaps: readonly string[][] }[];
}

@customElement("stellar-shortcuts-dialog")
export class StellarShortcutsDialog extends StellarDialog {
  @property({ attribute: false }) groups: readonly ShortcutDialogGroup[] = [];
  @property() heading = "";
  @property() closeLabel = "";
  @property() searchLabel = "";
  @property() emptyLabel = "";
  @property() search = "";

  @query(".results") private results!: HTMLElement;
  @query("stellar-field") private searchField!: StellarField;

  static override styles = [modernNormalizeStyles, StellarDialog.styles, css`
    dialog[open] {
      display: flex;
      flex-direction: column;
    }

    header {
      display: grid;
      flex-shrink: 0;
      gap: 8px;
      padding: 0 0 12px;
    }

    .heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    h1, h2, p {
      margin: 0;
    }

    h1 {
      font-size: 1.375rem;
      font-weight: 400;
      overflow-wrap: anywhere;
    }

    h2 {
      font-size: 0.875rem;
      margin-block: 12px 4px;
    }

    stellar-field {
      display: block;
    }

    svg {
      width: 18px;
      height: 18px;
      display: block;
    }

    .results {
      overflow: auto;
      min-block-size: 0;
    }

    stellar-list-item::part(row) {
      flex-wrap: wrap;
      gap: 4px 8px;
      padding-block: 4px;
    }

    stellar-list-item::part(start) {
      flex: 1 1 12rem;
    }

    stellar-list-item::part(end) {
      flex: 0 1 auto;
      min-inline-size: 0;
      margin-inline-start: auto;
    }

    stellar-list-item > [slot="label"],
    stellar-list-item::part(label) {
      white-space: normal;
      overflow-wrap: anywhere;
    }

    .bindings {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 4px 8px;
      max-inline-size: 100%;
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

  showModal(invoker: HTMLElement, focusSearch = false): void {
    if (this.open) return;
    invoker.focus({ preventScroll: true });
    this.dialog.scrollTop = 0;
    this.results.scrollTop = 0;
    this.dialog.showModal();
    if (focusSearch) this.searchField.focus();
  }

  private onClose(): void {
    if (this.open) return;
    this.dispatchEvent(new Event("shortcuts-close"));
  }

  private onSearch(event: Event): void {
    this.results.scrollTop = 0;
    this.dispatchEvent(new CustomEvent("shortcuts-search", {
      detail: (event.currentTarget as StellarField).value,
    }));
  }

  override render() {
    return this.renderDialog(html`
        <header>
          <div class="heading">
            <h1 id="title">${this.heading}</h1>
            <stellar-icon-button aria-label=${this.closeLabel} @click=${() => this.dialog.close()}>
              <span aria-hidden="true">${unsafeHTML(X)}</span>
            </stellar-icon-button>
          </div>
          <stellar-field
            inputmode="search"
            aria-label=${this.searchLabel}
            placeholder=${this.searchLabel}
            .value=${live(this.search)}
            @input=${this.onSearch}
          >
            <span slot="start" aria-hidden="true">${unsafeHTML(Search)}</span>
          </stellar-field>
        </header>
        <div class="results" tabindex="0">
          <p role="status">${this.groups.length ? "" : this.emptyLabel}</p>
          ${this.groups.map(group => html`
            <h2>${group.label}</h2>
            <stellar-list role="list">
              ${group.rows.map(row => html`
                <stellar-list-item role="listitem">
                  <span slot="label">${row.label}</span>
                  <span slot="end" class="bindings">
                    ${row.keycaps.map(keys => html`
                      <kbd class="binding">${keys.map(key => html`<span>${key}</span>`)}</kbd>
                    `)}
                  </span>
                </stellar-list-item>
              `)}
            </stellar-list>
          `)}
        </div>
    `, "title", this.onClose);
  }
}
