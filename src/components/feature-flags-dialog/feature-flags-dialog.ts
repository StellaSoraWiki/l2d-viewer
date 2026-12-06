import { localized, msg } from "@lit/localize";
import { css, html, nothing } from "lit";
import { customElement, query, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { repeat } from "lit/directives/repeat.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { Search, X } from "lucide-static";
import { getPublicFeatureFlags, setPublicFeatureFlag, type FeatureFlag, type FlagValue } from "../../feature-flags.js";
import { modernNormalizeStyles } from "../../styles/modern-normalize-styles.js";
import { StellarDialog } from "../dialog/dialog.js";
import { searchableListStyles } from "../dialog/searchable-list-styles.js";
import type { ButtonGroupChangeDetail } from "../button-group/button-group.js";
import type { StellarField } from "../field/field.js";
import "../button/button.js";
import "../button-group/button-group.js";
import "../field/field.js";
import "../icon-button/icon-button.js";
import "../list/list.js";
import "../list-item/list-item.js";

@localized()
@customElement("stellar-feature-flags-dialog")
export class StellarFeatureFlagsDialog extends StellarDialog {
  @query(".results") private results!: HTMLElement;
  @state() private search = "";
  @state() private invalidFlag?: FeatureFlag;

  static override styles = [modernNormalizeStyles, StellarDialog.styles, searchableListStyles, css`
    .flag-field {
      inline-size: 10rem;
      max-inline-size: 100%;
    }
  `];

  get open(): boolean {
    return this.dialog?.open ?? false;
  }

  showModal(invoker: HTMLElement): void {
    if (this.open) return;
    invoker.focus({ preventScroll: true });
    this.dialog.scrollTop = 0;
    this.results.scrollTop = 0;
    this.requestUpdate();
    this.dialog.showModal();
  }

  private changeFlag(flag: FeatureFlag, value: FlagValue): void {
    setPublicFeatureFlag(flag, value);
    if (this.invalidFlag === flag) this.invalidFlag = undefined;
    this.requestUpdate();
    this.dispatchEvent(new Event("feature-flag-change"));
  }

  private renderControl({ flag, label, value }: ReturnType<typeof getPublicFeatureFlags>[number]) {
    if (typeof value === "boolean") {
      return html`
        <stellar-button-group slot="end" aria-label=${label} .selectedValue=${String(value)}
          @change=${(event: CustomEvent<ButtonGroupChangeDetail>) => this.changeFlag(flag, event.detail.value === "true")}>
          <stellar-button value="true">${msg("True")}</stellar-button>
          <stellar-button value="false">${msg("False")}</stellar-button>
        </stellar-button-group>
      `;
    }
    const invalid = this.invalidFlag === flag;
    return html`
      <input slot="end" class="flag-field" type=${typeof value === "number" ? "number" : "text"} step="any"
        aria-label=${label} .value=${live(String(value))}
        aria-invalid=${invalid ? "true" : nothing}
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
          this.changeFlag(flag, next);
        }}>
    `;
  }

  override render() {
    const query = this.search.trim().toLocaleLowerCase();
    const flags = getPublicFeatureFlags().filter(({ label }) => label.toLocaleLowerCase().includes(query));
    const searchLabel = msg("Search feature flags");
    return this.renderDialog(html`
      <header>
        <div class="heading">
          <h1 id="title">${msg("Feature flags")}</h1>
          <stellar-icon-button aria-label=${msg("Close")} @click=${() => this.dialog.close()}>
            <span aria-hidden="true">${unsafeHTML(X)}</span>
          </stellar-icon-button>
        </div>
        <p>Experimental</p>
        <stellar-field inputmode="search" aria-label=${searchLabel} placeholder=${searchLabel}
          .value=${live(this.search)}
          @input=${(event: Event) => {
            this.search = (event.currentTarget as StellarField).value;
            this.results.scrollTop = 0;
          }}>
          <span slot="start" aria-hidden="true">${unsafeHTML(Search)}</span>
        </stellar-field>
      </header>
      <div class="results" tabindex="0">
        <p role="status">${flags.length ? "" : msg("No matching feature flags.")}</p>
        <stellar-list role="list">
          ${repeat(flags, row => row.flag, row => html`
            <stellar-list-item role="listitem" data-feature-flag=${row.flag}>
              <span slot="label">${row.label}</span>
              ${this.renderControl(row)}
            </stellar-list-item>
            ${this.invalidFlag === row.flag ? html`<p id="flag-error" role="alert">${msg("Enter a valid number.")}</p>` : nothing}
          `)}
        </stellar-list>
      </div>
    `, "title", () => {
      this.search = "";
      this.invalidFlag = undefined;
      this.dispatchEvent(new Event("feature-flags-close"));
    });
  }
}
