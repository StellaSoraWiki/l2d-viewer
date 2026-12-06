import { localized, msg } from "@lit/localize";
import { css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { X } from "lucide-static";
import { getPublicFeatureFlags, setPublicFeatureFlag } from "../../feature-flags.js";
import type { ViewerEdition } from "../../layout/viewer-edition.js";
import { modernNormalizeStyles } from "../../styles/modern-normalize-styles.js";
import { StellarDialog } from "../dialog/dialog.js";

@localized()
@customElement("stellar-feature-flags-dialog")
export class StellarFeatureFlagsDialog extends StellarDialog {
  @property({ attribute: false }) edition?: ViewerEdition;
  @state() private invalidFlag?: string;

  static override styles = [modernNormalizeStyles, StellarDialog.styles, css`
    dialog[open] {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    header, label, .editions {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    header, .flag {
      justify-content: space-between;
    }

    h1, p, fieldset {
      margin: 0;
    }

    h1 {
      font-size: 1.375rem;
      font-weight: 400;
    }

    button {
      display: grid;
      place-items: center;
      min-inline-size: 36px;
      min-block-size: 36px;
      border: 0;
      border-radius: var(--stellar-radius-base);
      background: transparent;
      color: inherit;
      cursor: pointer;
    }

    button:hover {
      background: var(--stellar-surface);
    }

    section {
      overflow: auto;
      min-block-size: 0;
    }

    .flag {
      flex-wrap: wrap;
      margin-block: 4px;
    }

    .flag-error {
      font-size: 0.875rem;
      margin-block-end: 8px;
    }

    .flag input {
      max-inline-size: 100%;
    }

    footer {
      border-block-start: 1px solid color-mix(in oklab, currentColor 25%, transparent);
      padding-block-start: 12px;
    }

    fieldset {
      border: 0;
      padding: 0;
      min-inline-size: 0;
    }

    legend {
      font-weight: 600;
      margin-block-end: 8px;
    }

    .editions {
      flex-wrap: wrap;
      column-gap: 16px;
    }

    #edition-hint {
      margin-block-start: 8px;
      font-size: 0.875rem;
    }
  `];

  get open(): boolean {
    return this.dialog?.open ?? false;
  }

  showModal(invoker: HTMLElement): void {
    if (this.open) return;
    invoker.focus({ preventScroll: true });
    this.requestUpdate();
    this.dialog.showModal();
  }

  private renderFlag({ flag, label, value }: ReturnType<typeof getPublicFeatureFlags>[number]) {
    if (typeof value === "boolean") {
      return html`<label class="flag">${label}<input type="checkbox" .checked=${live(value)}
        @change=${(event: Event) => setPublicFeatureFlag(flag, (event.currentTarget as HTMLInputElement).checked)}>
      </label>`;
    }
    const invalid = this.invalidFlag === flag;
    return html`<label class="flag">${label}
      <input type=${typeof value === "number" ? "number" : "text"} step="any"
        .value=${live(String(value))}
        aria-invalid=${invalid ? "true" : "false"}
        aria-describedby=${invalid ? "flag-error" : nothing}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key === "Enter" && !event.isComposing) (event.currentTarget as HTMLInputElement).blur();
        }}
        @change=${(event: Event) => {
          const input = event.currentTarget as HTMLInputElement;
          const next = typeof value === "number" ? input.valueAsNumber : input.value;
          if (typeof next === "number" && !Number.isFinite(next)) {
            this.invalidFlag = flag;
            input.value = String(value);
            return;
          }
          if (this.invalidFlag === flag) this.invalidFlag = undefined;
          setPublicFeatureFlag(flag, next);
          this.requestUpdate();
        }}>
    </label>
    ${invalid ? html`<p id="flag-error" class="flag-error" role="status">${msg("Enter a valid number.")}</p>` : null}`;
  }

  private renderEdition(edition: ViewerEdition, label: string) {
    return html`<label><input type="radio" name="edition" .checked=${live(this.edition === edition)}
      @change=${() => this.dispatchEvent(new CustomEvent("edition-change", { detail: edition }))}>
      ${label}
    </label>`;
  }

  override render() {
    const flags = getPublicFeatureFlags();
    return this.renderDialog(html`
      <header>
        <h1 id="title">${msg("Feature flags")}</h1>
        <button type="button" aria-label=${msg("Close")} autofocus @click=${() => this.dialog.close()}>
          <span aria-hidden="true">${unsafeHTML(X)}</span>
        </button>
      </header>
      <section>
        ${flags.length ? flags.map(flag => this.renderFlag(flag)) : html`<p>${msg("No public feature flags are available.")}</p>`}
      </section>
      ${this.edition ? html`
        <footer>
          <fieldset aria-describedby="edition-hint">
            <legend>${msg("Viewer edition")}</legend>
            <div class="editions">
              ${this.renderEdition("november", msg("November 2026"))}
              ${this.renderEdition("december", msg("December 2026"))}
            </div>
          </fieldset>
          <p id="edition-hint">${msg("Switching keeps your active model and viewer settings.")}</p>
        </footer>
      ` : null}
    `, "title", () => {
      this.invalidFlag = undefined;
      this.dispatchEvent(new Event("feature-flags-close"));
    });
  }
}
