// ============================================================
// Turbo Racing — input (keyboard, touch buttons, tilt steering)
// Exposes a single smoothed state the car controller reads:
//   { steer: -1..1, throttle: 0..1, brake: 0..1, nitro: bool }
// ============================================================

export class Input {
  constructor() {
    this.state = { steer: 0, throttle: 0, brake: 0, nitro: false };
    this.keys = new Set();
    this.touch = { left: false, right: false, gas: false, brake: false, nitro: false };
    this.steeringMode = 'buttons'; // 'buttons' | 'tilt'
    this.tiltSteer = 0;
    this.tiltEnabled = false;
    this.onPause = null;   // callback
    this.onCamera = null;  // callback
    this._bindKeyboard();
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      if (e.repeat) return;
      this.keys.add(k);
      if (k === 'p' || k === 'escape') { if (this.onPause) this.onPause(); }
      if (k === 'c') { if (this.onCamera) this.onCamera(); }
      if (k === 'h') { if (this.onHorn) this.onHorn(); }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.touch = { left: false, right: false, gas: false, brake: false, nitro: false };
    });
  }

  // Wire a DOM button to a touch flag. Works with touch + mouse.
  bindButton(el, flag) {
    if (!el) return;
    const on = (e) => { e.preventDefault(); this.touch[flag] = true; el.classList.add('active'); };
    const off = (e) => { e.preventDefault(); this.touch[flag] = false; el.classList.remove('active'); };
    el.addEventListener('touchstart', on, { passive: false });
    el.addEventListener('touchend', off, { passive: false });
    el.addEventListener('touchcancel', off, { passive: false });
    el.addEventListener('mousedown', on);
    el.addEventListener('mouseup', off);
    el.addEventListener('mouseleave', off);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // Tilt steering uses the device orientation (gamma in landscape).
  async enableTilt() {
    if (this.tiltEnabled) return true;
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' &&
          typeof DeviceOrientationEvent.requestPermission === 'function') {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') return false;
      }
      window.addEventListener('deviceorientation', (e) => {
        if (e.gamma === null) return;
        // In landscape, tilting left/right changes beta/gamma depending
        // on orientation; gamma is the reliable axis for most phones.
        const angle = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
        let tilt;
        if (angle === 90) tilt = e.beta;
        else if (angle === -90 || angle === 270) tilt = -e.beta;
        else tilt = e.gamma;
        if (tilt === null || tilt === undefined) return;
        // Balanced tilt steering: small dead zone, full lock at a
        // comfortable ~29 degrees, soft curve in between.
        const dead = 3;
        let v = tilt;
        if (Math.abs(v) < dead) v = 0;
        else v = v - Math.sign(v) * dead;
        const norm = Math.max(-1, Math.min(1, v / 26));
        this.tiltSteer = Math.sign(norm) * Math.pow(Math.abs(norm), 1.2);
      });
      this.tiltEnabled = true;
      return true;
    } catch (err) {
      return false;
    }
  }

  setSteeringMode(mode) {
    this.steeringMode = mode;
    if (mode === 'tilt') this.enableTilt();
  }

  // Called every frame; smooths steering for a nicer feel.
  update(dt) {
    const k = this.keys;
    const keySteer =
      ((k.has('arrowleft') || k.has('a')) ? -1 : 0) +
      ((k.has('arrowright') || k.has('d')) ? 1 : 0);
    const touchSteer = (this.touch.left ? -1 : 0) + (this.touch.right ? 1 : 0);

    let targetSteer = 0;
    if (this.steeringMode === 'tilt' && this.tiltEnabled) targetSteer = this.tiltSteer;
    if (touchSteer !== 0) targetSteer = touchSteer;
    if (keySteer !== 0) targetSteer = keySteer;

    // Fast attack, slightly slower release — feels responsive but smooth.
    // Tilt mode is smoothed more so the car does not twitch.
    const tiltActive = this.steeringMode === 'tilt' && touchSteer === 0 && keySteer === 0;
    const rate = tiltActive ? 6.0 : (targetSteer !== 0 ? 7.5 : 9.5);
    const diff = targetSteer - this.state.steer;
    const step = Math.sign(diff) * Math.min(Math.abs(diff), rate * dt);
    this.state.steer += step;

    this.state.throttle =
      (k.has('arrowup') || k.has('w') || this.touch.gas) ? 1 : 0;
    this.state.brake =
      (k.has('arrowdown') || k.has('s') || k.has(' ') || this.touch.brake) ? 1 : 0;
    this.state.nitro =
      k.has('shift') || this.touch.nitro;

    return this.state;
  }

  reset() {
    this.state = { steer: 0, throttle: 0, brake: 0, nitro: false };
    this.keys.clear();
    this.touch = { left: false, right: false, gas: false, brake: false, nitro: false };
  }
}
