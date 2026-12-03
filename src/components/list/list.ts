import { LitElement, css, html } from "lit";
import { customElement } from "lit/decorators.js";

@customElement("stellar-list")
export class StellarList extends LitElement {
  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: 0;
      padding: 4px;
      border-radius: var(--stellar-radius-base);
      background: var(--stellar-surface);
    }
  `;

  override render() {
    return html`<slot></slot>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "stellar-list": StellarList;
  }
}
