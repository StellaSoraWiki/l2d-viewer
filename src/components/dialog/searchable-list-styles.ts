import { css } from "lit";

export const searchableListStyles = css`
    dialog[open] {
      display: flex;
      flex-direction: column;
    }

    dialog:modal {
      overscroll-behavior: contain;
    }

    dialog::backdrop {
      overflow: hidden;
      overscroll-behavior: contain;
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

    h1, p {
      margin: 0;
    }

    h1 {
      font-size: 1.375rem;
      font-weight: 400;
      overflow-wrap: anywhere;
    }

    stellar-field {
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

`;
