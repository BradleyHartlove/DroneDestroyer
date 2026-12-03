/** Tiny synthesized sound effects via WebAudio — no audio files needed. */

export type SfxName =
  | 'shoot'
  | 'hit'
  | 'shieldHit'
  | 'shieldBreak'
  | 'kill'
  | 'explode'
  | 'bigExplode'
  | 'hurt'
  | 'dash'
  | 'nail'
  | 'throw'
  | 'slash'
  | 'charge'
  | 'squish'
  | 'wave'
  | 'upgrade'
  | 'gameOver';

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private lastPlayed = new Map<SfxName, number>();
  muted = false;

  unlock(): void {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.3;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.3;
    return this.muted;
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master!);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, freq: number, q = 1, slideTo?: number): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq, t);
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(this.master!);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  play(name: SfxName): void {
    if (!this.ctx || !this.master || this.muted) return;
    // Throttle very frequent sounds so big fights don't turn into static.
    const now = this.ctx.currentTime;
    const minGap = name === 'shoot' ? 0.05 : name === 'hit' || name === 'shieldHit' ? 0.04 : 0.03;
    if (now - (this.lastPlayed.get(name) ?? -1) < minGap) return;
    this.lastPlayed.set(name, now);

    switch (name) {
      case 'shoot':
        this.tone(880, 0.07, 'square', 0.06, 440);
        break;
      case 'hit':
        this.tone(320, 0.05, 'square', 0.06, 160);
        break;
      case 'shieldHit':
        this.tone(1400, 0.06, 'triangle', 0.08, 1800);
        break;
      case 'shieldBreak':
        this.tone(1200, 0.3, 'sawtooth', 0.12, 200);
        this.noise(0.25, 0.2, 4000, 1, 600);
        break;
      case 'kill':
        this.tone(500, 0.12, 'square', 0.08, 90);
        this.noise(0.12, 0.12, 2500);
        break;
      case 'explode':
        this.noise(0.4, 0.35, 1800, 1, 120);
        this.tone(140, 0.35, 'sine', 0.25, 40);
        break;
      case 'bigExplode':
        this.noise(0.7, 0.5, 1400, 1, 80);
        this.tone(110, 0.6, 'sine', 0.4, 30);
        break;
      case 'hurt':
        this.tone(220, 0.2, 'sawtooth', 0.18, 70);
        this.noise(0.15, 0.2, 1200);
        break;
      case 'dash':
        this.noise(0.18, 0.15, 600, 4, 3000);
        break;
      case 'nail':
        this.tone(1800, 0.04, 'square', 0.04, 900);
        break;
      case 'throw':
        this.tone(300, 0.25, 'triangle', 0.1, 700);
        break;
      case 'slash':
        this.noise(0.22, 0.25, 900, 6, 5000);
        this.tone(600, 0.2, 'sawtooth', 0.06, 1500);
        break;
      case 'charge':
        this.tone(200, 0.4, 'sawtooth', 0.06, 900);
        break;
      case 'squish':
        this.tone(180, 0.15, 'sine', 0.2, 60);
        this.noise(0.12, 0.12, 500);
        break;
      case 'wave':
        this.tone(440, 0.18, 'square', 0.08);
        this.tone(660, 0.18, 'square', 0.08, undefined, 0.15);
        this.tone(880, 0.3, 'square', 0.08, undefined, 0.3);
        break;
      case 'upgrade':
        this.tone(660, 0.12, 'triangle', 0.12, 990);
        this.tone(990, 0.2, 'triangle', 0.1, 1320, 0.1);
        break;
      case 'gameOver':
        this.tone(440, 0.4, 'sawtooth', 0.12, 220);
        this.tone(330, 0.5, 'sawtooth', 0.12, 110, 0.35);
        this.tone(220, 0.9, 'sawtooth', 0.12, 55, 0.75);
        break;
    }
  }
}

export const sfx = new Sfx();
