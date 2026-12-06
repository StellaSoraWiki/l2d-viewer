import { css } from "lit";

export const decemberShellStyles = css`
  :host {
    --december-safe-top: env(safe-area-inset-top, 0px);
    --december-safe-right: env(safe-area-inset-right, 0px);
    --december-safe-bottom: env(safe-area-inset-bottom, 0px);
    --december-safe-left: env(safe-area-inset-left, 0px);
  }

  .december-shell {
    --stellar-min-dense-touch-target: 28px;
    --controls-visible-height: 49cqh;
    inset: 0 0 auto;
    width: auto;
    min-width: 0;
    max-width: none;
    height: auto;
    max-height: none;
    display: grid;
    grid-template-columns: min(26rem, 100%) minmax(0, 1fr);
    gap: 0;
    padding: var(--december-safe-top) var(--december-safe-right) var(--december-safe-bottom) var(--december-safe-left);
    border: 0;
    border-radius: 0;
    background: transparent;
    backdrop-filter: none;
    pointer-events: none;
    overflow: visible;
    resize: none;
  }

  @media (pointer: coarse) {
    .december-shell {
      --stellar-min-dense-touch-target: 32px;
    }
  }

  .december-shell > * {
    min-inline-size: 0;
    pointer-events: auto;
  }

  .december-shell > stellar-playback-bar {
    grid-column: 1 / -1;
    --playback-inline-padding: 8px;
    --playback-control-gap: 10px;
  }

  .december-panel {
    grid-column: 1;
    display: grid;
    grid-template-columns: var(--stellar-min-touch-target) minmax(0, 1fr);
    min-block-size: 0;
    block-size: var(--controls-visible-height);
    background: color-mix(in oklab, var(--stellar-base) 92%, transparent);
    backdrop-filter: blur(4px);
    border-radius: 0 12px 12px 0;
  }

  .december-shell[data-collapsed] .december-panel {
    justify-self: start;
    block-size: auto;
    grid-template-columns: var(--stellar-min-touch-target);
  }

  .december-shell[data-collapsed] .december-content {
    display: none;
  }

  .december-shell[data-collapsed] :is(.december-panel, stellar-playback-bar, .december-actions) {
    opacity: 0.37;
    transition: opacity 1s;
  }

  @media (prefers-reduced-motion: reduce) {
    .december-shell[data-collapsed] :is(.december-panel, stellar-playback-bar, .december-actions) {
      transition: none;
    }
  }

  .december-content {
    min-block-size: 0;
    overflow: auto;
    overscroll-behavior: contain;
    padding: 8px;
  }

  .december-content:has(> #viewer-panel-layers:not([hidden])) {
    overflow: clip;
  }

  #viewer-panel-layers {
    block-size: 100%;
  }

  #viewer-panel-layers > stellar-layers-panel {
    --layers-max-height: 100%;
  }

  .december-shell .section-label,
  .december-shell stellar-layers-panel::part(heading) {
    font-size: 24px;
    font-weight: 600;
  }

  .december-shell .section-label .keyboard-only {
    font-size: 1rem;
    font-weight: 500;
  }

  .december-content [role="tabpanel"] > .panel {
    background: transparent;
  }

  .december-panel stellar-tab {
    flex: 1;
    min-inline-size: 0;
  }

  .december-actions {
    grid-column: 1;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 0 13px;
    margin-block-start: 8px;
    pointer-events: none;
  }

  .december-actions > div {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .december-actions > div:last-child {
    margin-inline-start: auto;
  }

  .december-actions :is(stellar-button, stellar-icon-button) {
    pointer-events: auto;
  }

  .december-actions stellar-button::part(button) {
    min-block-size: var(--stellar-min-touch-target);
  }

  .december-shell ~ #status {
    right: var(--december-safe-right);
    top: calc(var(--december-safe-top) + var(--stellar-min-touch-target) + 16px);
  }

  .december-shell[data-small] ~ #status {
    top: calc(max(8px, var(--december-safe-top)) + var(--stellar-min-touch-target) + 8px);
  }

  .december-mobile-fullscreen {
    position: absolute;
    top: max(8px, var(--december-safe-top));
    right: max(8px, var(--december-safe-right));
  }

  .december-shell ~ .fullscreen-action {
    inset-inline-end: max(8px, var(--december-safe-right));
    inset-block-end: max(8px, var(--december-safe-bottom));
  }

  .december-shell ~ .fullscreen-action:dir(rtl) {
    inset-inline-end: max(8px, var(--december-safe-left));
  }

  .december-shell[data-small] {
    --controls-visible-height: var(--small-screen-sheet-height);
    inset: auto 0 0;
    grid-template-columns: minmax(0, 1fr);
    padding-block-start: 0;
  }

  .december-shell[data-small] .december-panel {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    border-radius: 12px 12px 0 0;
  }

  .december-shell[data-small][data-collapsed] .december-panel {
    justify-self: stretch;
    block-size: auto;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto;
  }

  .december-shell[data-small] .december-content:has(> #viewer-panel-layers:not([hidden])) {
    padding-block-start: 0;
  }

  .december-shell[data-small] .december-actions {
    margin-block-start: 0;
  }
`;
