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

  // Coin ding — pitch climbs with the combo tier.
  coin(comboTier = 0) {
    if (!this.ctx) return;
    const base = 1180 + comboTier * 220;
    this.beep(base, 0.08, 'triangle', 0.13);
    setTimeout(() => this.beep(base * 1.335, 0.13, 'triangle', 0.13), 60);
  }

  gem() {
    if (!this.ctx) return;
    [1568, 2093, 2637].forEach((f, i) =>
      setTimeout(() => this.beep(f, 0.16, 'sine', 0.14), i * 70));
  }

  // Star award chime; index 0,1,2 rises in pitch.
  star(index = 0) {
    if (!this.ctx) return;
    const base = 880 * Math.pow(1.26, index);
    this.beep(base, 0.22, 'triangle', 0.18);
    setTimeout(() => this.beep(base * 1.5, 0.3, 'triangle', 0.16), 110);
  }

  whoosh() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const dur = 0.32;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    const t = ctx.currentTime;
    filter.frequency.setValueAtTime(420, t);
    filter.frequency.exponentialRampToValueAtTime(2600, t + dur * 0.7);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + dur * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start();
  }

  levelUp() {
    if (!this.ctx) return;
    [523, 659, 784, 1047].forEach((f, i) =>
      setTimeout(() => this.beep(f, 0.24, 'triangle', 0.17), i * 115));
  }

  purchase() {
    if (!this.ctx) return;
    this.beep(988, 0.1, 'triangle', 0.15);
    setTimeout(() => this.beep(1319, 0.18, 'triangle', 0.15), 85);
  }

  error() {
    this.beep(196, 0.2, 'square', 0.12);
  }

  spinTick() {
    this.beep(1500, 0.03, 'square', 0.05);
  }

  spinWin() {
    if (!this.ctx) return;
    [784, 988, 1175, 1568].forEach((f, i) =>
      setTimeout(() => this.beep(f, 0.2, 'triangle', 0.16), i * 95));
  }

  achievement() {
    if (!this.ctx) return;
    [659, 880, 1109].forEach((f, i) =>
      setTimeout(() => this.beep(f, 0.2, 'sine', 0.16), i * 100));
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
  // Driving bass + arpeggio, generated live. Theme shifts the
  // root note and tempo per world: menu / city / desert / snow.
  startMusic(theme = 'menu') {
    if (!this.ctx) return;
    if (this.musicTimer && this.musicTheme === theme) return;
    this.stopMusic();
    this.musicTheme = theme;
    const themes = {
      menu:   { root: 55.0,  stepMs: 230 },  // A1, relaxed
      city:   { root: 55.0,  stepMs: 200 },  // A1, driving
      desert: { root: 49.0,  stepMs: 214 },  // G1, groovy
      snow:   { root: 65.41, stepMs: 238 }   // C2, calm
    };
    const cfg = themes[theme] || themes.menu;
    const r = cfg.root;
    const bassLine = [1, 1, 1.189, 1, 0.891, 0.891, 1.059, 1.335].map(m => r * m);
    const arpNotes = [4, 4.756, 5.993, 8, 5.993, 4.756, 7.127, 5.993].map(m => r * m);
    this.musicStep = 0;
    const tick = () => {
      if (!this.ctx) return;
      const step = this.musicStep % 16;
      const bar = Math.floor(this.musicStep / 16) % 4;
      const roots = [1, 1, 0.891, 1.122];
      this.playNote(bassLine[step % 8] * roots[bar], 0.2, 'triangle', 0.5, this.musicGain);
      if (step % 2 === 0) {
        this.playNote(arpNotes[(step / 2) % 8] * roots[bar], 0.16, 'square', 0.1, this.musicGain);
      }
      if (step % 2 === 1) this.playHat();
      this.musicStep++;
    };
    tick();
    this.musicTimer = setInterval(tick, cfg.stepMs);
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
