import { LitElement, css, html } from "lit";
import { customElement, property, query } from "lit/decorators.js";
import "../button/button.js";

@customElement("stellar-confirmation-dialog")
export class StellarConfirmationDialog extends LitElement {
  @property() heading = "";
  @property() confirmLabel = "";
  @property() cancelLabel = "";

  @query("dialog") private dialog!: HTMLDialogElement;

  static override styles = css`
    dialog {
      box-sizing: border-box;
      inline-size: 24rem;
      max-inline-size: calc(100% - 24px);
      max-block-size: calc(100% - 24px);
      padding: 24px;
      border: 0;
      border-radius: var(--stellar-radius-base);
      background: var(--stellar-base);
      color: var(--stellar-foreground);
      box-shadow: var(--stellar-elevation-2-shadow);
      backdrop-filter: blur(var(--stellar-elevation-2-blur));
    }

    dialog:modal {
      overscroll-behavior: contain;
    }

    dialog::backdrop {
      background: color-mix(in oklab, var(--stellar-base) 50%, transparent);
      overflow: hidden;
      overscroll-behavior: contain;
    }

    h1 {
      margin: 0 0 24px;
      font-size: 1.375rem;
      font-weight: 400;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 16px;
    }
  `;

  showModal(invoker: HTMLElement): void {
    if (this.dialog.open) return;
    // Pointer activation does not always focus buttons before the click.
    invoker.focus({ preventScroll: true });
    this.dialog.showModal();
  }

  override render() {
    return html`
      <dialog aria-labelledby="confirmation-heading" @close=${this.onClose}>
        <h1 id="confirmation-heading">${this.heading}</h1>
        <div class="actions">
          <stellar-button variant="primary" @click=${this.confirm}>${this.confirmLabel}</stellar-button>
          <stellar-button variant="surface" autofocus @click=${this.cancel}>${this.cancelLabel}</stellar-button>
        </div>
      </dialog>
    `;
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
