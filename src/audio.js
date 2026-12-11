// ============================================================
// Turbo Racing — sound engine (Web Audio API, no audio files)
// Engine hum with pitch by speed, tire screech, collision
// thuds, countdown beeps, UI clicks and a procedural music loop.
// ============================================================

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.engineNodes = null;
    this.screechNodes = null;
    this.musicNodes = null;
    this.musicTimer = null;
    this.musicStep = 0;
    this.musicVolume = 0.5;
    this.sfxVolume = 0.8;
    this.started = false;
  }

  // Must be called from a user gesture (tap/click) at least once.
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 1;
    this.master.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicVolume * 0.5;
    this.musicGain.connect(this.master);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxVolume;
    this.sfxGain.connect(this.master);

    this.started = true;
  }

  setMusicVolume(v) {
    this.musicVolume = v;
    if (this.musicGain) this.musicGain.gain.value = v * 0.5;
  }
  setSfxVolume(v) {
    this.sfxVolume = v;
    if (this.sfxGain) this.sfxGain.gain.value = v;
  }

  // ---------- Engine ----------
  startEngine() {
    if (!this.ctx || this.engineNodes) return;
    const ctx = this.ctx;
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 55;
    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.value = 28;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 2.5;
    const gain = ctx.createGain();
    gain.gain.value = 0.0;
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc1.start();
    osc2.start();
    this.engineNodes = { osc1, osc2, filter, gain };
  }

  // rpm01: 0 idle .. 1 redline. throttle: 0..1 for extra bite.
  updateEngine(rpm01, throttle) {
    if (!this.engineNodes) return;
    const t = this.ctx.currentTime;
    const base = 52 + rpm01 * 210;
    this.engineNodes.osc1.frequency.setTargetAtTime(base, t, 0.05);
    this.engineNodes.osc2.frequency.setTargetAtTime(base * 0.5 + 3, t, 0.05);
    this.engineNodes.filter.frequency.setTargetAtTime(360 + rpm01 * 2400 + throttle * 500, t, 0.06);
    this.engineNodes.gain.gain.setTargetAtTime(0.05 + throttle * 0.055 + rpm01 * 0.02, t, 0.08);
  }

  stopEngine() {
    if (!this.engineNodes) return;
    const { osc1, osc2, gain } = this.engineNodes;
    const t = this.ctx.currentTime;
    gain.gain.setTargetAtTime(0, t, 0.08);
    setTimeout(() => { try { osc1.stop(); osc2.stop(); } catch (e) {} }, 350);
    this.engineNodes = null;
    this.stopScreech();
  }

  // ---------- Tire screech ----------
  startScreech() {
    if (!this.ctx || this.screechNodes) return;
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 950;
    filter.Q.value = 6;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start();
    this.screechNodes = { src, filter, gain };
  }

  // amount: 0 (silent) .. 1 (full screech)
  updateScreech(amount) {
    if (amount > 0.03 && !this.screechNodes) this.startScreech();
    if (!this.screechNodes) return;
    const t = this.ctx.currentTime;
    this.screechNodes.gain.gain.setTargetAtTime(Math.min(0.14, amount * 0.16), t, 0.05);
    this.screechNodes.filter.frequency.setTargetAtTime(820 + amount * 520, t, 0.05);
  }

  stopScreech() {
    if (!this.screechNodes) return;
    const { src, gain } = this.screechNodes;
    gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    setTimeout(() => { try { src.stop(); } catch (e) {} }, 200);
    this.screechNodes = null;
  }

  // ---------- One-shot effects ----------
  beep(freq = 660, duration = 0.16, type = 'square', volume = 0.16) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  countdownBeep(final) {
    this.beep(final ? 1046 : 587, final ? 0.5 : 0.18, 'square', 0.2);
  }

  click() {
    this.beep(880, 0.06, 'triangle', 0.1);
  }

  coin() {
    if (!this.ctx) return;
    this.beep(1318, 0.09, 'triangle', 0.14);
    setTimeout(() => this.beep(1760, 0.14, 'triangle', 0.14), 70);
  }

  collision(strength = 0.5) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const dur = 0.18 + strength * 0.15;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320 + strength * 500;
    const gain = ctx.createGain();
    gain.gain.value = Math.min(0.5, 0.15 + strength * 0.45);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start();
    // Low thump underneath.
    this.beep(58, dur, 'sine', Math.min(0.4, 0.12 + strength * 0.35));
  }

  nitro() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const t = ctx.currentTime;
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.35);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1200;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0, t);
    gain.gain.linearRampToValueAtTime(0.07, t + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.5);
  }

  // ---------- Procedural background music ----------
  // A driving bass line + arpeggio in A minor, generated live.
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    const bassLine = [55, 55, 65.41, 55, 49, 49, 58.27, 73.42]; // A1 pattern
    const arpNotes = [220, 261.63, 329.63, 440, 329.63, 261.63, 392, 329.63];
    const stepMs = 214; // ~140 BPM eighth notes
    this.musicStep = 0;
    const tick = () => {
      if (!this.ctx) return;
      const step = this.musicStep % 16;
      const bar = Math.floor(this.musicStep / 16) % 4;
      // Bass on every step, root shifts per bar.
      const roots = [1, 1, 0.891, 1.122]; // A, A, G, B-ish movement
      this.playNote(bassLine[step % 8] * roots[bar], 0.2, 'triangle', 0.5, this.musicGain);
      // Arpeggio on off-beats.
      if (step % 2 === 0) {
        this.playNote(arpNotes[(step / 2) % 8] * roots[bar], 0.16, 'square', 0.1, this.musicGain);
      }
      // Hat-like tick.
      if (step % 2 === 1) this.playHat();
      this.musicStep++;
    };
    tick();
    this.musicTimer = setInterval(tick, stepMs);
  }

  playNote(freq, duration, type, volume, destination) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  playHat() {
    const ctx = this.ctx;
    const dur = 0.04;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6500;
    const gain = ctx.createGain();
    gain.gain.value = 0.12;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start();
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const audio = new AudioEngine();
