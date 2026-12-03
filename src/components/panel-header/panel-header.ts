import { LitElement, css, html } from "lit";
import { customElement } from "lit/decorators.js";

@customElement("stellar-panel-header")
export class StellarPanelHeader extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }

    header,
    .actions {
      display: flex;
      align-items: center;
      gap: var(--space, 4px);
    }

    header {
      justify-content: space-between;
    }

    .actions {
      flex-wrap: wrap;
      justify-content: flex-end;
    }

    ::slotted(*) {
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
  `;

  override render() {
    return html`
      <header part="header">
        <slot></slot>
        <div class="actions" part="actions"><slot name="actions"></slot></div>
      </header>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "stellar-panel-header": StellarPanelHeader;
  }
}
