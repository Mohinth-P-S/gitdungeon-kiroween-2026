/**
 * Procedural 8-bit chiptune & crypt Web Audio synthesizer for GitDungeon.
 * Muted by default and uses zero external or copyrighted audio files.
 */
class DungeonAudioSynth {
  private ctx: AudioContext | null = null;
  private enabled = false;

  public setEnabled(next: boolean): boolean {
    this.enabled = next;
    if (next) {
      this.ensureContext();
      this.play('shrine');
    }
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        this.ctx = new AudioCtor();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public play(kind: 'step' | 'strike' | 'slay' | 'shrine' | 'boss'): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const presets: Record<
      typeof kind,
      { freqs: number[]; type: OscillatorType; dur: number; step: number; gain: number }
    > = {
      step: { freqs: [130], type: 'triangle', dur: 0.045, step: 0, gain: 0.025 },
      strike: { freqs: [260, 185], type: 'sawtooth', dur: 0.07, step: 0.03, gain: 0.035 },
      slay: { freqs: [330, 440, 554.37, 659.25], type: 'square', dur: 0.14, step: 0.055, gain: 0.03 },
      shrine: { freqs: [523.25, 659.25, 783.99], type: 'sine', dur: 0.18, step: 0.06, gain: 0.04 },
      boss: { freqs: [110, 116.54, 146.83], type: 'sawtooth', dur: 0.28, step: 0.07, gain: 0.04 }
    };

    const spec = presets[kind];
    spec.freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const start = now + idx * spec.step;
      const end = start + spec.dur;

      osc.type = spec.type;
      osc.frequency.setValueAtTime(f, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(spec.gain, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(start);
      osc.stop(end + 0.02);
    });
  }
}

export const dungeonSynth = new DungeonAudioSynth();
