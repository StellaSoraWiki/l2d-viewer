import { Point } from "pixi.js";
import type { CubismInternalModel, Live2DModel } from "untitled-pixi-live2d-engine/cubism";

type Core = ReturnType<CubismInternalModel["coreModel"]["getModel"]>;

interface AlphaAtlas {
  width: number;
  height: number;
  alpha: Uint8Array;
}

export class LayerHitTest {
  private readonly atlases = new WeakMap<object, AlphaAtlas | null>();

  at(model: Live2DModel<CubismInternalModel>, canvas: HTMLCanvasElement, screen: { width: number; height: number }, x: number, y: number): string[] {
    const bounds = canvas.getBoundingClientRect();
    if (x < bounds.left || x >= bounds.right || y < bounds.top || y >= bounds.bottom) return [];
    const internal = model.internalModel;
    const point = model.toModelPosition(new Point(
      (x - bounds.left) * screen.width / bounds.width,
      (y - bounds.top) * screen.height / bounds.height,
    ));
    const localX = (point.x - internal.originalWidth / 2) / internal.pixelsPerUnit;
    const localY = (internal.originalHeight / 2 - point.y) / internal.pixelsPerUnit;
    const core = internal.coreModel;
    const { drawables, parts } = core.getModel();
    const order = new Uint32Array(drawables.renderOrders.length);
    for (const [index, rank] of drawables.renderOrders.entries()) {
      order[order.length - 1 - rank] = index;
    }
    const hits = new Set<string>();
    const samples = new Map<number, number>();
    const alpha = (index: number) => {
      const cached = samples.get(index);
      if (cached !== undefined) return cached;
      const uv = meshUV(drawables, index, localX, localY, core.getDrawableCulling(index));
      const value = uv ? this.sample(model.textures[drawables.textureIndices[index]]?.source.resource, uv.u, 1 - uv.v) : 0;
      samples.set(index, value);
      return value;
    };

    for (const index of order) {
      const id = parts.ids[drawables.parentPartIndices[index]];
      if (id === undefined || hits.has(id) || !core.getDrawableDynamicFlagIsVisible(index) ||
        drawables.opacities[index] <= 0 || alpha(index) === 0) continue;
      if (drawables.maskCounts[index] > 0) {
        // Cubism combines mask meshes by alpha union, independently of their
        // visibility as artwork or their own clipping masks.
        const uncovered = drawables.masks[index].reduce((remaining, mask) => remaining * (1 - alpha(mask)), 1);
        const coverage = core.getDrawableInvertedMaskBit(index) ? uncovered : 1 - uncovered;
        if (coverage <= 0) continue;
      }
      hits.add(id);
    }
    return [...hits];
  }

  private sample(resource: unknown, u: number, v: number): number {
    if (typeof resource !== "object" || resource === null) return 0;
    if (!this.atlases.has(resource)) {
      let image: AlphaAtlas | null = null;
      try {
        const source = resource as CanvasImageSource;
        const canvas = document.createElement("canvas");
        canvas.width = source instanceof HTMLImageElement ? source.naturalWidth : Number("width" in source && source.width);
        canvas.height = source instanceof HTMLImageElement ? source.naturalHeight : Number("height" in source && source.height);
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (ctx && canvas.width && canvas.height) {
          ctx.drawImage(source, 0, 0);
          const { width, height } = canvas;
          const { data } = ctx.getImageData(0, 0, width, height);
          const alpha = new Uint8Array(width * height);
          for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
          image = { width, height, alpha };
        }
      } catch {
        // Unreadable textures cannot provide reliable alpha samples.
      }
      this.atlases.set(resource, image);
    }
    const image = this.atlases.get(resource);
    if (!image) return 0;

    // Match the renderer's linear filtering and clamp-to-edge sampling.
    const x = u * image.width - 0.5;
    const y = v * image.height - 0.5;
    const left = Math.floor(x);
    const top = Math.floor(y);
    const fx = x - left;
    const fy = y - top;
    const texel = (col: number, row: number) => {
      const cx = Math.max(0, Math.min(image.width - 1, col));
      const cy = Math.max(0, Math.min(image.height - 1, row));
      return image.alpha[cy * image.width + cx] / 255;
    };
    return (texel(left, top) * (1 - fx) + texel(left + 1, top) * fx) * (1 - fy) +
      (texel(left, top + 1) * (1 - fx) + texel(left + 1, top + 1) * fx) * fy;
  }
}

function meshUV(drawables: Core["drawables"], index: number, x: number, y: number, cull: boolean) {
  const vertices = drawables.vertexPositions[index];
  const indices = drawables.indices[index];
  const uv = drawables.vertexUvs[index];
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 2;
    const b = indices[i + 1] * 2;
    const c = indices[i + 2] * 2;
    const bx = vertices[b] - vertices[a];
    const by = vertices[b + 1] - vertices[a + 1];
    const cx = vertices[c] - vertices[a];
    const cy = vertices[c + 1] - vertices[a + 1];
    const det = bx * cy - by * cx;
    if (det === 0 || (cull && det < 0)) continue;
    const dx = x - vertices[a];
    const dy = y - vertices[a + 1];
    const wb = (dx * cy - dy * cx) / det;
    const wc = (bx * dy - by * dx) / det;
    const wa = 1 - wb - wc;
    if (wa >= 0 && wb >= 0 && wc >= 0) {
      return { u: wa * uv[a] + wb * uv[b] + wc * uv[c], v: wa * uv[a + 1] + wb * uv[b + 1] + wc * uv[c + 1] };
    }
  }
}
