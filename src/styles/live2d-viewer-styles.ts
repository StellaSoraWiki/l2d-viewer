import { css, unsafeCSS } from 'lit';
import stellarStyles from './stellar.module.css?raw';

export const SMALL_SCREEN_WIDTH = 768;

export const live2DViewerStyles = css`
  ${unsafeCSS(stellarStyles)}

  :host {
    position: relative;
    display: block;
    width: 100%;
    height: 100%;
    user-select: none;
    contain: content;
    container-type: size;

    --bg-color: var(--stellar-base);
    --fg-color: var(--stellar-foreground);
    --surface-color: var(--stellar-surface);
    --primary-color: var(--stellar-primary);
    --primary-fg-color: var(--stellar-on-primary);
    --secondary-color: var(--stellar-secondary);
    --secondary-fg-color: var(--stellar-on-secondary);
    --small-screen-sheet-height: clamp(40cqh, 150px, 600px);
    --space: 4px;
    --hover-mix: var(--stellar-hover-mix);
    --active-mix: var(--stellar-active-mix);

    accent-color: var(--primary-color);
    color-scheme: dark;
    background: var(--stellar-canvas);
    color: var(--fg-color);
  }

  canvas {
    position: absolute;
    inset: 0 auto auto 0;
    transform-origin: top left;
    translate: 0 0;
    scale: 1;
    display: block;
    width: 100%;
    height: 100%;
    touch-action: none;
  }

  a {
    color: var(--primary-color);
    text-decoration: underline;
    text-underline-offset: 0.15em;
    @media (hover: hover) {
    &:hover {
      color: color-mix(in oklab, var(--primary-color), var(--fg-color) var(--hover-mix));
    }
    }
    &:active {
      color: color-mix(in oklab, var(--primary-color), var(--fg-color) var(--active-mix));
    }
  }

  kbd {
    min-width: 1.5em;
    padding: 0 0.25em;
    text-align: center;
    font-family: inherit;
    font-weight: 400;
    font-size: 0.8rem;
    line-height: 1.4;
    border: 1px solid color-mix(in oklab, currentColor 50%, transparent);
    border-bottom-width: 2px;
    border-radius: 4px;
    background: color-mix(in oklab, transparent, currentColor 10%);
    vertical-align: middle;
  }
  kbd, .keyboard-only {
    display: none;
  }
  @media (hover: hover) and (pointer: fine) {
    :host(:focus-within) {
    kbd, .keyboard-only {
        display: inline-block;
    }
    }
  }

  select, input[type="number"] {
    --interactable-bg-color: transparent;
    background-color: var(--interactable-bg-color);
    border: 1px solid color-mix(in oklab, var(--fg-color) 50%, transparent);
    border-radius: 4px;
    min-width: 0;
    min-height: var(--stellar-min-touch-target);
    padding: 0 0.5rem;
    line-height: 1;
    text-align: start;
    &:where(:not(:disabled)) {
    @media (hover: hover) {
        &:hover {
        background: color-mix(in oklab, var(--interactable-bg-color), currentColor var(--hover-mix));
        }
    }
    &:active {
        background: color-mix(in oklab, var(--interactable-bg-color), currentColor var(--active-mix));
    }
    }
  }

  select option {
    background: var(--bg-color);
    color: inherit;
  }

  .checkbox-custom {
    width: 1rem;
    height: 1rem;
    margin: 0;
    cursor: pointer;
  }

  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space);
  }

  .cluster {
    display: flex;
    gap: var(--space);
    align-items: end;
  }

  .cluster--spread {
    align-items: center;
    justify-content: space-between;
  }

  .grid-underflow {
    display: grid;
    /* cap out at 2 columns but underflow to 1column */
    grid-template-columns: repeat(
    auto-fit,
    minmax(max(calc((100% - (var(--cols, 2) - 1) * var(--space)) / var(--cols, 2)), 9rem), 1fr)
    );
    gap: var(--space);
  }

  .grid-standard {
    display: grid;
    grid-template-columns: repeat(var(--cols, 2), 1fr);
    gap: var(--space);
  }

  .grid-2 {
    --cols: 2;
  }

  .grid-auto {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
    gap: var(--space);
  }

  .grid-span {
    grid-column: 1 / -1;
  }

  .section-label {
    font-weight: 500;
    &.section-label--spread {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1rem;
    & .spacer {
        flex-grow: 1;
    }
    }
  }

  .credits {
    min-height: calc(var(--controls-visible-height) * 0.5);
    word-wrap: anywhere;
    scroll-snap-align: end;
  }

  #viewport {
    height: 100%;
    position: relative;
    overflow: clip;
    cursor: grab;
    touch-action: none;
    &:active {
    cursor: grabbing;
    }
    &:focus-visible {
    outline: 1px dotted var(--primary-color);
    outline-offset: calc(var(--space) * -2);
    }
  }

  #viewport[data-finding-layer] {
    cursor: crosshair;
    -webkit-touch-callout: none;
  }

  .framing-overlay {
    position: absolute;
    inset: 0 0 auto;
    overflow: clip;
    pointer-events: none;
    z-index: 1;
  }

  .framing-overlay > div {
    position: absolute;
    box-shadow: 0 0 0 200vmax rgb(0 0 0 / 0.55);
    outline: 1px solid #10cfcc;
    outline-offset: -1px;
  }

  .model-load-overlay {
    --model-load-delay: 100ms;
    --model-load-layer-duration: 400ms;
    --model-load-spinner-delay: calc(var(--model-load-delay) + var(--model-load-layer-duration));
    position: absolute;
    inset: 0;
    z-index: 1;
    overflow: hidden;
    pointer-events: none;
    background: color-mix(in oklab, var(--bg-color) 20%, transparent);
    animation: model-load-fade var(--model-load-layer-duration) linear var(--model-load-delay) both;
  }

  .model-load-center {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    animation: model-load-fade 100ms linear var(--model-load-spinner-delay) both;
  }

  @media (prefers-reduced-motion: reduce) {
    .model-load-overlay,
    .model-load-center {
      animation-duration: 0s;
    }
  }

  @keyframes model-load-fade {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  .model-load-ring {
    appearance: none;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    border: 4px solid color-mix(in oklab, var(--fg-color) 35%, var(--bg-color));
    border-top-color: var(--fg-color);
    border-right-color: var(--fg-color);
    background: transparent;
  }

  .model-load-ring::-webkit-progress-bar {
    display: none;
  }

  .model-load-ring::-webkit-progress-value {
    display: none;
  }

  .model-load-ring::-moz-progress-bar {
    display: none;
  }

  @media (forced-colors: active) {
    .model-load-ring {
      forced-color-adjust: none;
      border-color: GrayText;
      border-top-color: Highlight;
      border-right-color: Highlight;
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    .model-load-ring {
      animation: model-load-spin 0.75s linear var(--model-load-spinner-delay) 5;
    }
  }

  @keyframes model-load-spin {
    to { transform: rotate(1turn); }
  }

  aside [inert] {
    opacity: 0.55;
  }

  aside,
  #status {
    position: absolute;
    z-index: 10;
    background: var(--stellar-base);
  }

  aside {
    --controls-max-height: calc(100cqh - var(--space) * 8);
    --controls-visible-height: var(--controls-max-height);
    top: 0;
    left: 0;
    width: 24rem;
    min-width: 14rem;
    resize: horizontal;
    max-width: calc(100% - calc(var(--space) * 8));
    max-height: var(--controls-max-height);
    --controls-padding: var(--space);
    padding:
      max(var(--controls-padding), env(safe-area-inset-top, 0px))
      max(var(--controls-padding), env(safe-area-inset-right, 0px))
      max(var(--controls-padding), env(safe-area-inset-bottom, 0px))
      max(var(--controls-padding), env(safe-area-inset-left, 0px));
    overflow-y: auto;
    scroll-snap-type: y proximity;
    display: flex;
    flex-direction: column;
    gap: var(--space);
  }

  stellar-layers-panel {
    --layers-max-height: var(--controls-visible-height);
  }

  #status {
    right: 0;
    top: 0;
    max-inline-size: 100%;
    overflow-wrap: anywhere;
  }

  .panel {
    padding: var(--space);
    border-radius: 4px;
    background: color-mix(in oklab, var(--surface-color) 20%, transparent);
    display: flex;
    flex-direction: column;
    gap: var(--space);
  }
  .tile-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(6rem, 1fr));
    max-height: 24rem;
    overflow-y: auto;
  }

  .tile-btn {
    border: none;
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-height: var(--stellar-min-dense-touch-target);
    display: block;
    position: relative;
    &:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
    }
    &.active {
    --interactable-bg-color: var(--secondary-color);
    color: var(--secondary-fg-color);
    }
  }

  .empty-state {
    grid-column: 1 / -1;
    font-size: 0.8rem;
    opacity: 0.5;
  }

  .input-wrap {
    position: relative;
    display: flex;
    align-items: center;
    flex: 1;
    min-width: 0;
  }

  .fullscreen-action {
    position: absolute;
    inset-inline-end: max(calc(var(--space) * 2), env(safe-area-inset-right, 0px));
    inset-block-end: max(calc(var(--space) * 2), env(safe-area-inset-bottom, 0px));
  }

  .fullscreen-action:dir(rtl) {
    inset-inline-end: max(calc(var(--space) * 2), env(safe-area-inset-left, 0px));
  }

  /* WebKit workaround */
  #zipInput {
    position: absolute;
    top: 0;
    left: -100%;
  }

  .small-screen-actions {
    display: none;
  }

  .drop-overlay {
    position: absolute;
    inset: 0;
    z-index: 20;
    background: color-mix(in oklab, var(--bg-color) 80%, transparent);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: bold;
    pointer-events: none;
  }

  .small-screen-actions-container {
    position: absolute;
    display: none;
    justify-content: space-between;
    flex-wrap: wrap;
    z-index: 11;
    left: max(calc(var(--space) * 2), env(safe-area-inset-left, 0px));
    right: max(calc(var(--space) * 2), env(safe-area-inset-right, 0px));
    gap: calc(var(--space) * 2);
    bottom: calc(var(--small-screen-sheet-height) + calc(var(--space) * 1));
    pointer-events: none;
  }
  .small-screen-actions {
    display: flex;
    gap: var(--space);
  }
  .small-screen-actions stellar-button, .small-screen-actions stellar-icon-button {
    pointer-events: auto;
  }

  @container (width < ${unsafeCSS(SMALL_SCREEN_WIDTH)}px) {
    .model-load-center {
      bottom: var(--small-screen-sheet-height);
    }

    aside {
    --controls-visible-height: min(var(--small-screen-sheet-height), var(--controls-max-height));
    inset: 0;
    top: auto;
    resize: none;
    width: 100% !important;
    min-width: auto;
    max-width: none;
    height: var(--small-screen-sheet-height);
    --controls-padding: calc(var(--space) * 2);
    border-radius: 12px 12px 0 0;
    overscroll-behavior: contain;
    display: flex;
    flex-direction: column;
    gap: calc(var(--space) * 2);
    border: 1px solid color-mix(in oklab, var(--fg-color) 12%, transparent);
    background: color-mix(in oklab, var(--bg-color) 75%, transparent);
    backdrop-filter: blur(4px);
    }
    .small-screen-actions-container {
    display: flex;
    }
    .small-screen-hidden {
    display: none;
    }
  }

  :host(:fullscreen) {
    width: 100vw;
    height: 100vh;
  }

  [hidden] {
    display: none !important;
  }
`
