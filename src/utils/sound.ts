const MUTE_KEY = 'spielhalle_muted_v1';

class SoundFX {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, String(this.muted));
    } catch {
      // ignore storage errors
    }
    return this.muted;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14
  ): void {
    const ctx = this.getCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public bump(): void {
    this.tone(240, 110, 0.09, 'triangle', 0.16);
  }

  public set(): void {
    this.tone(420, 560, 0.08, 'sine', 0.11);
  }

  public spike(): void {
    this.tone(180, 55, 0.14, 'sawtooth', 0.22);
    this.tone(520, 140, 0.09, 'triangle', 0.14);
  }

  public meteorSpike(): void {
    this.tone(280, 45, 0.24, 'sawtooth', 0.26);
    this.tone(840, 180, 0.18, 'square', 0.14);
  }

  public whistle(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2250, now);
    osc.frequency.setValueAtTime(2420, now + 0.08);
    osc.frequency.setValueAtTime(2280, now + 0.16);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public score(): void {
    this.tone(523.25, 659.25, 0.11, 'triangle', 0.14);
    setTimeout(() => this.tone(659.25, 783.99, 0.16, 'triangle', 0.14), 85);
  }

  public miss(): void {
    this.tone(260, 130, 0.2, 'sawtooth', 0.12);
  }

  public swish(): void {
    this.tone(680, 980, 0.12, 'sine', 0.14);
    setTimeout(() => this.tone(920, 1280, 0.14, 'triangle', 0.11), 60);
  }

  public bounce(): void {
    this.tone(320, 180, 0.06, 'sine', 0.1);
  }

  public brickBreak(pitch = 1): void {
    this.tone(380 * pitch, 640 * pitch, 0.07, 'square', 0.09);
  }

  public boost(): void {
    this.tone(220, 580, 0.18, 'sawtooth', 0.11);
  }

  public click(): void {
    this.tone(480, 320, 0.04, 'sine', 0.08);
  }

  public gachaTick(step = 0): void {
    this.tone(360 + (step % 8) * 35, 420 + (step % 8) * 35, 0.045, 'triangle', 0.09);
  }

  public gachaReveal(isHighRarity: boolean): void {
    if (isHighRarity) {
      this.tone(523.25, 783.99, 0.16, 'triangle', 0.16);
      setTimeout(() => this.tone(659.25, 1046.5, 0.22, 'triangle', 0.16), 90);
      setTimeout(() => this.tone(1046.5, 1567.98, 0.32, 'sine', 0.14), 190);
    } else {
      this.tone(440, 660, 0.14, 'triangle', 0.13);
      setTimeout(() => this.tone(660, 880, 0.18, 'sine', 0.12), 95);
    }
  }
}

export const soundFX = new SoundFX();
