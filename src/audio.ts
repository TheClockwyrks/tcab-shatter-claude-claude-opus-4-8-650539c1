// Minimal Web Audio synth. All sounds generated; no files. Never required for
// the game to run — every call is guarded and swallows failures.

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;
  private saucerOsc: OscillatorNode | null = null;
  private saucerGain: GainNode | null = null;

  // Must be called from a user gesture (browsers block autoplay).
  resume(): void {
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.5;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  toggleMute(): void {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
  }

  private now(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  private blip(opts: {
    type: OscillatorType;
    freq: number;
    freqEnd?: number;
    dur: number;
    gain: number;
  }): void {
    if (!this.ctx || !this.master) return;
    try {
      const t = this.now();
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = opts.type;
      osc.frequency.setValueAtTime(opts.freq, t);
      if (opts.freqEnd !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.freqEnd), t + opts.dur);
      }
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(opts.gain, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + opts.dur + 0.02);
    } catch {
      /* ignore */
    }
  }

  private noise(dur: number, gain: number, freq: number): void {
    if (!this.ctx || !this.master) return;
    try {
      const t = this.now();
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      g.gain.value = gain;
      const filt = this.ctx.createBiquadFilter();
      filt.type = "lowpass";
      filt.frequency.value = freq;
      src.connect(filt);
      filt.connect(g);
      g.connect(this.master);
      src.start(t);
      src.stop(t + dur);
    } catch {
      /* ignore */
    }
  }

  fire(): void {
    this.blip({ type: "square", freq: 720, freqEnd: 300, dur: 0.12, gain: 0.18 });
  }

  torpedo(): void {
    this.blip({ type: "sawtooth", freq: 220, freqEnd: 520, dur: 0.25, gain: 0.2 });
  }

  shatter(): void {
    this.noise(0.22, 0.25, 1800);
  }

  bigShatter(): void {
    this.noise(0.35, 0.32, 900);
  }

  death(): void {
    this.blip({ type: "sawtooth", freq: 320, freqEnd: 40, dur: 0.7, gain: 0.3 });
    this.noise(0.5, 0.25, 700);
  }

  extraLife(): void {
    this.blip({ type: "triangle", freq: 660, freqEnd: 1320, dur: 0.3, gain: 0.22 });
  }

  thrustTick(): void {
    // Called sparsely by the game for a soft thrust rumble.
    this.blip({ type: "triangle", freq: 90, dur: 0.09, gain: 0.05 });
  }

  saucerStart(): void {
    if (!this.ctx || !this.master || this.saucerOsc) return;
    try {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const lfo = this.ctx.createOscillator();
      const lfoG = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.value = 120;
      lfo.type = "sine";
      lfo.frequency.value = 9;
      lfoG.gain.value = 30;
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);
      g.gain.value = 0.06;
      osc.connect(g);
      g.connect(this.master);
      osc.start();
      lfo.start();
      this.saucerOsc = osc;
      this.saucerGain = g;
    } catch {
      /* ignore */
    }
  }

  saucerStop(): void {
    try {
      if (this.saucerGain && this.ctx) {
        this.saucerGain.gain.setTargetAtTime(0.0001, this.now(), 0.1);
      }
      if (this.saucerOsc) this.saucerOsc.stop(this.now() + 0.3);
    } catch {
      /* ignore */
    }
    this.saucerOsc = null;
    this.saucerGain = null;
  }
}
