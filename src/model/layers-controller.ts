import type { CubismInternalModel } from "untitled-pixi-live2d-engine/cubism";

export interface ModelLayer {
  readonly id: string;
  readonly name: string;
  readonly opacity: number;
  readonly visible: boolean;
}

export type LayerChange = { id: string } & ({ opacity: number } | { visible: boolean });

type CubismCore = ReturnType<CubismInternalModel["coreModel"]["getModel"]>;
type LayerCore = Pick<CubismCore, "update"> & {
  parts: Pick<CubismCore["parts"], "ids" | "opacities">;
};

export class LayersController {
  private readonly layers = new Map<string, ModelLayer>();
  private readonly overrides = new Map<number, number>();
  private readonly indices: ReadonlyMap<string, number>;
  private readonly restoreUpdate: () => void;

  constructor(
    core: LayerCore,
    names: ReadonlyMap<string, string>,
    previous: readonly ModelLayer[] = [],
  ) {
    const { ids, opacities } = core.parts;
    this.indices = new Map(ids.map((id, index) => [id, index]));
    const previousById = new Map(previous.map(layer => [layer.id, layer]));
    for (const [id, index] of this.indices) {
      const saved = previousById.get(id);
      const layer = {
        id,
        name: names.get(id) ?? id,
        opacity: saved?.opacity ?? 1,
        visible: saved?.visible ?? true,
      };
      this.layers.set(id, layer);
      this.setOverride(index, layer);
    }

    const update = core.update;
    const restore: number[] = [];
    core.update = () => {
      // Apply the override only during Core evaluation. Motions and poses must
      // continue to read the original part opacity on the next frame.
      for (const [index, multiplier] of this.overrides) {
        restore[index] = opacities[index];
        opacities[index] *= multiplier;
      }
      try {
        update.call(core);
      } finally {
        for (const index of this.overrides.keys()) opacities[index] = restore[index];
      }
    };
    this.restoreUpdate = () => { core.update = update; };
  }

  snapshot(): readonly ModelLayer[] {
    return [...this.layers.values()];
  }

  reset(): boolean {
    if (this.overrides.size === 0) return false;
    for (const [id, layer] of this.layers) {
      if (layer.opacity !== 1 || !layer.visible) {
        this.layers.set(id, { ...layer, opacity: 1, visible: true });
      }
    }
    this.overrides.clear();
    return true;
  }

  apply(change: LayerChange): boolean {
    const layer = this.layers.get(change.id);
    if (!layer) return false;

    let next: ModelLayer;
    if ("opacity" in change) {
      if (!Number.isFinite(change.opacity)) return false;
      const opacity = Math.min(1, Math.max(0, change.opacity));
      if (opacity === layer.opacity) return false;
      next = { ...layer, opacity };
    } else {
      if (change.visible === layer.visible) return false;
      next = { ...layer, visible: change.visible };
    }

    this.layers.set(layer.id, next);
    this.setOverride(this.indices.get(layer.id)!, next);
    return true;
  }

  dispose(): void {
    this.restoreUpdate();
    this.layers.clear();
    this.overrides.clear();
  }

  private setOverride(index: number, layer: ModelLayer): void {
    const multiplier = layer.visible ? layer.opacity : 0;
    if (multiplier === 1) this.overrides.delete(index);
    else this.overrides.set(index, multiplier);
  }
}
