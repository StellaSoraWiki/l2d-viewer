import { expect, test, vi } from "vitest";
import { LayersController } from "../../src/model/layers-controller.js";

test("layer overrides affect Cubism evaluation without feeding back into motion or pose opacity", () => {
  const opacities = new Float32Array([0.75, 0.5]);
  const update = vi.fn(() => [...opacities]);
  const core = { parts: { ids: ["Body", "Hair"], opacities }, update };
  const layers = new LayersController(core, new Map([["Hair", "Hair layer"]]));

  expect(layers.snapshot()).toEqual([
    { id: "Body", name: "Body", opacity: 1, visible: true },
    { id: "Hair", name: "Hair layer", opacity: 1, visible: true },
  ]);
  expect(layers.apply({ id: "Hair", opacity: NaN })).toBe(false);
  expect(layers.apply({ id: "Hair", opacity: 0.5 })).toBe(true);

  core.update();
  core.update();
  expect(update.mock.results.map(result => result.value)).toEqual([[0.75, 0.25], [0.75, 0.25]]);
  expect([...opacities]).toEqual([0.75, 0.5]);

  opacities[1] = 0.25;
  layers.apply({ id: "Hair", visible: false });
  core.update();
  expect(update).toHaveLastReturnedWith([0.75, 0]);

  layers.apply({ id: "Hair", visible: true });
  core.update();
  expect(update).toHaveLastReturnedWith([0.75, 0.125]);

  update.mockImplementationOnce(() => { throw new Error("Evaluation failed"); });
  expect(() => core.update()).toThrow("Evaluation failed");
  expect([...opacities]).toEqual([0.75, 0.25]);

  layers.apply({ id: "Body", visible: false });
  expect(layers.reset()).toBe(true);
  expect(layers.snapshot()).toEqual([
    { id: "Body", name: "Body", opacity: 1, visible: true },
    { id: "Hair", name: "Hair layer", opacity: 1, visible: true },
  ]);
  core.update();
  expect(update).toHaveLastReturnedWith([0.75, 0.25]);
  expect(layers.reset()).toBe(false);

  layers.dispose();
  expect(core.update).toBe(update);
});
