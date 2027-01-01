/**
 * Rendered takes already stop at -1 dBFS. Halving that keeps previews comfortable on
 * headphones without changing the sound, so the preview matches the exported file.
 */
const PREVIEW_LEVEL = 0.5;

class LiveAudioPlayer {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private safetyOut: GainNode | null = null;
  private volumeNode: GainNode | null = null;
  private volume = 0.8;
  private current: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

  private ensureContext(): { ctx: AudioContext; destination: AudioNode } {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.78;

      this.safetyOut = this.ctx.createGain();
      this.safetyOut.gain.value = PREVIEW_LEVEL;
      this.volumeNode = this.ctx.createGain();
      this.volumeNode.gain.value = this.volume;

      // The analyser sits before the volume so the waveform stays readable when quiet.
      this.safetyOut.connect(this.analyser);
      this.analyser.connect(this.volumeNode);
      this.volumeNode.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return { ctx: this.ctx, destination: this.safetyOut! };
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  /** Listening level only; exported files are not affected. */
  public setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    if (this.ctx && this.volumeNode) {
      this.volumeNode.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
    }
  }

  /** Plays a rendered take, replacing whatever is playing. */
  public play(buffer: AudioBuffer, onEnded: () => void): void {
    this.stop();
    const { ctx, destination } = this.ensureContext();
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(destination);

    const voice = { source, gain };
    this.current = voice;
    source.onended = () => {
      gain.disconnect();
      // A stopped or replaced voice must not report the end of the one that followed it.
      if (this.current !== voice) return;
      this.current = null;
      onEnded();
    };
    source.start();
  }

  public stop(): void {
    if (!this.ctx || !this.current) return;
    const { source, gain } = this.current;
    this.current = null;
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(1, now);
    gain.gain.linearRampToValueAtTime(0, now + 0.015);
    source.stop(now + 0.02);
  }
}

export const livePlayer = new LiveAudioPlayer();
