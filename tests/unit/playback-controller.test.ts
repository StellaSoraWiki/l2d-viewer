import { expect, it, vi } from "vitest";
import { PlaybackController } from "../../src/playback/playback-controller.js";
import type { PlaybackMotion } from "../../src/playback/playback-controller.js";

function setup() {
  const sample = vi.fn<PlaybackMotion["sample"]>();
  const onChange = vi.fn();
  const load = vi.fn(async (): Promise<PlaybackMotion | undefined> => ({ duration: 2, sample }));
  const controller = new PlaybackController(load, onChange);
  return { controller, load, sample, onChange };
}

it("leaves idle active until motion selection", () => {
  const { controller, load, sample, onChange } = setup();
  controller.play();
  controller.seek(1);
  controller.advance(500, true);
  expect(load).not.toHaveBeenCalled();
  expect(sample).not.toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();
});

it("starts at zero", async () => {
  const { controller, sample, onChange } = setup();
  await controller.selectMotion("", 0);
  controller.advance(500, true);
  await controller.selectMotion("", 1);
  expect(sample).toHaveBeenLastCalledWith(0, 0);
  expect(onChange).toHaveBeenLastCalledWith({ currentTime: 0, duration: 2, playing: true });
});

it("freezes model time and previews seeks", async () => {
  const { controller, sample, onChange } = setup();
  await controller.selectMotion("", 0);
  controller.pause();
  controller.seek(1.5);
  expect(sample).toHaveBeenLastCalledWith(1.5, 0);
  expect(onChange).toHaveBeenLastCalledWith({ currentTime: 1.5, duration: 2, playing: false });
  sample.mockClear();
  controller.advance(250, true);
  expect(sample).not.toHaveBeenCalled();
  controller.play();
  controller.advance(250, true);
  expect(sample).toHaveBeenLastCalledWith(1.75, 250);
});

it("resumes after scrubbing", async () => {
  const { controller, sample } = setup();
  await controller.selectMotion("", 0);
  controller.beginScrub();
  controller.seek(1);
  controller.advance(250, true);
  expect(sample).toHaveBeenLastCalledWith(1, 0);
  controller.endScrub();
  controller.advance(250, true);
  expect(sample).toHaveBeenLastCalledWith(1.25, 250);
});

it("stays paused after scrubbing", async () => {
  const { controller, sample } = setup();
  await controller.selectMotion("", 0);
  controller.pause();
  controller.beginScrub();
  controller.seek(1);
  controller.endScrub();
  controller.advance(250, true);
  expect(sample).toHaveBeenLastCalledWith(1, 0);
});

it("preserves position when toggling loop", async () => {
  const { controller, sample } = setup();
  await controller.selectMotion("", 0);
  controller.advance(1000, true);
  controller.advance(500, false);
  expect(sample).toHaveBeenLastCalledWith(1.5, 500);
  controller.advance(750, true);
  expect(sample).toHaveBeenLastCalledWith(0.25, 750);
});

it("holds the final pose and restarts at zero", async () => {
  const { controller, sample, onChange } = setup();
  await controller.selectMotion("", 0);
  controller.seek(1.75);
  controller.advance(500, false);
  expect(onChange).toHaveBeenLastCalledWith({ currentTime: 2, duration: 2, playing: false });
  controller.advance(500, false);
  expect(sample).toHaveBeenLastCalledWith(2, 250);
  controller.play();
  expect(sample).toHaveBeenLastCalledWith(0, 0);
  expect(onChange).toHaveBeenLastCalledWith({ currentTime: 0, duration: 2, playing: true });
});

it("ignores superseded motion loads", async () => {
  const { controller, load, sample } = setup();
  const deferred = Promise.withResolvers<PlaybackMotion>();
  load.mockReturnValueOnce(deferred.promise);
  const pending = controller.selectMotion("", 0);
  await controller.selectMotion("", 1);
  const staleSample = vi.fn<PlaybackMotion["sample"]>();
  deferred.resolve({ duration: 3, sample: staleSample });
  expect(await pending).toBe(false);
  expect(staleSample).not.toHaveBeenCalled();
  expect(sample).toHaveBeenCalledOnce();

  const pendingAfterSwitch = controller.selectMotion("", 2);
  controller.dispose();
  expect(await pendingAfterSwitch).toBe(false);
  expect(sample).toHaveBeenCalledOnce();
});
