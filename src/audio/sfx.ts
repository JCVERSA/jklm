class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.55;

  constructor() {
    try {
      const savedMute = localStorage.getItem('bp_muted');
      const savedVol = localStorage.getItem('bp_volume');
      if (savedMute === 'true') this.muted = true;
      if (savedVol !== null) {
        const parsed = Number(savedVol);
        if (!Number.isNaN(parsed)) this.volume = Math.max(0, Math.min(1, parsed));
      }
    } catch {
      // ignore storage errors
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    this.getContext();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    try {
      localStorage.setItem('bp_muted', String(muted));
    } catch {
      // ignore
    }
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    try {
      localStorage.setItem('bp_volume', String(this.volume));
    } catch {
      // ignore
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.18,
    delay = 0,
    endFreq?: number
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }

    const peak = Math.max(0.0001, gainPeak * this.volume);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  public playTick(urgency: 'calm' | 'warm' | 'critical' = 'calm') {
    const freq = urgency === 'critical' ? 980 : urgency === 'warm' ? 760 : 580;
    const dur = urgency === 'critical' ? 0.045 : 0.055;
    const gain = urgency === 'critical' ? 0.16 : 0.11;
    this.tone(freq, dur, 'triangle', gain, 0, freq * 0.65);
  }

  public playKeyTap() {
    this.tone(420 + Math.random() * 90, 0.028, 'sine', 0.045, 0, 260);
  }

  public playTurnStart() {
    this.tone(440, 0.08, 'triangle', 0.14, 0);
    this.tone(659.25, 0.12, 'triangle', 0.16, 0.065);
    this.tone(880, 0.11, 'sine', 0.09, 0.12);
  }

  public playCountdownBeep(secondsLeft: number) {
    if (secondsLeft <= 0) {
      this.playStartFanfare();
      return;
    }
    const pitch = secondsLeft === 1 ? 784 : secondsLeft === 2 ? 659.25 : 587.33;
    this.tone(pitch, 0.11, 'triangle', 0.16, 0, pitch * 0.92);
    this.tone(pitch * 1.5, 0.08, 'sine', 0.06, 0.01);
  }

  public playStartFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, idx === notes.length - 1 ? 0.28 : 0.1, 'triangle', 0.18, idx * 0.055);
    });
  }

  public playCriticalWarning() {
    this.tone(880, 0.065, 'square', 0.065, 0);
    this.tone(1174.66, 0.085, 'square', 0.075, 0.08);
  }

  public playWordAccepted(combo = 0) {
    const boost = Math.pow(1.035, Math.min(combo, 10));
    this.tone(587.33 * boost, 0.09, 'triangle', 0.17, 0);
    this.tone(880 * boost, 0.15, 'sine', 0.19, 0.055);
    this.tone(1174.66 * boost, 0.12, 'sine', 0.08, 0.095);
  }

  public playWordRejected() {
    this.tone(190, 0.11, 'sawtooth', 0.14, 0, 140);
    this.tone(155, 0.14, 'sawtooth', 0.12, 0.09, 120);
  }

  public playBannedBuzz() {
    this.tone(240, 0.09, 'square', 0.09, 0, 175);
    this.tone(160, 0.16, 'square', 0.11, 0.075, 110);
  }

  public playCopyPing() {
    this.tone(783.99, 0.06, 'sine', 0.1, 0);
    this.tone(1046.5, 0.08, 'sine', 0.09, 0.05);
  }

  public playExtraLife() {
    this.tone(523.25, 0.1, 'triangle', 0.2, 0);
    this.tone(659.25, 0.1, 'triangle', 0.2, 0.08);
    this.tone(783.99, 0.1, 'triangle', 0.22, 0.16);
    this.tone(1046.5, 0.26, 'triangle', 0.24, 0.24);
    this.tone(1318.51, 0.2, 'sine', 0.12, 0.29);
  }

  public playExplosion() {
    const ctx = this.getContext();
    if (!ctx) return;

    // Low boom oscillator
    this.tone(135, 0.48, 'sawtooth', 0.32, 0, 32);
    this.tone(85, 0.55, 'sine', 0.35, 0, 24);

    // Filtered noise burst for crunch
    const bufferSize = Math.floor(ctx.sampleRate * 0.45);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(110, ctx.currentTime + 0.42);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.36 * this.volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  }

  public playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((n, idx) => {
      this.tone(n, idx === notes.length - 1 ? 0.46 : 0.12, 'triangle', 0.2, idx * 0.09);
    });
  }

  public playJoinLeave(join: boolean) {
    if (join) {
      this.tone(440, 0.08, 'sine', 0.1, 0);
      this.tone(554.37, 0.1, 'sine', 0.1, 0.06);
    } else {
      this.tone(440, 0.08, 'sine', 0.09, 0);
      this.tone(329.63, 0.1, 'sine', 0.08, 0.06);
    }
  }

  public playChatPing() {
    this.tone(740, 0.06, 'sine', 0.08, 0);
  }
}

export const sfx = new SoundEngine();
