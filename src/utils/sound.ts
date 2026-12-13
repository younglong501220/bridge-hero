// Web Audio API Sound Controller for Bridge Hero
export class SoundController {
  private ctx: AudioContext | null = null;
  public isMuted: boolean = false;

  constructor() {
    // Lazy initialized on first user gesture
  }

  public init() {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!this.ctx && AudioCtx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch {
      // Audio context might fail on restricted environments
    }
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    return this.isMuted;
  }

  public playTone(freq: number, type: OscillatorType, duration: number, volume: number = 0.1) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + duration);
    } catch {
      // Ignore audio synthesis errors
    }
  }

  public grow() {
    if (this.isMuted) return;
    this.playTone(280 + Math.random() * 140, 'sawtooth', 0.05, 0.08);
  }

  public fallStick() {
    if (this.isMuted) return;
    this.playTone(180, 'sine', 0.16, 0.15);
  }

  public perfect() {
    if (this.isMuted) return;
    this.playTone(587.33, 'triangle', 0.18, 0.14); // D5
    setTimeout(() => {
      if (!this.isMuted) {
        this.playTone(880, 'triangle', 0.28, 0.16); // A5
      }
    }, 100);
  }

  public fallHero() {
    if (this.isMuted) return;
    // Pitch drop
    this.init();
    if (!this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.45);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.45);
    } catch {
      this.playTone(120, 'sawtooth', 0.4, 0.12);
    }
  }

  public click() {
    if (this.isMuted) return;
    this.playTone(600, 'sine', 0.06, 0.05);
  }
}

export const sound = new SoundController();
