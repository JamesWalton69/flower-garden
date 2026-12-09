import { SpeciesId } from './types';

/**
 * Pure procedural Web Audio botanical soundscape (zero external files).
 * Soft wind bed, tactile flower-parting foliage rustle, pentatonic bloom chimes,
 * footsteps, and clearing discovery chords.
 */
export class GardenAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rustleGain: GainNode | null = null;
  private muted = false;
  private paused = false;
  private initialized = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.45;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Filtered noise buffer shared for ambient breeze & foliage rustle
      const bufferLen = ctx.sampleRate * 3;
      const noiseBuf = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferLen; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.04 * white) / 1.04;
        data[i] = lastOut * 2.8;
      }

      // 1. Soft ambient garden breeze
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 1.6;
      this.windFilter = windFilter;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.045;
      this.windGain = windGain;

      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();

      // 2. Tactile foliage rustle channel (modulates smoothly when parting flowers)
      const rustleSrc = ctx.createBufferSource();
      rustleSrc.buffer = noiseBuf;
      rustleSrc.loop = true;

      const rustleFilter = ctx.createBiquadFilter();
      rustleFilter.type = 'highpass';
      rustleFilter.frequency.value = 1850;

      const rustleGain = ctx.createGain();
      rustleGain.gain.value = 0.0001;
      this.rustleGain = rustleGain;

      rustleSrc.connect(rustleFilter);
      rustleFilter.connect(rustleGain);
      rustleGain.connect(master);
      rustleSrc.start();

      this.initialized = true;
    } catch {
      // Gracefully ignore if browser blocks audio context
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    this.syncGain();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.syncGain();
    return this.muted;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.syncGain();
  }

  private syncGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted || this.paused ? 0 : 0.45;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  public updateAmbience(time: number, partingStrength: number, nightFactor: number): void {
    if (!this.ctx || !this.windGain || !this.windFilter || !this.rustleGain) return;
    const now = this.ctx.currentTime;
    const gust = 0.6 + 0.4 * Math.sin(time * 0.45);
    this.windFilter.frequency.setTargetAtTime(260 + gust * 220 - nightFactor * 60, now, 0.2);
    this.windGain.gain.setTargetAtTime(0.032 + gust * 0.025, now, 0.2);
    this.rustleGain.gain.setTargetAtTime(
      Math.min(0.16, partingStrength * 0.14),
      now,
      0.09
    );
  }

  public playFootstep(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const base = 95 + (Math.random() - 0.5) * 24;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.065);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.075);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playPlantBloom(species: SpeciesId): void {
    if (!this.ctx || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const chords: Record<SpeciesId, number[]> = {
      sunflower: [392, 493.88, 587.33], // G4 B4 D5
      poppy: [349.23, 440, 523.25],     // F4 A4 C5
      delphinium: [329.63, 440, 659.25],// E4 A4 E5
      lotus: [440, 554.37, 659.25],     // A4 C#5 E5
      marigold: [392, 523.25, 659.25],  // G4 C5 E5
      orchid: [523.25, 659.25, 783.99], // C5 E5 G5
    };
    const notes = chords[species] ?? chords.sunflower;
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + idx * 0.065;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const pitchJitter = 1 + (Math.random() - 0.5) * 0.015;
      osc.frequency.setValueAtTime(freq * pitchJitter, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0005, start + 0.65);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.7);
    });
  }

  public playDiscoveryChord(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + idx * 0.085;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.09, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0005, start + 1.35);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 1.4);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}
