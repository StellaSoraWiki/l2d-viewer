import { css, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import "../button/button.js";
import { StellarDialog } from "../dialog/dialog.js";

@customElement("stellar-confirmation-dialog")
export class StellarConfirmationDialog extends StellarDialog {
  @property() heading = "";
  @property() confirmLabel = "";
  @property() cancelLabel = "";

  static override styles = [StellarDialog.styles, css`
    h1 {
      margin: 0 0 24px;
      font-size: 1.375rem;
      font-weight: 400;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 8px;
    }
  `];

  showModal(invoker: HTMLElement): void {
    if (this.dialog.open) return;
    // Pointer activation does not always focus buttons before the click.
    invoker.focus({ preventScroll: true });
    this.dialog.showModal();
  }

  override render() {
    return this.renderDialog(html`
        <h1 id="confirmation-heading">${this.heading}</h1>
        <div class="actions">
          <stellar-button variant="primary" @click=${this.confirm}>${this.confirmLabel}</stellar-button>
          <stellar-button variant="surface" autofocus @click=${this.cancel}>${this.cancelLabel}</stellar-button>
        </div>
    `, "confirmation-heading", this.onClose);
  }

  private confirm(): void {
    this.dialog.close("confirm");
  }

  private cancel(): void {
    this.dialog.close();
  }

  private onClose(): void {
    const confirmed = this.dialog.returnValue === "confirm";
    this.dialog.returnValue = "";
    if (confirmed) this.dispatchEvent(new Event("confirm"));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "stellar-confirmation-dialog": StellarConfirmationDialog;
  }
}
