import type { CubismInternalModel } from "untitled-pixi-live2d-engine/cubism";

// Apply the preview through Cubism's color uniforms on either renderer.
export function installLayerPreview(model: CubismInternalModel, getLayerId: () => string | undefined): void {
  const core = model.coreModel;
  const { parts, drawables } = core.getModel();
  const partIndices = new Map(parts.ids.map((id, index) => [id, index]));
  const draw = model.draw;
  const drawWebGPU = model.drawWebGPU;

  const withTint = (render: () => void) => {
    const layerId = getLayerId();
    const part = layerId === undefined ? undefined : partIndices.get(layerId);
    if (part === undefined) {
      render();
      return;
    }

    const multiply = core.getMultiplyColor;
    const screen = core.getScreenColor;
    const originalWeight = 0.75;
    const tintWeight = 1 - originalWeight;
    core.getScreenColor = index => {
      const color = screen.call(core, index);
      if (drawables.parentPartIndices[index] !== part) return color;
      return {
        r: originalWeight * color.r + tintWeight,
        g: originalWeight * color.g,
        b: originalWeight * color.b,
        a: color.a,
      };
    };
    core.getMultiplyColor = index => {
      const color = multiply.call(core, index);
      if (drawables.parentPartIndices[index] !== part) return color;
      const base = screen.call(core, index);
      // Cubism multiplies first, then screens. Adjust the multiply term
      // so the final RGB is 75% of the original plus 25% red at the same alpha.
      const scale = (channel: number) =>
        originalWeight * (1 - channel) / (1 - originalWeight * channel);
      return { r: color.r, g: color.g * scale(base.g), b: color.b * scale(base.b), a: color.a };
    };

    try {
      render();
    } finally {
      core.getMultiplyColor = multiply;
      core.getScreenColor = screen;
    }
  };

  model.draw = (...args) => withTint(() => draw.apply(model, args));
  model.drawWebGPU = (...args) => withTint(() => drawWebGPU.apply(model, args));
}
