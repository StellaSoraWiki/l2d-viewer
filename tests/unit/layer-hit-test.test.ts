import { afterEach, expect, test, vi } from "vitest";

import { LayerHitTest } from "../../src/model/layer-hit-test.js";

afterEach(() => vi.unstubAllGlobals());

test("picks distinct parts in render order through transparent texels and clipping", () => {
  const opaque = { width: 2, height: 1, alpha: [255, 255] };
  const leftHalf = { width: 2, height: 1, alpha: [255, 0] };
  vi.stubGlobal("HTMLImageElement", class {});
  vi.stubGlobal("document", {
    createElement: () => {
      let source: typeof opaque;
      return {
        getContext: () => ({
          drawImage: (image: typeof opaque) => { source = image; },
          getImageData: () => ({
            width: source.width,
            height: source.height,
            data: Uint8ClampedArray.from(source.alpha.flatMap(alpha => [0, 0, 0, alpha])),
          }),
        }),
      };
    },
  });
  const vertices = new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]);
  const triangles = new Uint16Array([0, 1, 2, 2, 1, 3]);
  const drawables = {
    renderOrders: new Int32Array([1, 3, 0, 4, 2]),
    parentPartIndices: new Int32Array([0, 1, -1, 2, 0]),
    opacities: new Float32Array([1, 1, 0, 1, 1]),
    textureIndices: new Int32Array([0, 0, 1, 1, 0]),
    vertexPositions: Array(5).fill(vertices),
    vertexUvs: Array(5).fill(vertices),
    indices: Array(5).fill(triangles),
    maskCounts: new Int32Array([0, 1, 0, 0, 0]),
    masks: [[], [2], [], [], []],
  };
  let inverted = false;
  const model = {
    toModelPosition: (point: { x: number; y: number }) => ({ x: point.x, y: -point.y }),
    internalModel: {
      originalWidth: 0, originalHeight: 0, pixelsPerUnit: 1,
      coreModel: {
        getModel: () => ({ drawables, parts: { ids: ["back", "clipped", "front"] } }),
        getDrawableCulling: () => true,
        getDrawableDynamicFlagIsVisible: (index: number) => index !== 2,
        getDrawableInvertedMaskBit: () => inverted,
      },
    },
    textures: [opaque, leftHalf].map(resource => ({ source: { resource } })),
  } as unknown as Parameters<LayerHitTest["at"]>[0];
  const canvas = {
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 1, bottom: 1, width: 1, height: 1 }),
  } as HTMLCanvasElement;
  const picker = new LayerHitTest();
  const at = (x: number) => picker.at(model, canvas, { width: 1, height: 1 }, x, 0.5);

  expect(at(0.25)).toEqual(["front", "clipped", "back"]);
  expect(at(0.75)).toEqual(["back"]);
  inverted = true;
  expect(at(0.25)).toEqual(["front", "back"]);
  expect(at(0.75)).toEqual(["clipped", "back"]);
});
