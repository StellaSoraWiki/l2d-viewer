export interface PlaybackSnapshot {
  currentTime: number;
  duration: number;
  playing: boolean;
}

export interface PlaybackMotion {
  duration: number;
  sample(time: number, deltaMs: number): void;
}

export class PlaybackController {
  private motion?: PlaybackMotion;
  private currentTime = 0;
  private playing = false;
  private scrubbing = false;
  private generation = 0;
  private disposed = false;
  private readonly load: (group: string, index: number) => Promise<PlaybackMotion | undefined>;
  private readonly onChange: (snapshot: PlaybackSnapshot) => void;

  constructor(
    load: (group: string, index: number) => Promise<PlaybackMotion | undefined>,
    onChange: (snapshot: PlaybackSnapshot) => void,
  ) {
    this.load = load;
    this.onChange = onChange;
  }

  async selectMotion(group: string, index: number): Promise<boolean> {
    const generation = ++this.generation;
    const motion = await this.load(group, index);
    if (this.disposed || generation !== this.generation || !motion) return false;
    if (!Number.isFinite(motion.duration) || motion.duration <= 0) return false;

    this.motion = motion;
    this.playing = true;
    this.seek(0);
    return true;
  }

  play(): void {
    if (!this.motion || this.playing) return;
    this.playing = true;
    if (this.currentTime === this.motion.duration) {
      this.seek(0);
    } else {
      this.publish();
    }
  }

  pause(): void {
    if (!this.playing) return;
    this.playing = false;
    this.publish();
  }

  beginScrub(): void {
    this.scrubbing = true;
  }

  endScrub(): void {
    this.scrubbing = false;
  }

  seek(time: number): void {
    if (!this.motion || !Number.isFinite(time)) return;
    this.currentTime = Math.min(this.motion.duration, Math.max(0, time));
    this.resample();
    this.publish();
  }

  resample(): boolean {
    if (!this.motion) return false;
    this.motion.sample(this.currentTime, 0);
    return true;
  }

  advance(deltaMs: number, loop: boolean): void {
    if (!this.motion || !this.playing || this.scrubbing || deltaMs <= 0) return;
    const duration = this.motion.duration;
    const next = this.currentTime + deltaMs / 1000;
    const appliedDeltaMs = loop ? deltaMs : Math.min(deltaMs, (duration - this.currentTime) * 1000);
    this.currentTime = loop ? next % duration : Math.min(next, duration);
    this.motion.sample(this.currentTime, appliedDeltaMs);
    if (!loop && next >= duration) this.playing = false;
    this.publish();
  }

  dispose(): void {
    this.disposed = true;
    this.playing = false;
    this.motion = undefined;
  }

  private publish(): void {
    this.onChange({
      currentTime: this.currentTime,
      duration: this.motion?.duration ?? 0,
      playing: this.playing,
    });
  }
}
