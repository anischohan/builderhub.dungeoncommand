export type Scene = 'village' | 'dungeon_entrance' | 'dungeon' | 'combat' | 'victory';
export type Sfx = 'footsteps' | 'goblins' | 'sword' | 'magic' | 'bow' | 'victory' | 'transition';

export const SCENES: Scene[] = ['village', 'dungeon_entrance', 'dungeon', 'combat', 'victory'];
export const SFX: Sfx[] = ['footsteps', 'goblins', 'sword', 'magic', 'bow', 'victory', 'transition'];

const SCENE_MAP: Record<Scene, string> = {
  village: '/audio/village.mp3',
  dungeon_entrance: '/audio/cave_mouth.mp3',
  dungeon: '/audio/cave.mp3',
  combat: '/audio/cave.mp3',
  victory: '/audio/cave.mp3',
};

const CROSSFADE_MS = 1500;
const AMBIENCE_VOLUME = 0.6;
const DUCKED_VOLUME = 0.25;
const SFX_VOLUME = 0.9;

class AudioEngine {
  private current: HTMLAudioElement | null = null;
  private fading: HTMLAudioElement | null = null;
  private fadeTimer: number | null = null;
  private ducked = false;

  private get targetVolume() {
    return this.ducked ? DUCKED_VOLUME : AMBIENCE_VOLUME;
  }

  crossfadeTo(scene: Scene) {
    const src = SCENE_MAP[scene];
    if (this.current && this.current.src.endsWith(src)) return;

    const next = new Audio(src);
    next.loop = true;
    next.volume = 0;
    next.play().catch((err) => console.warn('ambience failed to play', src, err));

    if (this.fadeTimer !== null) window.clearInterval(this.fadeTimer);
    if (this.fading) {
      this.fading.pause();
      this.fading = null;
    }
    this.fading = this.current;
    this.current = next;

    const start = performance.now();
    const fromVolume = this.fading?.volume ?? 0;
    this.fadeTimer = window.setInterval(() => {
      const t = Math.min((performance.now() - start) / CROSSFADE_MS, 1);
      next.volume = t * this.targetVolume;
      if (this.fading) this.fading.volume = (1 - t) * fromVolume;
      if (t >= 1) {
        if (this.fadeTimer !== null) window.clearInterval(this.fadeTimer);
        this.fadeTimer = null;
        if (this.fading) {
          this.fading.pause();
          this.fading = null;
        }
      }
    }, 50);
  }

  playSfx(effect: Sfx) {
    const sfx = new Audio(`/audio/${effect}.mp3`);
    sfx.volume = SFX_VOLUME;
    sfx.play().catch((err) => console.warn('sfx failed to play', effect, err));
  }

  duck(ducked: boolean) {
    this.ducked = ducked;
    if (this.current && this.fadeTimer === null) {
      this.current.volume = this.targetVolume;
    }
  }

  stopAll() {
    if (this.fadeTimer !== null) window.clearInterval(this.fadeTimer);
    this.fadeTimer = null;
    for (const el of [this.current, this.fading]) el?.pause();
    this.current = null;
    this.fading = null;
  }
}

export const audio = new AudioEngine();
