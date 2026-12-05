import { LitElement, css, html, nothing } from "lit";
import { live } from "lit/directives/live.js";
import { customElement, property, query } from "lit/decorators.js";

import { modernNormalizeStyles } from "../../styles/modern-normalize-styles.js";

let fieldId = 0;

const scrubThreshold = 5;
const pixelsPerStep = 4;
const maxScrubSteps = 2 ** 31 - 1;

interface ScrubGesture {
  frame: HTMLElement;
  pointerId: number;
  distance: number;
  startX: number;
  startY: number;
  startValue: string;
  pointerType: string;
  viewportWidth: number;
  stepper: HTMLInputElement;
  axis?: "horizontal" | "vertical";
}

@customElement("stellar-field")
export class StellarField extends LitElement {
  static formAssociated = true;

  static override shadowRootOptions = {
    ...LitElement.shadowRootOptions,
    delegatesFocus: true,
  };

  static override styles = [
    modernNormalizeStyles,
    css`
    :host {
      display: inline-block;
      min-inline-size: 0;
      color: var(--stellar-foreground);
    }

    .field {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 10px;
      min-block-size: var(--stellar-min-touch-target);
      padding-inline: 8px;
      border-radius: var(--stellar-radius-base);
      background: var(--stellar-inset);
    }

    .label {
      display: contents;
    }

    .field[data-scrubbable] {
      touch-action: pan-y;
      touch-action: pan-y pinch-zoom;
      cursor: ew-resize;
    }

    .field[data-scrubbable] input:not(:focus) {
      cursor: inherit;
    }

    input {
      min-inline-size: 0;
      min-block-size: var(--stellar-min-touch-target);
      flex: 1 1 auto;
      border: 0;
      outline: 0;
      background: transparent;
      color: inherit;
      font: inherit;
    }

    input::placeholder {
      color: currentColor;
      opacity: 0.65;
    }

    :host(:focus-within) .field {
      outline: var(--stellar-focus-ring-width) solid var(--stellar-primary);
      outline-offset: var(--stellar-focus-ring-offset);
    }

    :host([disabled]),
    :host([data-fieldset-disabled]) {
      opacity: 0.38;
    }

    :host([disabled]) .field,
    :host([data-fieldset-disabled]) .field {
      cursor: not-allowed;
    }

    @media (pointer: coarse) {
      .field,
      input {
        min-block-size: var(--stellar-min-touch-target);
      }
    }
    `,
  ];

  @property({ type: String }) type: "text" | "number" = "text";
  @property({ type: String }) value = "";
  @property({ type: String }) name = "";
  @property({ type: String }) label = "";
  @property({ type: String }) placeholder = "";
  @property({ type: Boolean, reflect: true }) disabled = false;
  @property({ type: Boolean, attribute: "readonly", reflect: true }) readOnly = false;
  @property({ type: Boolean, reflect: true }) required = false;
  @property({ type: String }) min = "";
  @property({ type: String }) max = "";
  @property({ type: String }) step = "";
  @property({ type: Boolean }) scrubbable = true;
  /** Maps the adjusted drag delta in value units to a change from the starting value. */
  @property({ attribute: false }) scrubDelta?: (delta: number, startValue: number) => number;
  @property({ type: String }) autocomplete = "";
  @property({ type: String }) inputmode = "";
  @property({ type: String }) pattern = "";
  @property({ type: Number, attribute: "maxlength" }) maxLength?: number;
  @property({ type: Number, attribute: "minlength" }) minLength?: number;
  @property({ type: String, attribute: "aria-label" }) ariaLabel = "";
  @property({ type: String, attribute: "aria-labelledby" }) ariaLabelledBy = "";
  @property({ type: String, attribute: "aria-describedby" }) ariaDescribedBy = "";

  @query("input") private inputElement!: HTMLInputElement;

  private readonly inputId = `stellar-field-${++fieldId}`;
  private readonly internals: ElementInternals | null = this.attachFormInternals();
  private initialValue = "";
  private fieldsetDisabled = false;
  private scrubGesture?: ScrubGesture;
  private pointerLockListeners?: AbortController;
  private suppressPointerClick = false;

  override connectedCallback(): void {
    super.connectedCallback();
    this.initialValue = this.value;
  }

  override disconnectedCallback(): void {
    this.finishScrub();
    super.disconnectedCallback();
    this.suppressPointerClick = false;
  }

  override updated(): void {
    if (!this.canScrub) this.finishScrub();
    this.syncAriaReferences();
    this.syncFormValue();
  }

  override firstUpdated(): void {
    this.syncFormValue();
  }

  formResetCallback(): void {
    this.value = this.initialValue;
  }

  formDisabledCallback(disabled: boolean): void {
    this.fieldsetDisabled = disabled;
    this.toggleAttribute("data-fieldset-disabled", disabled);
    this.requestUpdate();
  }

  formStateRestoreCallback(state: File | string | FormData | null): void {
    if (typeof state === "string") {
      this.value = state;
      this.syncFormValue();
    } else if (typeof FormData !== "undefined" && state instanceof FormData && this.name) {
      const restoredValue = state.get(this.name);
      if (typeof restoredValue === "string") {
        this.value = restoredValue;
        this.syncFormValue();
      }
    }
  }

  override focus(options?: FocusOptions): void {
    this.inputElement?.focus(options);
  }

  override blur(): void {
    this.inputElement?.blur();
  }

  private handleInput(event: Event): void {
    this.value = (event.target as HTMLInputElement).value;
    this.syncFormValue();
  }

  private handleChange(event: Event): void {
    this.value = (event.target as HTMLInputElement).value;
    this.syncFormValue();
    if (!event.composed) {
      this.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    }
  }

  private get canScrub(): boolean {
    return this.scrubbable && this.type === "number" && !this.isDisabled && !this.readOnly;
  }

  private startScrub(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0 || this.scrubGesture) return;
    this.suppressPointerClick = false;
    if (!this.canScrub) return;

    const input = this.inputElement;
    // A focused input keeps its native caret and selection behavior.
    if (input.matches(":focus") && event.composedPath().includes(input)) return;

    // Capture on the shared frame, which stays mounted when the value updates.
    const frame = event.currentTarget as HTMLElement;
    frame.setPointerCapture(event.pointerId);
    if (!frame.hasPointerCapture(event.pointerId)) return;

    // Use native stepping against the starting value on each move.
    const stepper = input.cloneNode() as HTMLInputElement;
    if (stepper.step.toLowerCase() === "any") stepper.step = "1";
    this.scrubGesture = {
      frame,
      distance: 0,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startValue: input.value,
      pointerType: event.pointerType,
      viewportWidth: frame.ownerDocument.documentElement.clientWidth,
      stepper,
    };
    // Defer focus until the gesture resolves as a click or tap.
    event.preventDefault();
  }

  private moveScrub(event: PointerEvent): void {
    const gesture = this.scrubGesture;
    if (!gesture || gesture.pointerId !== event.pointerId || !this.canScrub) return;

    if (this.hasScrubLock(gesture)) return;

    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    if (!gesture.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < scrubThreshold) return;
      gesture.axis = Math.abs(dx) > Math.abs(dy) ? "horizontal" : "vertical";
      this.suppressPointerClick = true;
      if (gesture.axis === "horizontal" && event.pointerType === "mouse") {
        this.requestScrubLock(gesture);
      }
    }
    if (gesture.axis !== "horizontal") return;

    gesture.distance = dx;
    this.applyScrub(gesture);
  }

  private requestScrubLock(gesture: ScrubGesture): void {
    const { frame } = gesture;
    const document = frame.ownerDocument;
    if (!frame.requestPointerLock || document.pointerLockElement || this.pointerLockListeners) return;

    const listeners = new AbortController();
    this.pointerLockListeners = listeners;
    const cleanup = () => {
      listeners.abort();
      if (this.pointerLockListeners === listeners) this.pointerLockListeners = undefined;
    };
    let acquired = false;
    document.addEventListener("pointerlockchange", () => {
      if (this.hasScrubLock(gesture)) {
        acquired = true;
        // The browser can grant the lock after a short drag has ended.
        if (this.scrubGesture !== gesture) document.exitPointerLock();
      } else if (acquired) {
        cleanup();
        if (this.scrubGesture === gesture) this.finishScrub();
      }
    }, { signal: listeners.signal });
    document.addEventListener("pointerlockerror", cleanup, { signal: listeners.signal, once: true });
    document.defaultView?.addEventListener("blur", () => {
      if (this.scrubGesture === gesture) this.finishScrub();
    }, { signal: listeners.signal });
    try {
      // Older implementations return void and report errors through pointerlockerror.
      frame.requestPointerLock()?.catch(cleanup);
    } catch {
      cleanup();
    }
  }

  private hasScrubLock(gesture: ScrubGesture): boolean {
    return (this.renderRoot as ShadowRoot).pointerLockElement === gesture.frame;
  }

  private moveLockedScrub(event: MouseEvent): void {
    const gesture = this.scrubGesture;
    if (!gesture || !this.canScrub || !this.hasScrubLock(gesture)) return;
    if (!(event.buttons & 1) || !event.movementX) return;
    gesture.distance += event.movementX;
    this.applyScrub(gesture);
  }

  private applyScrub(gesture: ScrubGesture): void {
    const { stepper, startValue } = gesture;
    stepper.value = startValue;
    if (stepper.validity.rangeUnderflow) stepper.value = stepper.min;
    if (stepper.validity.rangeOverflow) stepper.value = stepper.max;
    let steps = Math.trunc(gesture.distance / pixelsPerStep);
    const start = stepper.valueAsNumber;
    const boundText = gesture.distance < 0 ? stepper.min : stepper.max;
    const bound = Number(boundText);
    const step = Number(stepper.step) || 1;
    // The last reachable CSS pixel is just inside each viewport edge.
    const available = gesture.distance < 0 ? gesture.startX - 1 : gesture.viewportWidth - gesture.startX - 1;
    if (gesture.pointerType !== "mouse" && boundText !== "" && Number.isFinite(start) &&
        Number.isFinite(bound) && step > 0 && available > 0) {
      const stepsToBound = Math.ceil(Math.abs(bound - start) / step);
      const scaledSteps = Math.round(Math.abs(gesture.distance) / available * stepsToBound);
      steps = Math.sign(gesture.distance) * Math.max(Math.abs(steps), scaledSteps);
    }
    const atTouchBound = gesture.pointerType !== "mouse" && boundText !== "" &&
      available > 0 && Math.abs(gesture.distance) >= available;
    if (this.scrubDelta && Number.isFinite(start) && !atTouchBound) {
      const adjustedSteps = this.scrubDelta(steps * step, start) / step;
      steps = Math.sign(adjustedSteps) * Math.min(Math.round(Math.abs(adjustedSteps)), maxScrubSteps);
    }
    if (steps > 0) stepper.stepUp(steps);
    if (steps < 0) stepper.stepDown(-steps);
    if (stepper.value === this.inputElement.value) return;

    this.inputElement.value = stepper.value;
    this.inputElement.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    this.dispatchEvent(new Event("scrub", { bubbles: true, composed: true }));
  }

  private endScrub(event: PointerEvent): void {
    const gesture = this.scrubGesture;
    if (!gesture || gesture.pointerId !== event.pointerId || event.target !== event.currentTarget) return;
    if (event.type === "lostpointercapture" && this.hasScrubLock(gesture)) return;
    this.finishScrub();
    if (!gesture.axis && event.type === "pointerup" && event.pointerType === "touch" && this.canScrub) {
      // A touch tap can end without a follow-up click.
      this.focus();
    }
  }

  private endLockedScrub(event: MouseEvent): void {
    if (event.button === 0 && this.scrubGesture && this.hasScrubLock(this.scrubGesture)) {
      this.finishScrub();
    }
  }

  private finishScrub(): void {
    const gesture = this.scrubGesture;
    if (!gesture) return;
    this.scrubGesture = undefined;
    const { frame, pointerId } = gesture;
    if (this.hasScrubLock(gesture)) frame.ownerDocument.exitPointerLock();
    if (frame.hasPointerCapture(pointerId)) frame.releasePointerCapture(pointerId);
    if (this.isConnected && gesture.axis === "horizontal" && this.inputElement.value !== gesture.startValue) {
      this.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    }
  }

  private handleFieldClick(event: MouseEvent): void {
    if (!this.canScrub) return;
    if (this.suppressPointerClick && event.detail !== 0) {
      event.preventDefault();
      event.stopPropagation();
      this.suppressPointerClick = false;
      return;
    }
    this.focus();
  }

  private syncFormValue(): void {
    if (!this.inputElement) return;

    this.internals?.setFormValue(this.isDisabled ? null : this.inputElement.value);

    const validity = this.inputElement.validity;
    if (validity.valid) {
      this.internals?.setValidity({});
    } else {
      this.internals?.setValidity(
        {
          badInput: validity.badInput,
          customError: validity.customError,
          patternMismatch: validity.patternMismatch,
          rangeOverflow: validity.rangeOverflow,
          rangeUnderflow: validity.rangeUnderflow,
          stepMismatch: validity.stepMismatch,
          tooLong: validity.tooLong,
          tooShort: validity.tooShort,
          typeMismatch: validity.typeMismatch,
          valueMissing: validity.valueMissing,
        },
        this.inputElement.validationMessage,
        this.inputElement,
      );
    }
  }

  private attachFormInternals(): ElementInternals | null {
    if (
      typeof this.attachInternals !== "function" ||
      typeof ElementInternals === "undefined" ||
      !("setFormValue" in ElementInternals.prototype)
    ) {
      return null;
    }

    try {
      return this.attachInternals();
    } catch {
      return null;
    }
  }

  private syncAriaReferences(): void {
    if (!this.inputElement) return;

    this.syncAriaReference(
      "ariaLabelledByElements",
      this.ariaLabelledBy,
      "aria-labelledby",
    );
    this.syncAriaReference(
      "ariaDescribedByElements",
      this.ariaDescribedBy,
      "aria-describedby",
    );
  }

  private syncAriaReference(
    propertyName: "ariaLabelledByElements" | "ariaDescribedByElements",
    ids: string,
    attributeName: "aria-labelledby" | "aria-describedby",
  ): void {
    const elements = ids
      .split(/\s+/)
      .filter(Boolean)
      .map((id) => this.findLabelElement(id))
      .filter((element): element is HTMLElement => element !== null);
    const input = this.inputElement as HTMLInputElement & {
      ariaLabelledByElements?: Element[];
      ariaDescribedByElements?: Element[];
    };

    if (propertyName in input) {
      input[propertyName] = elements;
      input.removeAttribute(attributeName);
    } else {
      if (ids) input.setAttribute(attributeName, ids);
      else input.removeAttribute(attributeName);
    }
  }

  private findLabelElement(id: string): HTMLElement | null {
    const escapedId = CSS.escape(id);
    const root = this.getRootNode() as Document | ShadowRoot;
    return root.querySelector<HTMLElement>(`[id="${escapedId}"]`) ?? document.getElementById(id);
  }

  override render() {
    const isDisabled = this.isDisabled;
    const input = html`
      <input
        part="input"
        id=${this.inputId}
        .value=${live(this.value)}
        type=${this.type}
        name=${this.name}
        placeholder=${this.placeholder}
        ?disabled=${isDisabled}
        ?readonly=${this.readOnly}
        ?required=${this.required}
        min=${this.type === "number" ? this.min : nothing}
        max=${this.type === "number" ? this.max : nothing}
        step=${this.type === "number" ? this.step : nothing}
        autocomplete=${this.autocomplete || nothing}
        inputmode=${this.inputmode || nothing}
        pattern=${this.type === "text" ? this.pattern : nothing}
        maxlength=${this.maxLength ?? nothing}
        minlength=${this.minLength ?? nothing}
        aria-label=${this.ariaLabel || nothing}
        aria-labelledby=${this.ariaLabelledBy || nothing}
        aria-describedby=${this.ariaDescribedBy || nothing}
        @input=${this.handleInput}
        @change=${this.handleChange}
      />
    `;

    return html`
      <div
        class="field"
        part="field"
        ?data-scrubbable=${this.canScrub}
        @pointerdown=${this.startScrub}
        @pointermove=${this.moveScrub}
        @mousemove=${this.moveLockedScrub}
        @mouseup=${this.endLockedScrub}
        @pointerup=${this.endScrub}
        @pointercancel=${this.endScrub}
        @lostpointercapture=${this.endScrub}
        @click=${this.handleFieldClick}
      >
        <slot name="start" part="start"></slot>
        ${this.label
          ? html`<label class="label" for=${this.inputId} part="label">${this.label}${input}</label>`
          : input}
        <slot name="end" part="end"></slot>
      </div>
    `;
  }

  private get isDisabled(): boolean {
    return this.disabled || this.fieldsetDisabled;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "stellar-field": StellarField;
  }
}
