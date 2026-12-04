import { LitElement, css, html, type TemplateResult, type CSSResultGroup } from "lit";
import { query } from "lit/decorators.js";

/** Shared native modal surface. Content remains in the same shadow root as the dialog. */
export class StellarDialog extends LitElement {
  @query("dialog") protected dialog!: HTMLDialogElement;

  static override styles: CSSResultGroup = css`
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

  `;

  protected renderDialog(content: TemplateResult, labelId: string, onClose: () => void): TemplateResult {
    return html`<dialog aria-labelledby=${labelId} @close=${onClose}>${content}</dialog>`;
  }
}
