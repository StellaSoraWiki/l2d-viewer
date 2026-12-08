import { LitElement, html } from "lit";
import { customElement, property, query, state } from "lit/decorators.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { keyed } from "lit/directives/keyed.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { Application, extensions } from "pixi.js";
import { unzipSync } from "fflate";
import { CubismInternalModel, Live2DModel, Live2DPlugin } from "untitled-pixi-live2d-engine/cubism";
import { Maximize, Minimize, MousePointer2, MousePointer2Off, MoveHorizontal, MoveVertical, ScanSearch, Scaling, ScanSquare, Upload, Video } from 'lucide-static';

import { configureLocalization, localized, msg, str } from '@lit/localize';
import { sourceLocale, targetLocales } from './generated/locale-codes.js';

import { destroyModel, loadArchiveModel } from "./loading/archive-model.js";
import { ModelLoadRequest } from "./loading/model-load-request.js";
import { loadPartNames } from "./loading/part-names.js";
import { LayerHitTest } from "./model/layer-hit-test.js";
import { LayerFinder } from "./viewport/layer-finder.js";
import type { FinderChoices } from "./viewport/layer-finder.js";
import { LayersController } from "./model/layers-controller.js";
import type { ModelLayer } from "./model/layers-controller.js";
import "./components/feature-flags-dialog/feature-flags-dialog.js";
import type { StellarFeatureFlagsDialog } from "./components/feature-flags-dialog/feature-flags-dialog.js";
import { getFeatureFlag } from "./feature-flags.js";
import { renderDecemberShell, type ViewerTab } from "./layout/december-shell.js";
import { decemberShellStyles } from "./layout/december-shell-styles.js";
import { SMALL_SCREEN_WIDTH, live2DViewerStyles } from "./styles/live2d-viewer-styles.js";
import { modernNormalizeStyles } from "./styles/modern-normalize-styles.js";

import "./components/icon-button/icon-button.js";
import "./components/button/button.js";
import "./components/button-group/button-group.js";
import type { ButtonGroupChangeDetail } from "./components/button-group/button-group.js";
import "./components/field/field.js";
import "./components/shortcuts-dialog/shortcuts-dialog.js";
import type { StellarShortcutsDialog } from "./components/shortcuts-dialog/shortcuts-dialog.js";
import { searchViewerShortcuts } from "./shortcuts/shortcut-search.js";
import "./components/playback-bar/playback-bar.js";
import type { PlaybackLoopChangeEvent, PlaybackSeekEvent, StellarPlaybackBar } from "./components/playback-bar/playback-bar.js";
import { loadCubismMotion } from "./playback/cubism-playback.js";
import { PlaybackController } from "./playback/playback-controller.js";
import type { PlaybackSnapshot } from "./playback/playback-controller.js";
import "./components/tabs/tabs.js";
import "./components/tile-grid/tile-grid.js";
import type { TileGridSelectDetail } from "./components/tile-grid/tile-grid.js";
import "./components/tile-item/tile-item.js";
import "./components/layers-panel/layers-panel.js";
import "./components/layer-finder-menu/layer-finder-menu.js";
import type { StellarLayerFinderMenu } from "./components/layer-finder-menu/layer-finder-menu.js";
import type { LayerChangeEvent, LayerPreviewIntentEvent, StellarLayersPanel } from "./components/layers-panel/layers-panel.js";

import { installLayerPreview } from "./viewport/layer-preview.js";
import { LayerPreviewSelection } from "./viewport/layer-preview-selection.js";
import { applyBackground, BackgroundPreference } from "./viewport/background.js";
import {
  clampScale,
  getFramingBounds,
  getModelPosition,
  getModelScale,
  getPanStepSpeed,
  zoomViewAroundPoint,
} from "./viewport/viewport-geometry.js";
import {
  getPanFromPointer,
  getPinchGesture,
  getPinchTransform,
} from "./viewport/pointer-gesture-state.js";
import type { PinchGesture } from "./viewport/pointer-gesture-state.js";

import {
  dispatchViewerKey,
  cycleLayerBinding,
  matchesShortcut,
  getCameraKeyDelta,
  getShortcutHint,
} from "./shortcuts/viewer-shortcuts.js";
import type { ViewerShortcutId } from "./shortcuts/viewer-shortcuts.js";

function renderShortcutHint(id: ViewerShortcutId, part?: string) {
  return getShortcutHint(id).map(key => html`<kbd part=${ifDefined(part)}>${key}</kbd>`);
}

export const { getLocale, setLocale } = configureLocalization({
  sourceLocale,
  targetLocales,
  loadLocale: (locale) => import(`./generated/locales/${locale}.ts`),
});

extensions.add(Live2DPlugin);

interface MotionItem {
  label: string;
  value: string;
}

interface ExpressionItem {
  name: string;
  value: string;
}

interface FrameBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ExportDimensions {
  width: number;
  height: number;
}

interface TouchPoint {
  x: number;
  y: number;
}

function syncLocale(): void {
  for (const language of navigator.languages) {
    const normalized = language.toLowerCase();
    const exact = targetLocales.find(locale => locale.toLowerCase() === normalized);
    const base = normalized.split("-")[0];
    const match = exact ?? (sourceLocale.toLowerCase() === normalized || base === sourceLocale.toLowerCase().split("-")[0]
      ? sourceLocale
      : targetLocales.find(locale => locale.toLowerCase().split("-")[0] === base));
    if (match) {
      void setLocale(match).catch(console.error);
      return;
    }
  }
  void setLocale(sourceLocale);
}

window.addEventListener("languagechange", syncLocale);

type ModelVariant = { name: string; files: File[] };

@customElement("live2d-viewer")
@localized()
export class Live2DViewer extends LitElement {
  @property({ type: String }) modelPath: string = "";
  @property({ type: String }) archivePath?: string;
  @property({ type: Boolean }) disableImportFile: boolean = false;
  @property({
    attribute: "prefers-webgpu",
    converter: (value) => value !== "false",
  })
  prefersWebGPU = true;
  @property({ type: Array }) motionGroups: string[] = [];
  @property({ type: String }) selectedGroup: string = "";
  @property({ type: Array }) motions: MotionItem[] = [];
  @property({ type: String }) selectedMotion: string = "";
  @property({ type: Array }) expressions: ExpressionItem[] = [];
  @property({ type: String }) selectedExpression: string = "";
  @property({ type: Number }) scale: number = 0.9;
  @property({ type: String }) resolution: "device" | string = "device";
  @property({ type: String }) exportResolution: string = "viewport";
  @property({ type: Number }) customWidth: number = 1920;
  @property({ type: Number }) customHeight: number = 1080;
  @property({ type: Boolean }) showFramingPreview: boolean = true;
  @property({ type: Boolean }) mouseTracking: boolean = false;
  @state() private panViewport = false;
  @property({ type: Boolean }) enableArrowKeyPan: boolean = false;
  @state() private statusMessage: string | (() => string) = "";

  @property({ type: String })
  get statusMsg(): string {
    return typeof this.statusMessage === "function" ? this.statusMessage() : this.statusMessage;
  }

  set statusMsg(value: string) {
    this.statusMessage = value;
  }
  @property({ type: Boolean }) isDragging: boolean = false;
  @property({ type: Boolean }) isRecording: boolean = false;
  @property({ type: Boolean, reflect: true }) isFullscreen: boolean = false;
  /**
   * Horizontal pan in view units, scaled by the model scale when rendered.
   */
  @property({ type: Number }) panX: number = 0;
  /**
   * Vertical pan in view units, scaled by the model scale when rendered.
   */
  @property({ type: Number }) panY: number = 0;

  private app: Application | null = null;
  @query(".framing-overlay") private framingOverlay!: HTMLDivElement;
  @query("stellar-playback-bar") private playbackBar?: StellarPlaybackBar;
  @query("#viewport") private viewportElement?: HTMLElement;
  @state() private playbackLoop = true;
  @query("stellar-feature-flags-dialog") private featureFlagsDialog?: StellarFeatureFlagsDialog;
  @query("[data-feature-flags-entry]") private featureFlagsEntry?: HTMLElement;
  @query("stellar-shortcuts-dialog") private shortcutsDialog?: StellarShortcutsDialog;
  @query("#zipInput") private zipInputElement?: HTMLInputElement;
  @query("stellar-layers-panel") private layersPanel?: StellarLayersPanel;
  @query(".december-content") private decemberControls?: HTMLElement;
  @query("aside") private controlsAside?: HTMLElement;
  @state() private shortcutSearch = "";
  private playbackController?: PlaybackController;
  private playbackSnapshot: PlaybackSnapshot = { currentTime: 0, duration: 0, playing: false };
  private playbackSelection?: { group: string; value: string };
  private layersController?: LayersController;
  @state() private layers: readonly ModelLayer[] = [];
  @state() private layerPreviewEnabled = false;
  @state() private previewLayerId?: string;
  @state() private heldPreviewLayerId?: string;
  private readonly layerPreview = new LayerPreviewSelection();
  private renderingExport = false;
  @query("stellar-layer-finder-menu") private layerFinderMenu?: StellarLayerFinderMenu;
  @state() private findingLayer = false;
  @state() private finderRow?: string;
  @state() private finderChoices?: FinderChoices;
  @query("#layer-finder-action") private layerFinderAction?: HTMLElement;
  private finderHighlightTimer?: ReturnType<typeof setTimeout>;
  private readonly layerHitTest = new LayerHitTest();
  private readonly layerFinder = new LayerFinder({
    hit: ({ x, y }) => this.layerHits(x, y),
    preview: id => this.showFinderRow(id),
    finish: id => this.finishLayerFinder(id),
    open: choices => { void this.openFinderChoices(choices); },
    isCycleClick: event => matchesShortcut(cycleLayerBinding, event),
  });
  private readonly backgroundPreference = new BackgroundPreference();
  private currentModel: InstanceType<typeof Live2DModel> | null = null;
  private currentModelJson: Record<string, unknown> & { FileReferences?: { Motions?: Record<string, { File?: string }[]>; Expressions?: { Name?: string; File?: string }[]; DisplayInfo?: unknown } } | null = null;
  private modelVariants: ModelVariant[] = [];
  private handledModelPath = "";
  private lastModelSource: string | File[] | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private rootResizeObserver: ResizeObserver | null = null;
  private isPanning: boolean = false;
  private abortController: AbortController = new AbortController();
  private readonly modelLoad = new ModelLoadRequest();
  private pendingModelLoad: ((signal: AbortSignal) => Promise<void>) | null = null;
  private pixiInit: Promise<void> | null = null;

  private touchPointers: Map<number, TouchPoint> = new Map();
  private ignoredPointerIds: Set<number> = new Set();
  private initialPinch: PinchGesture | null = null;

  private viewportPressedKeys: Set<string> = new Set();
  private viewportKeyAnimationFrame: number | null = null;
  private viewportKeyLastTime: number = 0;

  static override shadowRootOptions = {
    ...LitElement.shadowRootOptions,
    delegatesFocus: true,
  };

  static override styles = [modernNormalizeStyles, live2DViewerStyles, decemberShellStyles];

  @state() private decemberUI = getFeatureFlag("december-ui");
  private decemberAtDialogOpen = false;
  @state() private decemberSmall = false;
  @state() private viewerTab: ViewerTab | "" = "home";
  private readonly layoutResizeObserver = new ResizeObserver(() => { this.decemberSmall = this.isSmallScreen(); });

  override connectedCallback(): void {
    super.connectedCallback();
    this.decemberSmall = this.isSmallScreen();
    this.layoutResizeObserver.observe(this);
    if (!this.abortController.signal.aborted) return;
    this.abortController = new AbortController();
    const { signal } = this.abortController;
    this.setupDragAndDrop();
    this.setupPanListeners();
    this.setupZoomListeners();
    this.setupKeyboardShortcuts();
    this.setupFullscreenListeners();
    void this.updateComplete.then(async () => {
      if (signal.aborted || this.modelLoad.pending) return;
      const pending = this.pendingModelLoad;
      if (pending) {
        await this.runModelLoad(pending, true);
      } else if (this.lastModelSource) {
        await this.requestModel(this.lastModelSource, this.modelVariants);
      } else {
        await this.initPixi();
      }
    });
  }

  override firstUpdated(): void {
    syncLocale();
    void this.initPixi();
    this.setupDragAndDrop();
    this.setupPanListeners();
    this.setupZoomListeners();
    this.setupKeyboardShortcuts();
    this.setupFullscreenListeners();
  }

  override updated(changedProperties: Map<string, unknown>): void {
    this.lang = getLocale();
    if (changedProperties.has("decemberUI")) {
      this.updatePlaybackBar(this.playbackSnapshot);
      if (this.rootResizeObserver) {
        this.rootResizeObserver.disconnect();
        this.rootResizeObserver.observe(this);
        const controls = this.controlsAside;
        if (controls) this.rootResizeObserver.observe(controls);
      }
    }
    if (["panX", "panY", "scale", "exportResolution", "customWidth", "customHeight"]
      .some(property => changedProperties.has(property))) {
      this.updateView();
    }
    if (this.app && ["showFramingPreview", "exportResolution", "customWidth", "customHeight"]
      .some(property => changedProperties.has(property))) {
      this.updateFramingOverlay();
    }
    for (const property of changedProperties.keys()) {
      if (property === "archivePath") void this.processArchivePath();
      if (property === "modelPath" && this.modelPath !== this.handledModelPath) {
        this.handledModelPath = this.modelPath;
        if (this.modelPath) void this.loadModelSource(this.modelPath);
      }
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.layoutResizeObserver.disconnect();
    this.resetLayerFinder();
    this.viewportPressedKeys.clear();
    this.stopKeyLoop();
    this.abortController.abort();
    if (this.mediaRecorder) {
      try {
        if (this.mediaRecorder.state !== "inactive") this.mediaRecorder.stop();
      } catch { }
      try {
        // stop captureStream tracks to release canvas capture
        const stream = this.mediaRecorder.stream;
        stream.getTracks().forEach((t) => t.stop());
      } catch { }
      this.mediaRecorder = null;
      this.isRecording = false;
    }
    this.destroyPixi();
  }

  private destroyPixi(): void {
    this.modelLoad.cancel();
    this.requestUpdate();
    this.pixiInit = null;
    this.resetPlayback();
    this.layersController?.dispose();
    this.layersController = undefined;
    this.clearLayerPreview();
    if (this.rootResizeObserver) {
      this.rootResizeObserver.disconnect();
      this.rootResizeObserver = null;
    }
    if (this.currentModel) {
      destroyModel(this.currentModel);
      this.currentModel = null;
    }
    if (this.app) {
      this.app.destroy(true);
      this.app = null;
    }
    this.touchPointers.clear();
    this.ignoredPointerIds.clear();
    this.initialPinch = null;
    this.isPanning = false;
  }

  private initPixi(): Promise<void> {
    if (this.pixiInit) return this.pixiInit;
    const container = this.viewportElement;
    if (!container) return Promise.resolve();

    const options = {
      resolution: this.getResolutionValue(),
      autoDensity: true,
      antialias: true,
      backgroundAlpha: 0,
      preserveDrawingBuffer: true,
    };
    const createApp = async (): Promise<Application | null> => {
      if (this.prefersWebGPU) {
        const app = new Application();
        try {
          await app.init({ ...options, preference: ["webgpu"] });
          return app;
        } catch (error) {
          if (app.renderer) app.destroy(true);
          if (this.pixiInit !== init) return null;
          console.debug("WebGPU initialization failed. Falling back to WebGL.", error);
        }
      }

      const app = new Application();
      await app.init({ ...options, preference: ["webgl"] });
      return app;
    };
    const init = createApp().then(app => {
      if (!app) return;
      if (this.pixiInit !== init) {
        app.destroy(true);
        return;
      }
      this.app = app;
      app.ticker.add((ticker) => {
        this.playbackController?.advance(ticker.deltaMS, this.playbackLoop);
      });
      applyBackground(app.renderer, this.backgroundPreference.color);
      container.appendChild(app.canvas);
      this.resizeRenderer();
      this.rootResizeObserver = new ResizeObserver(() => this.resizeRenderer());
      this.rootResizeObserver.observe(this);
      if (this.controlsAside) this.rootResizeObserver.observe(this.controlsAside);
    }).catch(error => {
      if (this.pixiInit === init) this.pixiInit = null;
      console.error(error);
    });
    this.pixiInit = init;
    return init;
  }

  private selectBackground(event: CustomEvent<ButtonGroupChangeDetail>): void {
    this.backgroundPreference.select(event.detail.value);
    this.updateBackground();
  }

  private changeCustomBackground(event: Event): void {
    this.backgroundPreference.setCustomColor((event.currentTarget as HTMLInputElement).value);
    this.updateBackground();
  }

  private updateBackground(): void {
    if (this.app?.renderer) {
      applyBackground(this.app.renderer, this.backgroundPreference.color);
    }
    this.requestUpdate();
  }

  private setMouseTracking(enabled: boolean): void {
    this.mouseTracking = enabled;
    if (!enabled) this.panViewport = false;
    if (this.currentModel) {
      this.currentModel.automator.autoHitTest = enabled;
      this.currentModel.automator.autoFocus = enabled && this.touchPointers.size === 0;
      if (!enabled) this.currentModel.internalModel.focusController.focus(0, 0);
    }
  }

  private setPanViewport(enabled: boolean): void {
    this.panViewport = enabled;
    if (enabled) this.currentModel?.internalModel.focusController.focus(0, 0);
  }

  private setupPanListeners(): void {
    const container = this.viewportElement;
    if (!container) return;

    let startX = 0,
      startY = 0,
      initialPanX = 0,
      initialPanY = 0;

    container.addEventListener("pointerdown", (e: Event) => {
      if (this.modelLoad.pending) return;
      const pe = e as PointerEvent;
      if (pe.button !== 0 && (pe.pointerType === "mouse" || this.findingLayer)) return;
      if (this.findingLayer) {
        (container as HTMLElement).focus({ preventScroll: true });
        this.layerFinder.down(pe);
        if (pe.pointerType === "touch") {
          // Suppress the compatibility mouse press on lift so it cannot steal
          // focus from the choices opened during the hold.
          pe.preventDefault();
          try { container.setPointerCapture(pe.pointerId); } catch { }
        }
        return;
      }
      if (this.ignoredPointerIds.has(pe.pointerId)) return;
      if (this.touchPointers.size >= 2) {
        this.ignoredPointerIds.add(pe.pointerId);
        return;
      }
      this.touchPointers.set(pe.pointerId, { x: pe.clientX, y: pe.clientY });

      if (this.decemberUI && pe.pointerType === "touch" && this.mouseTracking) {
        if (this.currentModel) this.currentModel.automator.autoFocus = false;
        if (this.touchPointers.size === 2) this.currentModel?.internalModel.focusController.focus(0, 0);
      }

      if (this.touchPointers.size === 1) {
        this.isPanning = !(this.decemberUI && pe.pointerType === "touch" && this.mouseTracking && !this.panViewport);
        startX = pe.clientX;
        startY = pe.clientY;
        initialPanX = this.panX;
        initialPanY = this.panY;
      } else if (this.touchPointers.size === 2) {
        const pts = Array.from(this.touchPointers.values());
        this.initialPinch = getPinchGesture(
          pts[0],
          pts[1],
          this.scale,
          { x: this.panX, y: this.panY },
        );
        this.isPanning = true;
        startX = this.initialPinch.midpoint.x;
        startY = this.initialPinch.midpoint.y;
        initialPanX = this.panX;
        initialPanY = this.panY;
      }
      try {
        container.setPointerCapture(pe.pointerId);
      } catch { }
    }, { signal: this.abortController.signal });

    container.addEventListener("pointermove", (e: Event) => {
      if (this.modelLoad.pending) return;
      const pe = e as PointerEvent;
      if (this.ignoredPointerIds.has(pe.pointerId)) return;
      if (this.findingLayer) {
        this.layerFinder.move(pe);
        return;
      }
      if (!this.touchPointers.has(pe.pointerId)) return;
      this.touchPointers.set(pe.pointerId, {
        x: pe.clientX,
        y: pe.clientY,
      });

      if (this.touchPointers.size === 2) {
        const pts = Array.from(this.touchPointers.values());
        if (this.initialPinch && this.currentModel) {
          const frame = this.getFrameBounds();
          const bounds = this.currentModel.getLocalBounds();
          const modelScale = getModelScale(
            frame,
            bounds,
            this.initialPinch.scale,
          );
          if (Number.isFinite(modelScale) && modelScale > 0) {
            const nextPinch = getPinchTransform(
              this.initialPinch,
              pts[0],
              pts[1],
              {
                x: frame.x + frame.width / 2,
                y: frame.y + frame.height / 2,
              },
              modelScale,
            );
            this.scale = nextPinch.scale;
            this.panX = nextPinch.pan.x;
            this.panY = nextPinch.pan.y;
          }
        }
        this.updateView();
        return;
      }

      if (!this.isPanning) {
        if (this.decemberUI && pe.pointerType === "touch" && this.mouseTracking && !this.panViewport && this.currentModel && this.app) {
          const rect = this.app.canvas.getBoundingClientRect();
          this.currentModel.focus(pe.clientX - rect.left, pe.clientY - rect.top);
        }
        return;
      }
      const nextPan = getPanFromPointer(
        { x: initialPanX, y: initialPanY },
        { x: startX, y: startY },
        { x: pe.clientX, y: pe.clientY },
        this.getModelScaleValue(),
      );
      this.panX = nextPan.x;
      this.panY = nextPan.y;
      this.updateView();
    }, { signal: this.abortController.signal });

    const stopPointer = (e: Event) => {
      const pe = e as PointerEvent;
      if (this.ignoredPointerIds.has(pe.pointerId)) {
        this.ignoredPointerIds.delete(pe.pointerId);
        try { container.releasePointerCapture(pe.pointerId); } catch { }
        return;
      }
      if (this.findingLayer) {
        if (pe.type === "pointercancel") this.layerFinder.cancelTouch(pe.pointerId);
        else if (pe.pointerType === "touch") this.layerFinder.up(pe);
      }
      if (!this.touchPointers.has(pe.pointerId)) return;
      this.touchPointers.delete(pe.pointerId);
      if (this.decemberUI && pe.pointerType === "touch" && this.mouseTracking) {
        this.currentModel?.internalModel.focusController.focus(0, 0);
        if (this.touchPointers.size === 0 && this.currentModel) this.currentModel.automator.autoFocus = true;
      }
      if (this.touchPointers.size < 2) this.initialPinch = null;
      if (this.touchPointers.size === 1) {
        // Re-anchor single-finger pan to remaining finger to avoid jump
        const remaining = Array.from(this.touchPointers.values())[0];
        startX = remaining.x;
        startY = remaining.y;
        initialPanX = this.panX;
        initialPanY = this.panY;
        this.isPanning = !(this.decemberUI && pe.pointerType === "touch" && this.mouseTracking && !this.panViewport);
      }
      if (this.touchPointers.size === 0) this.isPanning = false;
      try {
        container.releasePointerCapture(pe.pointerId);
      } catch { }
    };

    container.addEventListener("click", event => {
      const click = event as PointerEvent;
      if (this.findingLayer && click.pointerType !== "touch" && click.detail > 0) {
        this.layerFinder.click(click);
      }
    }, { signal: this.abortController.signal });
    container.addEventListener("pointerup", stopPointer, { signal: this.abortController.signal });
    container.addEventListener("pointercancel", stopPointer, { signal: this.abortController.signal });
    container.addEventListener("lostpointercapture", event => {
      this.layerFinder.cancelTouch((event as PointerEvent).pointerId);
      stopPointer(event);
    }, { signal: this.abortController.signal });
    container.addEventListener("pointerleave", () => {
      if (this.findingLayer) this.layerFinder.leave();
    }, { signal: this.abortController.signal });
    container.addEventListener("contextmenu", event => {
      if (this.findingLayer) event.preventDefault();
    }, { signal: this.abortController.signal });
  }

  private layerHits(x: number, y: number): string[] {
    const model = this.currentModel;
    const app = this.app;
    if (!app || !(model?.internalModel instanceof CubismInternalModel)) return [];
    const viewport = this.viewportElement!.getBoundingClientRect();
    if (x < viewport.left || x >= viewport.right || y < viewport.top || y >= viewport.top + this.getVisibleViewportSize().height) return [];
    return this.layerHitTest.at(model as Live2DModel<CubismInternalModel>, app.canvas, app.renderer.screen, x, y);
  }

  private toggleLayerFinder(): void {
    const arm = !this.findingLayer;
    this.resetLayerFinder();
    if (!arm) return;
    this.handleViewportBlur();
    this.touchPointers.clear();
    this.initialPinch = null;
    this.isPanning = false;
    this.findingLayer = true;
  }

  private resetLayerFinder(restoreFocus = false): void {
    const hadChoices = !!this.finderChoices;
    this.layerFinder.reset();
    this.findingLayer = false;
    this.finderChoices = undefined;
    clearTimeout(this.finderHighlightTimer);
    this.finderRow = undefined;
    if (restoreFocus && hadChoices) {
      this.layerFinderAction?.focus({ preventScroll: true });
    }
  }

  private showFinderRow(id?: string): void {
    if (this.finderRow === id) return;
    this.finderRow = id;
    if (!id) return;
    const panel = this.layersPanel;
    const controls = this.decemberUI ? this.decemberControls : this.controlsAside;
    if (!panel || !controls) return;
    const visible = controls.getBoundingClientRect();
    const section = panel.getBoundingClientRect();
    const top = visible.top + controls.clientTop;
    const bottom = top + controls.clientHeight;
    if (section.top < top) controls.scrollTop += section.top - top;
    else if (section.bottom > bottom) controls.scrollTop += section.bottom - bottom;
    panel.centerLayer(id);
  }

  private finishLayerFinder(id?: string, restoreFocus = false): void {
    const alreadyCentered = this.finderRow === id;
    this.resetLayerFinder(restoreFocus);
    if (alreadyCentered) this.finderRow = id;
    else this.showFinderRow(id);
    if (id) this.finderHighlightTimer = setTimeout(() => { this.finderRow = undefined; }, 5000);
  }

  private async openFinderChoices(choices: FinderChoices): Promise<void> {
    this.finderChoices = choices;
    await this.updateComplete;
    if (this.finderChoices !== choices) return;
    await this.layerFinderMenu?.show(choices.x, choices.y, this.layerFinderAction ?? null);
  }

  private setupZoomListeners(): void {
    const container = this.viewportElement;
    if (!container) return;

    container.addEventListener(
      "wheel",
      (e: Event) => {
        if (this.modelLoad.pending) return;
        const we = e as WheelEvent;
        we.preventDefault();
        if (this.findingLayer) return;
        const rect = this.getBoundingClientRect();
        const cursorX = we.clientX - rect.left;
        const cursorY = we.clientY - rect.top;
        const frame = this.getFrameBounds();
        const oldScale = this.scale;
        const modelScale = this.getModelScaleValue();

        let deltaY = we.deltaY;
        if (we.deltaMode === 1) deltaY *= 16;
        else if (we.deltaMode === 2) deltaY *= 400;

        const zoomSpeed = 0.001;
        const newScale = clampScale(oldScale * Math.exp(-deltaY * zoomSpeed));
        if (newScale === oldScale) return;

        const nextView = zoomViewAroundPoint(
          oldScale,
          { x: this.panX, y: this.panY },
          { x: cursorX, y: cursorY },
          {
            x: frame.x + frame.width / 2,
            y: frame.y + frame.height / 2,
          },
          modelScale,
          newScale,
        );
        this.panX = nextView.pan.x;
        this.panY = nextView.pan.y;
        this.scale = nextView.scale;
        this.updateView();
      },
      { passive: false, signal: this.abortController.signal }
    );
  }

  private setupFullscreenListeners(): void {
    const handler = () => {
      this.isFullscreen = !!document.fullscreenElement && document.fullscreenElement === this;
    };
    document.addEventListener("fullscreenchange", handler, { signal: this.abortController.signal });
    document.addEventListener("fullscreenerror", handler, { signal: this.abortController.signal });
  }

  async toggleFullscreen(): Promise<void> {
    try {
      if (!document.fullscreenElement) {
        await this.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (err: unknown) {
      console.error(err);
      this.statusMessage = () => msg("Couldn’t switch fullscreen mode");
    }
  }

  private openImportFile(): void {
    this.zipInputElement?.click();
  }

  private setupKeyboardShortcuts(): void {
    this.addEventListener("keyup", (e: KeyboardEvent) => this.handleViewportKeyup(e), { signal: this.abortController.signal });
    window.addEventListener("keyup", (e: KeyboardEvent) => this.handleViewportKeyup(e), { signal: this.abortController.signal });
    window.addEventListener("blur", () => this.handleViewportBlur(), { signal: this.abortController.signal });
    this.addEventListener("blur", () => this.handleViewportBlur(), { signal: this.abortController.signal });
    const activateCamera = (e: KeyboardEvent) => this.handleViewportKeydown(e);
    this.addEventListener("keydown", (e: KeyboardEvent) => {
      if (this.shortcutsDialog?.open || this.featureFlagsDialog?.open || e.defaultPrevented || e.isComposing) return;
      if (this.findingLayer && e.key === "Escape" &&
        !e.composedPath().some(target => target instanceof HTMLDialogElement && target.open)) {
        e.preventDefault();
        e.stopPropagation();
        this.resetLayerFinder(true);
        return;
      }
      if (this.finderChoices) return;
      dispatchViewerKey(e, this.enableArrowKeyPan, {
        shortcuts: () => {
          if (e.repeat) return false;
          this.showShortcutsDialog(this, true);
        },
        import: this.disableImportFile ? undefined : () => this.openImportFile(),
        record: () => { void this.toggleRecording(); },
        screenshot: () => { void this.captureScreenshot(); },
        fullscreen: () => { void this.toggleFullscreen(); },
        panUp: activateCamera,
        panLeft: activateCamera,
        panDown: activateCamera,
        panRight: activateCamera,
        zoomIn: activateCamera,
        zoomOut: activateCamera,
      });
    }, { signal: this.abortController.signal });
  }

  private openShortcutsDialog(event: MouseEvent): void {
    this.showShortcutsDialog(event.currentTarget as HTMLElement);
  }

  private showShortcutsDialog(invoker: HTMLElement = this, focusSearch = false): void {
    this.handleViewportBlur();
    this.shortcutsDialog?.showModal(invoker, focusSearch);
  }

  private openFeatureFlags(event: MouseEvent): void {
    this.decemberAtDialogOpen = this.decemberUI;
    this.handleViewportBlur();
    this.featureFlagsDialog?.showModal(event.currentTarget as HTMLElement);
  }

  private updateFeatureFlagLayout(): void {
    this.decemberUI = getFeatureFlag("december-ui");
  }

  private async restoreFeatureFlagsFocus(): Promise<void> {
    if (this.decemberUI) this.viewerTab = "about";
    await this.updateComplete;
    const entry = this.featureFlagsEntry;
    const advanced = entry?.closest("details");
    if (advanced) advanced.open = true;
    if (this.decemberAtDialogOpen !== this.decemberUI || !entry?.matches(":focus-within")) {
      entry?.focus();
    }
  }

  private updateView(): void {
    if (!this.app || !this.currentModel) return;
    if (this.mediaRecorder) {
      this.renderModelForExport(this.app.renderer.screen);
    } else {
      this.fitModel(this.currentModel, this.getFrameBounds());
    }
  }

  private resetView(): void {
    this.panX = 0;
    this.panY = 0;
    this.scale = 0.9;
  }

  private getResolutionValue(): number {
    return this.resolution === "device"
      ? Math.max(1, window.devicePixelRatio || 1)
      : Number.parseFloat(this.resolution) || 1;
  }

  private isSmallScreen(): boolean {
    return this.clientWidth < SMALL_SCREEN_WIDTH;
  }

  private getVisibleViewportSize(): ExportDimensions {
    const height = this.isSmallScreen()
      ? this.controlsAside!.getBoundingClientRect().top - this.getBoundingClientRect().top
      : this.clientHeight;
    return { width: this.clientWidth, height: Math.max(0, height) };
  }

  private getExportDimensions(): ExportDimensions {
    if (this.exportResolution === "720p")
      return { width: 1280, height: 720 };
    if (this.exportResolution === "1080p")
      return { width: 1920, height: 1080 };
    if (this.exportResolution === "4k")
      return { width: 3840, height: 2160 };
    if (this.exportResolution === "custom")
      return {
        width: Math.max(100, Math.round(this.customWidth || 1920)),
        height: Math.max(100, Math.round(this.customHeight || 1080)),
      };
    const { width, height } = this.getVisibleViewportSize();
    const dpr = window.devicePixelRatio || 1;
    return {
      width: Math.max(1, Math.round(width * dpr)),
      height: Math.max(1, Math.round(height * dpr)),
    };
  }

  private getFrameBounds(viewport = this.getVisibleViewportSize()): FrameBounds {
    const target = this.mediaRecorder && this.app
      ? this.app.renderer.screen
      : this.getExportDimensions();
    return getFramingBounds(viewport, target);
  }

  private getModelScaleValue(): number {
    if (!this.currentModel) return 0;
    const bounds = this.currentModel.getLocalBounds();
    return getModelScale(this.getFrameBounds(), bounds, this.scale);
  }

  private updateFramingOverlay(viewport = this.getVisibleViewportSize()): void {
    const overlay = this.framingOverlay;
    overlay.hidden = !this.currentModel || !this.showFramingPreview ||
      this.exportResolution === "viewport" || !!this.mediaRecorder;
    if (overlay.hidden) return;

    const frame = this.getFrameBounds(viewport);
    overlay.style.height = `${viewport.height}px`;
    const opening = overlay.firstElementChild as HTMLElement;
    opening.style.left = `${frame.x}px`;
    opening.style.top = `${frame.y}px`;
    opening.style.width = `${frame.width}px`;
    opening.style.height = `${frame.height}px`;
  }

  private fitModel(model: InstanceType<typeof Live2DModel>, frame: FrameBounds): void {
    model.scale.set(1);
    const bounds = model.getLocalBounds();
    model.pivot.set(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2
    );

    const scaleRatio = getModelScale(frame, bounds, this.scale);

    model.scale.set(scaleRatio);
    const position = getModelPosition(
      frame,
      { x: this.panX, y: this.panY },
      scaleRatio,
    );
    model.position.set(position.x, position.y);
  }

  private renderModelForExport(target: ExportDimensions): void {
    if (this.currentModel) {
      this.fitModel(this.currentModel, { x: 0, y: 0, width: target.width, height: target.height });
    }
  }

  private renderExport(target: ExportDimensions): void {
    if (!this.app) return;
    const { renderer } = this.app;
    renderer.resolution = 1;
    renderer.resize(target.width, target.height);
    this.renderModelForExport(target);
    this.renderingExport = true;
    try {
      this.app.render();
    } finally {
      this.renderingExport = false;
    }
  }

  async captureScreenshot(): Promise<void> {
    if (this.modelLoad.pending || !this.app || !this.currentModel || this.mediaRecorder) return;
    const target = this.getExportDimensions();
    const { canvas } = this.app;
    let capture: Promise<Blob | null>;
    try {
      this.renderExport(target);
      // toBlob snapshots the bitmap before encoding it asynchronously.
      capture = new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    } finally {
      this.resizeRenderer();
      this.app.render();
    }

    const canvasBlob = await capture;
    if (!canvasBlob) {
      this.statusMessage = () => msg("Couldn’t save the screenshot");
      return;
    }

    const link = document.createElement("a");
    link.download = `live2d-snapshot-${target.width}x${target.height}-${Date.now()}.png`;
    link.href = URL.createObjectURL(canvasBlob);
    link.click();

    this.statusMessage = () => msg(str`Saved screenshot (${target.width} × ${target.height})`);
  }

  toggleRecording(): void {
    if (this.isRecording) {
      if (this.mediaRecorder) this.mediaRecorder.stop();
      this.isRecording = false;
    } else {
      this.startRecording();
    }
  }

  startRecording(): void {
    if (this.modelLoad.pending || !this.app || !this.currentModel || this.mediaRecorder) return;

    const { canvas } = this.app;
    const mimeType = typeof MediaRecorder !== "undefined" && typeof canvas.captureStream === "function"
      ? ["video/webm;codecs=vp9", "video/webm"].find(type => MediaRecorder.isTypeSupported(type))
      : undefined;
    if (!mimeType) {
      this.statusMessage = () => msg("Video recording is unavailable");
      return;
    }

    const target = this.getExportDimensions();
    const chunks: Blob[] = [];
    let stream: MediaStream | undefined;
    let recorder: MediaRecorder;
    try {
      this.renderExport(target);
      stream = canvas.captureStream(60);
      recorder = new MediaRecorder(stream, { mimeType });
      recorder.start();
    } catch {
      stream?.getTracks().forEach(track => track.stop());
      this.resizeRenderer();
      this.statusMessage = () => msg("Video recording is unavailable");
      return;
    }

    recorder.addEventListener("dataavailable", (e: BlobEvent) => {
      if (e.data.size > 0) chunks.push(e.data);
    }, { signal: this.abortController.signal });
    recorder.addEventListener("stop", () => {
      recorder.stream.getTracks().forEach(track => track.stop());
      this.mediaRecorder = null;
      this.isRecording = false;
      this.resizeRenderer();

      const blob = new Blob(chunks, { type: mimeType });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `live2d-recording-${target.width}x${target.height}-${Date.now()}.webm`;
      a.click();
      this.statusMessage = () => msg("Video exported");
    }, { signal: this.abortController.signal });

    this.mediaRecorder = recorder;
    this.isRecording = true;
    this.resizeRenderer();
    this.statusMessage = () => msg(str`Recording video (${target.width} × ${target.height})…`);
  }

  async loadModelSource(source: string | File[]): Promise<void> {
    if (source === "") return;
    if (typeof source === "string") {
      this.handledModelPath = source;
      this.modelPath = source;
    }
    await this.requestModel(source, typeof source === "string" ? [] : this.modelVariants);
  }

  private async runModelLoad(
    load: (signal: AbortSignal) => Promise<void>,
    restoreOnFailure = false,
  ): Promise<void> {
    this.resetLayerFinder();
    this.pendingModelLoad = load;
    const signal = this.modelLoad.begin();
    this.handleViewportBlur();
    this.clearLayerPreview();
    this.statusMsg = "";
    this.requestUpdate();
    try {
      await load(signal);
      if (restoreOnFailure && !signal.aborted && !this.currentModel && this.lastModelSource) {
        const status = this.statusMessage;
        await this.replaceModel(this.lastModelSource, this.modelVariants, signal);
        if (!signal.aborted && status) this.statusMessage = status;
      }
    } finally {
      if (!signal.aborted) this.pendingModelLoad = null;
      this.modelLoad.finish(signal);
      this.requestUpdate();
    }
  }

  private requestModel(
    source: string | File[],
    variants: ModelVariant[],
    mouseTracking = this.mouseTracking,
  ): Promise<void> {
    return this.runModelLoad(signal => this.replaceModel(source, variants, signal, mouseTracking));
  }

  private async replaceModel(
    source: string | File[],
    variants: ModelVariant[],
    signal: AbortSignal,
    mouseTracking = this.mouseTracking,
  ): Promise<void> {
    let candidate: InstanceType<typeof Live2DModel> | null = null;
    try {
      await this.initPixi();
      if (signal.aborted) return;
      const app = this.app;
      if (!app) {
        this.statusMessage = () => msg("Couldn’t start the renderer");
        return;
      }

      let json: Live2DViewer["currentModelJson"];
      if (typeof source === "string") {
        const res = await fetch(source, { signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        json = await res.json();
      } else {
        const modelFile = source.find(
          (f) => f.name.endsWith(".model3.json") || f.name.endsWith(".model.json")
        );
        if (!modelFile) {
          this.statusMessage = () => msg("No model settings file found");
          return;
        }
        json = JSON.parse(await modelFile.text());
      }

      if (signal.aborted) return;
      const fileRefs = json?.FileReferences || {};
      const motionGroups = variants.length > 1 ? variants.map(v => v.name) : Object.keys(fileRefs.Motions || {});
      const restoring = !this.currentModel && source === this.lastModelSource;
      const group = (restoring ? this.selectedGroup : undefined)
        ?? variants.find(variant => variant.files === source)?.name
        ?? motionGroups[0]
        ?? "";
      const motions = this.getMotionList(json, group);
      const expressions = (fileRefs.Expressions || []).map((e, idx) => ({
        name:
          e.Name ||
          (e.File
            ? e.File.split("/").pop()!.replace(".exp3.json", "")
            : `Expr ${idx}`),
        value: String(idx),
      }));

      const options = { autoHitTest: mouseTracking, autoFocus: mouseTracking };
      candidate = typeof source === "string"
        ? await Live2DModel.from(source, options)
        : await loadArchiveModel(source, options, signal);
      if (signal.aborted) return;

      const internal = candidate.internalModel;
      const partNames = internal instanceof CubismInternalModel
        ? await loadPartNames(source, fileRefs.DisplayInfo, signal)
        : new Map<string, string>();
      if (signal.aborted) return;

      const previousModel = this.currentModel;
      const restoredMotion = restoring ? this.selectedMotion : "";
      this.fitModel(candidate, this.getFrameBounds());
      app.stage.addChild(candidate);
      const loadedModel = candidate;
      this.resetPlayback();
      this.selectedMotion = "";
      this.playbackController = new PlaybackController(
        (group, index) => loadCubismMotion(loadedModel, group, index),
        (snapshot) => this.updatePlaybackBar(snapshot),
      );
      this.layersController?.dispose();
      this.layersController = internal instanceof CubismInternalModel
        ? new LayersController(internal.coreModel.getModel(), partNames, source === this.lastModelSource ? this.layers : [])
        : undefined;
      this.layers = this.layersController?.snapshot() ?? [];
      this.clearLayerPreview();
      if (internal instanceof CubismInternalModel) {
        installLayerPreview(internal, () =>
          this.renderingExport || this.mediaRecorder ? undefined : this.previewLayerId,
        );
      }
      this.currentModel = candidate;
      this.updateFramingOverlay();
      candidate = null;
      this.currentModelJson = json;
      this.modelVariants = variants;
      this.lastModelSource = source;
      this.mouseTracking = mouseTracking;
      this.motionGroups = motionGroups;
      this.selectedGroup = group;
      this.motions = motions;
      if (!restoring) {
        this.selectedExpression = expressions[0]?.value || "";
      }
      this.expressions = expressions;
      if (previousModel) destroyModel(previousModel);
      const motionToPlay = restoring && motions.some(motion => motion.value === restoredMotion)
        ? restoredMotion
        : motions[0]?.value;
      if (motionToPlay !== undefined) void this.playMotion(group, motionToPlay);
      if (restoring) this.playExpression();
      this.statusMessage = () => msg("Loaded model");
    } catch (err: any) {
      if (signal.aborted || err?.name === "AbortError") return;
      console.error(err);
      this.statusMessage = () => msg("Couldn’t load the model");
    } finally {
      if (candidate) destroyModel(candidate);
    }
  }

  private getMotionList(json: Live2DViewer["currentModelJson"], group: string): MotionItem[] {
    const groupItems = json?.FileReferences?.Motions?.[group] || [];
    return groupItems.map((m, idx) => ({
      label: m.File
        ? m.File.split("/").pop()!.replace(".motion3.json", "")
        : `Motion ${idx}`,
      value: String(idx),
    }));
  }

  private updateMotionList(): void {
    this.motions = this.getMotionList(this.currentModelJson, this.selectedGroup);
    this.selectedMotion = this.playbackSelection?.group === this.selectedGroup
      ? this.playbackSelection.value
      : "";
  }

  private resetPlayback(): void {
    this.playbackController?.dispose();
    this.playbackController = undefined;
    this.playbackSelection = undefined;
    this.updatePlaybackBar({ currentTime: 0, duration: 0, playing: false });
  }

  private updatePlaybackBar(snapshot: PlaybackSnapshot): void {
    this.playbackSnapshot = snapshot;
    const { currentTime, duration, playing } = snapshot;
    const bar = this.playbackBar;
    if (!bar) return;

    bar.currentTime = currentTime;
    bar.duration = duration;
    bar.playing = playing;
  }

  private clearLayerPreview(): void {
    this.layerPreview.clear();
    this.previewLayerId = undefined;
    this.heldPreviewLayerId = undefined;
  }

  private toggleLayerPreview(): void {
    this.layerPreviewEnabled = !this.layerPreviewEnabled;
    if (!this.layerPreviewEnabled) this.clearLayerPreview();
  }

  private updateLayerPreview(event: LayerPreviewIntentEvent): void {
    if (!this.layerPreviewEnabled || this.modelLoad.pending) return;
    this.layerPreview.apply(event.detail);
    this.previewLayerId = this.layerPreview.id;
    this.heldPreviewLayerId = this.layerPreview.heldId;
  }

  private changeLayer(event: LayerChangeEvent): void {
    if (this.modelLoad.pending || !this.layersController?.apply(event.detail)) return;
    this.refreshLayers();
  }

  private resetLayers(): void {
    if (this.modelLoad.pending || !this.layersController?.reset()) return;
    this.refreshLayers();
  }

  private refreshLayers(): void {
    const model = this.currentModel;
    if (!model || !this.layersController) return;
    this.layers = this.layersController.snapshot();
    if (!this.playbackController?.resample()) {
      model.internalModel.update(0, model.elapsedTime);
    }
  }

  private async playMotion(group: string, value: string): Promise<void> {
    const controller = this.playbackController;
    if (!controller) return;

    try {
      if (!await controller.selectMotion(group, Number(value))) return;
      if (this.playbackController !== controller) return;
      this.playbackSelection = { group, value };
      if (this.selectedGroup === group) this.selectedMotion = value;
    } catch (error) {
      console.error(error);
    }
  }

  private playExpression(): void {
    if (!this.currentModel || !this.selectedExpression) return;
    const index = Number.parseInt(this.selectedExpression, 10);
    if (!Number.isNaN(index)) this.currentModel.expression(index);
  }

  private resizeRenderer(): void {
    if (!this.app) return;
    const { canvas, renderer } = this.app;
    const viewport = this.getVisibleViewportSize();
    this.updateFramingOverlay(viewport);
    if (this.mediaRecorder) {
      const frame = this.getFrameBounds(viewport);
      canvas.style.translate = `${frame.x}px ${frame.y}px`;
      canvas.style.scale = String(frame.width / renderer.screen.width);
      return;
    }

    canvas.style.removeProperty("translate");
    canvas.style.removeProperty("scale");
    renderer.resolution = this.getResolutionValue();
    renderer.resize(this.clientWidth, this.clientHeight);
    this.updateView();
  }

  private setupDragAndDrop(): void {
    this.addEventListener("dragover", (e: DragEvent) => {
      if (this.disableImportFile) return;
      e.preventDefault();
      this.isDragging = true;
    }, { signal: this.abortController.signal });
    this.addEventListener("dragleave", (e: DragEvent) => {
      if (this.disableImportFile) return;
      if (!this.contains(e.relatedTarget as Node)) this.isDragging = false;
    }, { signal: this.abortController.signal });
    this.addEventListener("drop", async (e: DragEvent) => {
      if (this.disableImportFile) return;
      e.preventDefault();
      this.isDragging = false;
      const files = e.dataTransfer?.files;
      if (files && files.length) await this.processArchiveFile(files[0]);
    }, { signal: this.abortController.signal });
  }

  async processArchiveFile(file: File): Promise<void> {
    if (!file.name.toLowerCase().endsWith(".zip")) return;
    await this.runModelLoad(signal => this.loadArchiveFile(file, signal));
  }

  private async loadArchiveFile(file: File, signal: AbortSignal): Promise<void> {
    try {
      const archiveBuffer = await file.arrayBuffer();
      if (signal.aborted) return;
      const data = new Uint8Array(archiveBuffer);
      const zip = unzipSync(data);

      // { 'nested/directory/structure.txt': Uint8Array(2) [97, 97] }
      const modelKeys = Object.keys(zip).filter((k) => k.endsWith(".model3.json") || k.endsWith(".model.json"))
      if (!modelKeys.length) {
        this.statusMessage = () => msg("The ZIP file has no .model3.json or .model.json file");
        return;
      }

      const makeNormalizedFiles = (baseDir: string): File[] => {
        const normalizedFiles: File[] = [];
        for (const [path, entry] of Object.entries(zip)) {
          if (!path.startsWith(baseDir)) continue;
          if (entry.length === 0) continue;
          const relativePath = path.substring(baseDir.length);
          const fileObj = new File([entry], relativePath);
          Object.defineProperty(fileObj, "webkitRelativePath", {
            value: relativePath,
            writable: false
          })
          normalizedFiles.push(fileObj);
        }
        return normalizedFiles;
      };

      // Use old code path for one variant models
      // Maybe refactor into one code path later?
      if (modelKeys.length === 1) {
        const modelKey = modelKeys[0];
        const lastSlashIndex = modelKey.lastIndexOf("/");
        const baseDir = lastSlashIndex >= 0 ? modelKey.substring(0, lastSlashIndex + 1) : "";
        await this.replaceModel(makeNormalizedFiles(baseDir), [], signal);
        return;
      }

      // For >1 variants, parse each each model3.json as a submodel
      const seenDirs = new Set<string>();
      const variants: ModelVariant[] = [];
      for (const modelKey of modelKeys) {
        const lastSlashIndex = modelKey.lastIndexOf("/");
        const baseDir = lastSlashIndex >= 0 ? modelKey.substring(0, lastSlashIndex + 1) : "";
        if (seenDirs.has(baseDir)) continue;
        seenDirs.add(baseDir);

        const files = makeNormalizedFiles(baseDir);
        const modelFile = files.find((f) => f.name.endsWith(".model3.json") || f.name.endsWith(".model.json"));
        let groupName: string | null = null;
        if (modelFile) {
          try {
            const json = JSON.parse(await modelFile.text());
            if (signal.aborted) return;
            const motions = json?.FileReferences?.Motions;
            if (motions && typeof motions === "object") {
              const keys = Object.keys(motions);
              if (keys.length) groupName = keys[0];
            }
          } catch { }
        }
        if (!groupName) {
          const dirName = baseDir.replace(/\/$/, "").split("/").pop() || "";
          groupName = dirName.charAt(0).toUpperCase() + dirName.slice(1);
        }
        variants.push({ name: groupName, files });
      }

      const order: Record<string, number> = { base: 0, talent: 1, full: 2 };
      variants.sort((a, b) => {
        const oa = order[a.name.toLowerCase()] ?? 99;
        const ob = order[b.name.toLowerCase()] ?? 99;
        if (oa !== ob) return oa - ob;
        return a.name.localeCompare(b.name);
      });

      if (!signal.aborted) await this.replaceModel(variants[0]?.files ?? [], variants, signal);
    } catch (err: any) {
      if (signal.aborted) return;
      console.error(err);
      this.statusMessage = () => msg("Couldn’t read the ZIP file");
    }
  }

  async processArchivePath(): Promise<void> {
    if (!this.archivePath) return;
    const path = this.archivePath;
    await this.runModelLoad(signal => this.loadArchivePath(path, signal));
  }

  private async loadArchivePath(path: string, signal: AbortSignal): Promise<void> {
    try {
      const response = await fetch(path, { signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }
      const blob = await response.blob();
      if (signal.aborted) return;
      let filename = "archive.zip";
      try {
        const url = new URL(path, window.location.href);
        const last = url.pathname.split("/").pop();
        if (last?.toLowerCase().endsWith(".zip")) filename = last;
      } catch { }
      const file = new File([blob], filename);
      await this.loadArchiveFile(file, signal);
    } catch (err: unknown) {
      if (signal.aborted) return;
      console.error(err);
      this.statusMessage = () => msg("Couldn’t load the archive");
    }
  }

  private handleViewportKeydown(e: KeyboardEvent): false | void {
    if (this.findingLayer || this.modelLoad.pending) return false;
    if (this.playbackBar && e.composedPath().includes(this.playbackBar)) return false;
    const isFirstPress = !this.viewportPressedKeys.has(e.code);
    this.viewportPressedKeys.add(e.code);
    if (isFirstPress && this.viewportPressedKeys.size === 1) {
      this.tickPressedKeys();
    }
    if (this.viewportKeyAnimationFrame === null) {
      this.startKeyLoop();
    }
  }

  private handleViewportKeyup(e: KeyboardEvent): void {
    if (!this.viewportPressedKeys.has(e.code)) return;
    this.viewportPressedKeys.delete(e.code);
    if (this.viewportPressedKeys.size === 0) {
      this.stopKeyLoop();
    }
  }

  private handleViewportBlur(): void {
    if (this.viewportPressedKeys.size === 0) return;
    this.viewportPressedKeys.clear();
    this.stopKeyLoop();
  }

  private startKeyLoop(): void {
    if (this.viewportKeyAnimationFrame !== null) return;
    this.viewportKeyLastTime = performance.now();
    const loop = (_now: number) => {
      this.viewportKeyAnimationFrame = window.requestAnimationFrame((t) => {
        const dt = t - this.viewportKeyLastTime;
        this.viewportKeyLastTime = t;
        this.tickPressedKeys(dt);
        if (this.viewportPressedKeys.size > 0) {
          loop(t);
        } else {
          this.viewportKeyAnimationFrame = null;
        }
      });
    };
    this.viewportKeyAnimationFrame = window.requestAnimationFrame((t) => {
      this.viewportKeyLastTime = t;
      this.tickPressedKeys(0);
      if (this.viewportPressedKeys.size > 0) loop(t);
      else this.viewportKeyAnimationFrame = null;
    });
  }

  private stopKeyLoop(): void {
    if (this.viewportKeyAnimationFrame !== null) {
      cancelAnimationFrame(this.viewportKeyAnimationFrame);
      this.viewportKeyAnimationFrame = null;
    }
  }

  private tickPressedKeys(dt: number = 16.6): void {
    if (this.viewportPressedKeys.size === 0) return;
    const [x, y, deltaZ] = getCameraKeyDelta(this.viewportPressedKeys, this.enableArrowKeyPan);
    let deltaX = x;
    let deltaY = y;

    if (deltaX === 0 && deltaY === 0 && deltaZ === 0) return;

    // Normalize diagonal so it isn't sqrt(2) faster
    if (deltaX !== 0 && deltaY !== 0) {
      const len = Math.hypot(deltaX, deltaY);
      deltaX /= len;
      deltaY /= len;
    }

    // Scale by deltaTime: base speed is per 60fps frame (16.6ms)
    const timeScale = dt / (1000 / 60);
    const panSpeed = getPanStepSpeed(10 * timeScale, this.getModelScaleValue());
    const zoomSpeed = 0.05 * timeScale;
    const oldScale = this.scale;
    let newScale = oldScale * Math.exp(-deltaZ * zoomSpeed);
    newScale = Math.min(40, Math.max(0.1, newScale));
    newScale = Number(newScale.toFixed(3));

    if (newScale !== oldScale) this.scale = newScale;

    this.panX += Math.round(-deltaX * panSpeed);
    this.panY += Math.round(deltaY * panSpeed);

    this.updateView();
  }

  private renderTileGrid<T>(
    label: string,
    items: T[],
    selectedValue: string,
    onSelect: (val: string) => void,
    getLabel?: (item: T) => string,
    getValue?: (item: T) => string
  ) {
    const vals = items.map((item) => (getValue ? getValue(item) : (item as unknown as string)));
    const selectedIndex = vals.indexOf(selectedValue);
    return html`
      <stellar-tile-grid
        .label=${label}
        part="tile-grid"
        selected-index=${selectedIndex}
        @tile-select=${(e: CustomEvent<TileGridSelectDetail>) => {
        const idx = e.detail.index;
        if (idx >= 0 && idx < vals.length) {
          onSelect(vals[idx]);
        }
      }}
      >
        ${items.length
        ? items.map((item) => {
          const val = getValue ? getValue(item) : (item as unknown as string);
          const lbl = getLabel ? getLabel(item) : (item as unknown as string);
          const isSelected = selectedValue === val;
          return html`
                  <stellar-tile-item
                    gridcell
                    value=${val}
                    label=${lbl}
                    ?selected=${isSelected}
                    part="tile-button ${isSelected ? "active" : ""}"
                    class="tile-btn ${isSelected ? "active" : ""}"
                    data-testid="tile-btn"
                    @click=${() => onSelect(val)}
                  >
                  </stellar-tile-item>
                `;
        })
        : html`
                <div class="empty-state" part="empty-state">${msg('None available', { desc: 'Tile grid empty state' })}</div>
              `
      }
      </stellar-tile-grid>
    `;
  }

  override render() {
    const motionGroupsLabel = msg('Motion Group', { desc: 'Live2D Cubism name, leave as is or use its vocabulary' });
    const motionsLabel = msg('Motion', { desc: 'Live2D Cubism name, leave as is or use its vocabulary' });
    const expressionsLabel = msg('Expression', { desc: 'Live2D Cubism name, leave as is or use its vocabulary' });
    const loadSignal = this.modelLoad.signal;
    const loading = loadSignal !== null;
    const playback = html`
          <stellar-playback-bar
            ?inert=${this.decemberUI && loading}
            .loop=${this.playbackLoop}
            @play=${() => this.playbackController?.play()}
            @pause=${() => this.playbackController?.pause()}
            @seek=${(event: PlaybackSeekEvent) => this.playbackController?.seek(event.detail.currentTime)}
            @scrub-start=${() => this.playbackController?.beginScrub()}
            @scrub-end=${() => this.playbackController?.endScrub()}
            @loop-change=${(event: PlaybackLoopChangeEvent) => { this.playbackLoop = event.detail.loop; }}
          ></stellar-playback-bar>
    `;
    const motionControls = html`
          <div class="stack" part="stack" data-testid="motion-group-collection">
            <span class="section-label" part="section-label">${motionGroupsLabel}</span>
            ${this.renderTileGrid(
        motionGroupsLabel,
        this.motionGroups,
        this.selectedGroup,
        (g: string) => {
          if (this.modelVariants.length > 1) {
            const variant = this.modelVariants.find((v) => v.name === g);
            if (variant) {
              void this.loadModelSource(variant.files);
              return;
            }
          }
          this.selectedGroup = g;
          this.updateMotionList();
          const motion = this.motions[0];
          if (motion) void this.playMotion(g, motion.value);
        }
      )}
          </div>
          <div class="stack" part="stack" data-testid="motion-collection">
            <span class="section-label" part="section-label">${motionsLabel}</span>
            ${this.renderTileGrid(
        motionsLabel,
        this.motions,
        this.selectedMotion,
        (mVal: string) => {
          void this.playMotion(this.selectedGroup, mVal);
        },
        (m) => m.label,
        (m) => m.value
      )}
          </div>
          <div class="stack" part="stack" data-testid="expression-collection">
            <span class="section-label" part="section-label">${expressionsLabel}</span>
            ${this.renderTileGrid(
        expressionsLabel,
        this.expressions,
        this.selectedExpression,
        (xVal: string) => {
          this.selectedExpression = xVal;
          this.playExpression();
        },
        (x) => x.name,
        (x) => x.value
      )}
          </div>
    `;
    const exportActions = html`
          <div class="grid-underflow grid-2 small-screen-hidden" part="export-actions">
            <stellar-button
              class="grid-span"
              variant="primary"
              part="button import-button"
              data-testid="import-action"
              ?hidden=${this.disableImportFile}
              @click=${this.openImportFile}
            >
              ${msg('Import')}
              ${renderShortcutHint("import", "kbd")}
            </stellar-button>
            <stellar-button part="button" data-testid="screenshot-action" @click=${this.captureScreenshot} ?disabled=${loading || this.currentModel === null}>
              ${msg('Screenshot')}${renderShortcutHint("screenshot", "kbd")}
            </stellar-button>
            <stellar-button part="button record-button" data-testid="record-action" @click=${this.toggleRecording} ?disabled=${!this.isRecording && (loading || this.currentModel === null)}>
              ${this.isRecording ? msg('Stop recording') : msg('Start recording')}${renderShortcutHint("record", "kbd")}
            </stellar-button>
          </div>
    `;
    const featureFlagsEntry = html`
      <stellar-button part="button feature-flags-button" data-feature-flags-entry @click=${this.openFeatureFlags}>
        ${msg("Feature flags")}
      </stellar-button>
    `;
    const cameraTransform = html`
      <div class="stack" part="stack camera-stack" ?inert=${loading}>
        <span class="section-label section-label--spread" part="section-label">
          ${msg('Camera')}
          <div class="spacer"></div>
          <span class="keyboard-only">${msg("Pan", { desc: 'Label for keybinds; keep under 8 characters' })}${renderShortcutHint("panUp")} ${renderShortcutHint("panLeft")} ${renderShortcutHint("panDown")} ${renderShortcutHint("panRight")}</span>
          <span class="keyboard-only">${msg("Zoom", { desc: 'Label for keybinds; keep under 8 characters' })}${renderShortcutHint("zoomOut")} / ${renderShortcutHint("zoomIn")}</span>
        </span>
        <div class="cluster" part="cluster camera-cluster">
          <stellar-field
            type="number"
            aria-label=${msg('Pan X', { desc: 'Input field label' })}
            title=${msg('Pan X', { desc: 'Input field label' })}
            .scrubDelta=${(delta: number) => delta * 10}
            .value=${this.panX.toString()}
            @input=${(e: Event) => {
              this.panX = Number.parseFloat((e.target as HTMLInputElement).value) || 0;
            }}
          >
            <span slot="start" aria-hidden="true">X</span>
          </stellar-field>
          <stellar-field
            type="number"
            aria-label=${msg('Pan Y', { desc: 'Input field label' })}
            title=${msg('Pan Y', { desc: 'Input field label' })}
            .scrubDelta=${(delta: number) => delta * 10}
            .value=${this.panY.toString()}
            @input=${(e: Event) => {
              this.panY = Number.parseFloat((e.target as HTMLInputElement).value) || 0;
            }}
          >
            <span slot="start" aria-hidden="true">Y</span>
          </stellar-field>
          <stellar-field
            type="number"
            min="0.1"
            step="0.05"
            aria-label=${msg('Scale', { desc: 'Input field label' })}
            title=${msg('Scale', { desc: 'Input field label' })}
            .scrubDelta=${(delta: number, start: number) => start * Math.expm1(Math.LN2 * delta)}
            .value=${this.scale.toString()}
            @input=${(e: Event) => {
              this.scale = Number.parseFloat((e.target as HTMLInputElement).value) || 0.9;
            }}
          >
            <!-- TODO: hack -->
            <span aria-hidden="true" slot="start" style="height: 24px">${unsafeHTML(Scaling)}</span>
          </stellar-field>
          <stellar-button part="button reset-button" data-testid="reset-action" @click=${this.resetView}>
            ${msg('Reset')}
          </stellar-button>
        </div>
      </div>
    `;
    const cameraToggle = (name: string, label: string, checked: boolean, change: (enabled: boolean) => void) => html`
      <div class="stack" part="stack" ?inert=${loading}>
        <span class="section-label" part="section-label" id=${name}>${label}</span>
        <stellar-button-group part="button-group" data-testid=${`${name}-group`}
          aria-labelledby=${name} .selectedValue=${String(checked)}
          @change=${(event: CustomEvent<ButtonGroupChangeDetail>) => change(event.detail.value === "true")}>
          <stellar-button value="true">${msg("Enabled", { id: "camera-enabled" })}</stellar-button>
          <stellar-button value="false">${msg("Disabled", { id: "camera-disabled" })}</stellar-button>
        </stellar-button-group>
      </div>
    `;
    const legacyScale = Number(this.resolution);
    const previewScales = [0.5, 1, 2, 3];
    if (legacyScale > 0 && Number.isFinite(legacyScale) && !previewScales.includes(legacyScale)) {
      previewScales.push(legacyScale);
      previewScales.sort((a, b) => a - b);
    }
    const formatPercent = new Intl.NumberFormat(getLocale(), { style: "percent" });
    const backgroundControls = html`
          <div class="stack" part="stack">
            <span class="section-label" part="section-label" id="backgroundLabel">${this.decemberUI
              ? msg("Background color", { id: "camera-background-color" })
              : msg("Background")}</span>
            <stellar-button-group
              part="button-group"
              aria-labelledby="backgroundLabel"
              selected-value=${this.backgroundPreference.selection}
              @change=${this.selectBackground}
            >
              <stellar-button value="none">${msg('None')}</stellar-button>
              <stellar-button value="black">${msg('Black')}</stellar-button>
              <stellar-button value="blue">${msg('Blue')}</stellar-button>
              <stellar-button value="green">${msg('Green')}</stellar-button>
              <stellar-button value="custom">${msg('Custom', { id: 'background-custom' })}</stellar-button>
            </stellar-button-group>
            ${this.backgroundPreference.selection === 'custom' ? html`
              <input
                type="color"
                aria-label=${msg('Custom background color')}
                .value=${this.backgroundPreference.customColor}
                @input=${this.changeCustomBackground}
              >
            ` : null}
          </div>
    `;
    const viewportControls = html`
        <section class="panel" part="panel">
          ${this.decemberUI ? null : exportActions}
          ${this.decemberUI ? cameraTransform : backgroundControls}
          <div class="stack" part="stack" ?inert=${loading}>
            <span class="section-label" part="section-label" id="exportResolutionLabel">${msg('Export resolution')}</span>
            <stellar-button-group
              part="button-group"
              data-testid="export-resolution-group"
              aria-labelledby="exportResolutionLabel"
              selected-value=${this.exportResolution}
              @change=${(e: CustomEvent<ButtonGroupChangeDetail>) => {
                this.exportResolution = e.detail.value;
              }}
            >
              <stellar-button value="viewport">${this.decemberUI
                ? msg("View", { id: "camera-export-view" })
                : msg("Viewport", { desc: "Export resolution dropdown option" })}</stellar-button>
              <stellar-button value="720p">720p</stellar-button>
              <stellar-button value="1080p">1080p</stellar-button>
              <stellar-button value="4k">4K</stellar-button>
              <span data-spacer aria-hidden="true"></span>
              <stellar-button value="custom">${msg('Custom', { desc: 'Export resolution dropdown option' })}</stellar-button>
            </stellar-button-group>
          </div>
          <div class="grid-2 grid-standard" ?inert=${loading} ?hidden=${this.exportResolution !== 'custom'}>
            <stellar-field
              type="number"
              min="100"
              aria-label=${msg('Custom export width', { desc: 'Input field label' })}
              title=${msg('Custom export width', { desc: 'Input field label' })}
              .value=${this.customWidth.toString()}
              @input=${(e: Event) => {
                this.customWidth =
                  Number.parseInt((e.target as HTMLInputElement).value, 10) || 1920;
              }}
            >
              <span aria-hidden="true" slot="start" style="height: 24px">${unsafeHTML(MoveHorizontal)}</span>
            </stellar-field>
            <stellar-field
              type="number"
              min="100"
              aria-label=${msg('Custom export height', { desc: 'Input field label' })}
              title=${msg('Custom export height', { desc: 'Input field label' })}
              .value=${this.customHeight.toString()}
              @input=${(e: Event) => {
                this.customHeight =
                  Number.parseInt((e.target as HTMLInputElement).value, 10) || 1080;
              }}
            >
              <span aria-hidden="true" slot="start" style="height: 24px">${unsafeHTML(MoveVertical)}</span>
            </stellar-field>
          </div>

          ${this.decemberUI ? html`
            ${backgroundControls}
            ${cameraToggle("pointer-tracking", msg("Pointer / finger tracking", { id: "camera-pointer-tracking" }),
              this.mouseTracking, enabled => this.setMouseTracking(enabled))}
            ${cameraToggle("framing-guide", msg("Framing guide"),
              this.showFramingPreview, enabled => { this.showFramingPreview = enabled; })}
            <div class="stack" part="stack">
              <span class="section-label" part="section-label" id="previewResolutionLabel">
                ${msg("Preview resolution", { id: "camera-preview-resolution" })}
              </span>
              <stellar-button-group part="button-group" data-testid="preview-resolution-group"
                aria-labelledby="previewResolutionLabel" .selectedValue=${this.resolution}
                @change=${(event: CustomEvent<ButtonGroupChangeDetail>) => {
                  this.resolution = event.detail.value;
                  this.resizeRenderer();
                }}>
                <stellar-button value="device">${msg("Device", { desc: "Dropdown option for display resolution scale" })}</stellar-button>
                ${previewScales.map(scale => html`
                  <stellar-button value=${String(scale)}>${formatPercent.format(scale)}</stellar-button>
                `)}
              </stellar-button-group>
            </div>
          ` : cameraTransform}
</section>

${this.decemberUI ? null : html`
<details class="panel" part="panel advanced-panel" ?inert=${loading}>
  <summary part="advanced-summary">${msg('Advanced')}</summary>
  <div class="cluster cluster--spread" part="cluster">
    <label for="displayResolutionSelect" part="label">${msg('Resolution scale')}</label>
    <select
      id="displayResolutionSelect"
      part="select"
      .value=${this.resolution}
      @change=${(e: Event) => {
        this.resolution = (e.target as HTMLSelectElement).value;
        this.resizeRenderer();
      }}
    >
      <option value="device">${msg('Device', { desc: 'Dropdown option for display resolution scale' })}</option>
      ${this.resolution === "0.5" ? html`<option value="0.5">${formatPercent.format(0.5)}</option>` : null}
      <option value="1">${msg('1x', { desc: 'Dropdown option for display resolution scale' })}</option>
      <option value="1.5">${msg('1.5x', { desc: 'Dropdown option for display resolution scale' })}</option>
      <option value="2">${msg('2x', { desc: 'Dropdown option for display resolution scale' })}</option>
      <option value="2.5">${msg('2.5x', { desc: 'Dropdown option for display resolution scale' })}</option>
      <option value="3">${msg('3x', { desc: 'Dropdown option for display resolution scale' })}</option>
    </select>
  </div>
  <div class="stack" part="stack">
    <div class="cluster cluster--spread" part="cluster">
      <label for="showPreview" part="label">${msg('Framing guide')}</label>
      <input
        id="showPreview"
        part="checkbox"
        class="checkbox-custom"
        type="checkbox"
        .checked=${this.showFramingPreview}
        @change=${(e: Event) => {
        this.showFramingPreview = (e.target as HTMLInputElement).checked;
      }}
      />
    </div>
    <div class="cluster cluster--spread" part="cluster">
      <label for="mouseTrack" part="label">${msg('Mouse tracking')}</label>
      <input
        id="mouseTrack"
        part="checkbox"
        class="checkbox-custom"
        type="checkbox"
        .checked=${this.mouseTracking}
        @change=${(e: Event) => {
        const checkbox = e.target as HTMLInputElement;
        const mouseTracking = checkbox.checked;
        const source = this.lastModelSource || this.modelPath;
        if (source) {
          checkbox.checked = this.mouseTracking;
          void this.requestModel(source, this.modelVariants, mouseTracking);
        } else {
          this.mouseTracking = mouseTracking;
        }
      }}
      />
    </div>
  </div>
  ${featureFlagsEntry}
</details>
`}

    `;
    const layers = html`${this.layersController && this.layers.length > 0 ? keyed(this.layersController, html`
  <stellar-layers-panel
    class="panel"
    part="panel layers-panel"
    ?inert=${loading}
    .layers=${this.layers}
    .previewEnabled=${this.layerPreviewEnabled}
    .previewLayerId=${this.previewLayerId}
    .heldPreviewLayerId=${this.heldPreviewLayerId}
    @layer-preview-toggle=${this.toggleLayerPreview}
    @layer-preview-intent=${this.updateLayerPreview}
    .highlightedLayer=${this.finderRow}
    @layer-change=${this.changeLayer}
    @layers-reset=${this.resetLayers}
  >
    <stellar-icon-button
      id="layer-finder-action"
      slot="actions"
      .variant=${this.findingLayer ? "selected" : "text"}
      .pressed=${this.findingLayer}
      aria-label=${msg("Find layer in viewport", { id: "layer-finder-action" })}
      title=${msg("Find layer in viewport", { id: "layer-finder-action" })}
      @click=${this.toggleLayerFinder}
    >${unsafeHTML(ScanSearch)}</stellar-icon-button>
  </stellar-layers-panel>
`) : null}

    `;
    const about = html`${this.decemberUI ? featureFlagsEntry : null}<stellar-button part="button shortcuts-button" @click=${this.openShortcutsDialog}>
  ${msg("Keyboard shortcuts")}
</stellar-button>

<!-- Credits -->
<div class="panel credits" part="panel credits">
  <span part="credits-text">${msg(html`Based on <a part="link" target="_blank" href="https://github.com/lihaohong6/StellaSoraBot/blob/7f0064dc5a6f2cee75d03b594fcc239f3873df53/tools/live2d_viewer.html">lihaohong6/StellaSoraBot Live2D viewer</a>`, { id: "credits-based-on" })}</span>
  <span part="credits-text"><a part="link" target="_blank" href="https://github.com/ParasailNumerous/l2d-viewer">${msg("Source code")}</a></span>
</div>
    `;
    const compactActions = html`
      <div class=${this.decemberUI ? "december-actions" : "small-screen-actions-container"}
        part="small-screen-actions-container">
        <div class=${this.decemberUI ? "" : "small-screen-actions"} part="small-screen-actions">
          <stellar-icon-button
            variant="primary"
            aria-label=${msg('Import')} title=${msg('Import')}
            part="button import-button"
            data-testid="import-action"
            ?hidden=${this.disableImportFile}
            @click=${this.openImportFile}
          >
            ${unsafeHTML(Upload)}
          </stellar-icon-button>
        </div>
        <div class=${this.decemberUI ? "" : "small-screen-actions"} part="small-screen-actions">
          ${!this.decemberUI ? html`
          <stellar-icon-button variant="base" class="elevation-1" part="button icon-button" data-testid="fullscreen-action" aria-label=${msg('Toggle fullscreen', { desc: 'Icon button label' })} title=${msg('Toggle fullscreen', { desc: 'Icon button label' })} @click=${this.toggleFullscreen}>
            ${unsafeHTML(this.isFullscreen ? Minimize : Maximize)}
          </stellar-icon-button>
          ` : null}
          ${this.decemberUI && this.mouseTracking && navigator.maxTouchPoints > 0 ? html`
            <stellar-icon-button
              .variant=${this.panViewport ? "selected" : "base"}
              .pressed=${this.panViewport}
              aria-label=${msg("Enable panning", { id: "camera-pan-viewport" })}
              title=${msg("Enable panning", { id: "camera-pan-viewport" })}
              data-testid="pan-viewport-action"
              @click=${() => this.setPanViewport(!this.panViewport)}>
              <span aria-hidden="true">${unsafeHTML(this.panViewport ? MousePointer2 : MousePointer2Off)}</span>
            </stellar-icon-button>
          ` : null}
          <stellar-icon-button variant="base" aria-label=${msg('Screenshot')} title=${msg('Screenshot')} class="elevation-1" part="button" data-testid="screenshot-action" @click=${this.captureScreenshot} ?hidden=${!this.decemberUI && this.currentModel === null}
            ?disabled=${loading || this.currentModel === null}>
            ${unsafeHTML(ScanSquare)}
          </stellar-icon-button>
          <stellar-button variant="base" class="elevation-1" part="button record-button" data-testid="record-action" @click=${this.toggleRecording} ?hidden=${!this.decemberUI && this.currentModel === null}
            ?disabled=${!this.isRecording && (loading || this.currentModel === null)}>
            ${unsafeHTML(Video)}
            ${this.isRecording ? msg('Stop', { desc: 'Small screen: stop recording action' }) : msg('Record', { desc: 'Small screen: start recording action' })} ${renderShortcutHint("record", "kbd")}
          </stellar-button>
        </div>
      </div>

    `;

    return html`
      <section id="viewport" part="viewport" data-testid="viewport" ?data-finding-layer=${this.findingLayer} ?inert=${loading} autofocus tabindex="0">
        <div class="framing-overlay" aria-hidden="true" hidden><div></div></div>
      </section>

      ${this.decemberUI && this.decemberSmall ? html`
        <stellar-icon-button variant="base" class="elevation-1 december-mobile-fullscreen" part="button icon-button" data-testid="fullscreen-action" aria-label=${msg('Toggle fullscreen', { desc: 'Icon button label' })} title=${msg('Toggle fullscreen', { desc: 'Icon button label' })} @click=${this.toggleFullscreen}>
          ${unsafeHTML(this.isFullscreen ? Minimize : Maximize)}
        </stellar-icon-button>
      ` : null}

      ${loadSignal ? keyed(loadSignal, html`
        <div class="model-load-overlay">
          <div class="model-load-center">
            <progress class="model-load-ring" aria-label=${msg('Loading model')}></progress>
          </div>
        </div>
      `) : ""}

      ${this.isDragging
        ? html`
              <div class="drop-overlay" part="drop-overlay"><span part="drop-overlay-label">${msg('Drop ZIP file', { desc: 'Text overlaid when file is being dragged over viewport' })}</span></div>
            `
        : ""
      }

      ${this.decemberUI ? renderDecemberShell({
        small: this.decemberSmall,
        selected: this.viewerTab,
        select: (tab) => { this.viewerTab = tab; },
        playback,
        actions: compactActions,
        panels: {
          home: html`<section class="panel" part="panel" ?inert=${loading}>${motionControls}</section>`,
          viewport: viewportControls,
          layers,
          about,
        },
      }) : html`
      ${compactActions}
      <aside class="elevation-3" part="controls" data-testid="controls">
        <section class="panel" part="panel" ?inert=${loading}>
          ${playback}
          ${motionControls}
        </section>
        ${viewportControls}
        ${layers}
        ${about}
      </aside>
      `}

${this.finderChoices ? html`
  <stellar-layer-finder-menu
    .options=${this.finderChoices.ids.map(id => ({ id, name: this.layers.find(layer => layer.id === id)?.name ?? id }))}
    @finder-select=${(event: CustomEvent<string>) => this.finishLayerFinder(event.detail, true)}
    @finder-dismiss=${(event: CustomEvent<boolean>) => this.resetLayerFinder(event.detail)}
  ></stellar-layer-finder-menu>
` : null}
<stellar-shortcuts-dialog
  .heading=${msg("Keyboard shortcuts")}
  .closeLabel=${msg("Close")}
  .searchLabel=${msg("Search shortcuts")}
  .emptyLabel=${msg("No matching shortcuts")}
  .search=${this.shortcutSearch}
  .groups=${searchViewerShortcuts(this.shortcutSearch, {
    importEnabled: !this.disableImportFile,
    arrowPanEnabled: this.enableArrowKeyPan,
  })}
  @shortcuts-search=${(event: CustomEvent<string>) => { this.shortcutSearch = event.detail; }}
  @shortcuts-close=${() => { this.shortcutSearch = ""; }}
></stellar-shortcuts-dialog>
<stellar-feature-flags-dialog
  @feature-flag-change=${this.updateFeatureFlagLayout}
  @feature-flags-close=${this.restoreFeatureFlagsFocus}
></stellar-feature-flags-dialog>

<input
  id="zipInput"
  data-testid="zip-input"
  type="file"
  accept=".zip"
  inert
  aria-hidden="true"
  @change=${(e: Event) => {
        if (this.disableImportFile === true) return;
        const file = (e.target as HTMLInputElement).files?.[0];
        if (file) this.processArchiveFile(file);
      }}
/>

      <span class="elevation-3" id="status" part="status" role="status" data-testid="status">${loading ? "" : this.statusMsg}</span>

      ${this.decemberUI && this.decemberSmall ? null : html`<stellar-button variant="base" data-testid="fullscreen-action" class="elevation-1 fullscreen-action small-screen-hidden" aria-label=${msg('Toggle fullscreen', { desc: 'Icon button label' })} title=${msg('Toggle fullscreen', { desc: 'Icon button label' })} @click=${this.toggleFullscreen}>
        ${this.isFullscreen ? unsafeHTML(Minimize) : unsafeHTML(Maximize)}
        ${renderShortcutHint("fullscreen")}
      </stellar-button>`}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "live2d-viewer": Live2DViewer;
  }
}
