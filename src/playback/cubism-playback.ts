import type { CubismInternalModel, Live2DModel } from "untitled-pixi-live2d-engine/cubism";
import type { PlaybackMotion } from "./playback-controller.js";

interface MotionSampler {
  updateMotions(core: CubismInternalModel["coreModel"], now: number): boolean;
}

export async function loadCubismMotion(
  model: Live2DModel,
  group: string,
  index: number,
): Promise<PlaybackMotion | undefined> {
  const internal = model.internalModel as CubismInternalModel;
  const manager = internal.motionManager;
  const motion = await manager.loadMotion(group, index);
  if (!motion) return;

  const duration = motion.getLoopDuration();
  const sampler = internal as unknown as MotionSampler;
  let entry: ReturnType<typeof manager.queueManager.getCubismMotionQueueEntry>;

  return {
    duration,
    sample(time, deltaMs) {
      if (!entry) {
        manager.stopAllMotions();
        motion.setFinishedMotionHandler(() => {});
        motion.setLoop(false);
        const handle = manager.queueManager.startMotion(motion, false);
        entry = manager.queueManager.getCubismMotionQueueEntry(handle);
        entry.setStartTime(0);
        entry.setFadeInStartTime(-Infinity);
        entry.setEndTime(-1);
        model.automator.autoUpdate = false;
        model.deltaTime = 0;
      }

      const updateMotions = sampler.updateMotions;
      sampler.updateMotions = (core) => {
        motion.doUpdateParameters(core, time, 1, entry);
        return true;
      };
      try {
        model.elapsedTime += deltaMs;
        internal.update(deltaMs, model.elapsedTime);
      } finally {
        sampler.updateMotions = updateMotions;
      }
    },
  };
}
