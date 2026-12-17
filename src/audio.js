// ============================================================
// Golden Village — sound engine (Web Audio API, no audio files)
// Old-engine rumble, wooden button thuds, bulb horn, coin
// ching, birds + river + wind ambience, and a gentle acoustic
// village music loop (flute + plucked strings + soft tabla).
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
    this.silenceReasons = new Set(); // 'ad' | 'hidden' — music/SFX must never play over a video ad or in background
    this.musicWanted = false;
    this.musicTheme = null;
  }

  // Must be called from a user gesture (tap/click) at least once.
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && this.silenceReasons.size === 0) this.ctx.resume();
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

  // Silence EVERYTHING (music timer ticks skipped + AudioContext suspended,
  // which also freezes engine/sfx/ambience) for a reason: 'ad' or 'hidden'.
  // Resumes only when all reasons clear, and only music that was wanted.
  silence(reason) {
    this.silenceReasons.add(reason);
    if (this.ctx && this.ctx.state === 'running') { try { this.ctx.suspend(); } catch (e) {} }
  }
  unsilence(reason) {
    this.silenceReasons.delete(reason);
    if (this.silenceReasons.size > 0) return;
    if (this.ctx && this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} }
    if (this.musicWanted && !this.musicTimer && this.ctx) this._startMusicNow(this.musicTheme || 'menu');
  }
  silenceForAd() { this.silence('ad'); }
  resumeAfterAd() { this.unsilence('ad'); }
  get silenced() { return this.silenceReasons.size > 0; }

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
    const base = 40 + rpm01 * 150; // old engine, low rumble
    this.engineNodes.osc1.frequency.setTargetAtTime(base, t, 0.05);
    this.engineNodes.osc2.frequency.setTargetAtTime(base * 0.5 + 3, t, 0.05);
    this.engineNodes.filter.frequency.setTargetAtTime(300 + rpm01 * 1500 + throttle * 400, t, 0.06);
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

  // Wooden signboard button thud.
  click() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(82, t + 0.09);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.13);
    this.beep(620, 0.03, 'triangle', 0.05);
  }

  // Old-car bulb horn: "poo-poo!" (two warm honks).
  horn() {
    if (!this.ctx) return;
    const honk = (delay) => setTimeout(() => {
      this.beep(392, 0.16, 'sawtooth', 0.10);
      this.beep(494, 0.16, 'sawtooth', 0.08);
      this.beep(784, 0.14, 'triangle', 0.06);
    }, delay);
    honk(0);
    honk(210);
  }

  // Coin ding — pitch climbs with the combo tier.
  coin(comboTier = 0) {
    if (!this.ctx) return;
    const base = 1568 + comboTier * 180;
    this.beep(base, 0.09, 'sine', 0.14);
    this.beep(base * 2.76, 0.06, 'sine', 0.05);
    setTimeout(() => this.beep(base * 1.335, 0.16, 'sine', 0.13), 55);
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

  // ---------- Village ambience: river, wind, birds ----------
  startAmbience() {
    if (!this.ctx || this.ambienceNodes) return;
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      // Pinkish noise for water/wind
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const makeLoop = (type, freq, gainValue, lfoRate, lfoDepth) => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.value = gainValue;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = lfoRate;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = lfoDepth;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      src.start();
      lfo.start();
      return { src, lfo };
    };
    const river = makeLoop('lowpass', 520, 0.05, 0.23, 0.018);
    const wind = makeLoop('bandpass', 900, 0.022, 0.11, 0.014);
    // Random bird chirps
    const chirp = () => {
      if (!this.ambienceNodes) return;
      const base = 2400 + Math.random() * 1600;
      const notes = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < notes; i++) {
        setTimeout(() => {
          if (!this.ctx) return;
          const t = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(base, t);
          osc.frequency.exponentialRampToValueAtTime(base * (1.25 + Math.random() * 0.3), t + 0.07);
          osc.frequency.exponentialRampToValueAtTime(base * 0.92, t + 0.14);
          const gain = this.ctx.createGain();
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.exponentialRampToValueAtTime(0.045, t + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
          osc.connect(gain);
          gain.connect(this.musicGain);
          osc.start(t);
          osc.stop(t + 0.18);
        }, i * 170);
      }
      this.ambienceNodes.birdTimer = setTimeout(chirp, 2600 + Math.random() * 5200);
    };
    this.ambienceNodes = { river, wind, birdTimer: setTimeout(chirp, 900) };
  }

  stopAmbience() {
    if (!this.ambienceNodes) return;
    clearTimeout(this.ambienceNodes.birdTimer);
    for (const node of [this.ambienceNodes.river, this.ambienceNodes.wind]) {
      try { node.src.stop(); node.lfo.stop(); } catch (e) {}
    }
    this.ambienceNodes = null;
  }

  // ---------- Procedural village music ----------
  // Gentle acoustic loop: bansuri-like flute melody over plucked
  // dotara strings and a soft tabla pulse. Pentatonic, calm.
  // Themes shift root/tempo: menu / city / desert / snow.
  startMusic(theme = 'menu') {
    this.musicWanted = true;
    this.musicTheme = theme;
    if (!this.ctx || this.silenced) return; // starts on unsilence()
    this._startMusicNow(theme);
  }
  _startMusicNow(theme = 'menu') {
    if (!this.ctx || this.silenced) return;
    this.startAmbience();
    if (this.musicTimer && this.musicTheme === theme) return;
    this._stopMusicTimer();
    this.musicTheme = theme;
    const themes = {
      menu:   { root: 220.0, stepMs: 340 },  // A3, relaxed
      city:   { root: 220.0, stepMs: 280 },  // Shonar Gram
      desert: { root: 196.0, stepMs: 300 },  // Nodir Char, G3
      snow:   { root: 261.63, stepMs: 360 }  // Sheet er Gram, C4
    };
    const cfg = themes[theme] || themes.menu;
    const r = cfg.root;
    // Pentatonic scale ratios
    const scale = [1, 1.125, 1.335, 1.5, 1.782, 2, 2.25, 2.67];
    const melody = [4, 3, 2, 3, 4, 4, 5, 4, 3, 2, 1, 2, 3, 2, 1, 0,
                    4, 3, 2, 3, 4, 5, 6, 5, 4, 3, 2, 3, 2, 1, 2, -1];
    const pluck = [0, -1, 2, -1, 0, -1, 3, -1, 0, -1, 2, -1, 1, -1, 2, -1];
    this.musicStep = 0;
    const tick = () => {
      if (!this.ctx || this.silenced) return; // never schedule notes over an ad / in background
      const step = this.musicStep % 32;
      const bar = Math.floor(this.musicStep / 32) % 2;
      const shift = bar === 1 ? 1.125 : 1;
      const note = melody[step];
      if (note >= 0 && step % 2 === 0) {
        this.playFlute(r * scale[note] * shift, cfg.stepMs * 1.9 / 1000, 0.16);
      }
      const p = pluck[step % 16];
      if (p >= 0) {
        this.playNote(r * 0.5 * scale[p] * shift, 0.34, 'triangle', 0.34, this.musicGain);
        this.playNote(r * scale[p] * shift, 0.2, 'triangle', 0.1, this.musicGain);
      }
      if (step % 8 === 0 || step % 8 === 6) this.playTabla(step % 8 === 0);
      this.musicStep++;
    };
    tick();
    this.musicTimer = setInterval(tick, cfg.stepMs);
  }

  playFlute(freq, duration, volume) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const vibrato = ctx.createOscillator();
    vibrato.frequency.value = 5.2;
    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(0, t);
    vibGain.gain.linearRampToValueAtTime(freq * 0.006, t + duration * 0.5);
    vibrato.connect(vibGain);
    vibGain.connect(osc.frequency);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.07);
    gain.gain.setValueAtTime(volume, t + duration * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(t);
    vibrato.start(t);
    osc.stop(t + duration + 0.03);
    vibrato.stop(t + duration + 0.03);
  }

  playTabla(deep) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(deep ? 150 : 320, t);
    osc.frequency.exponentialRampToValueAtTime(deep ? 82 : 210, t + 0.12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(deep ? 0.3 : 0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + 0.18);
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
    this.musicWanted = false;
    this._stopMusicTimer();
  }
  _stopMusicTimer() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const audio = new AudioEngine();
