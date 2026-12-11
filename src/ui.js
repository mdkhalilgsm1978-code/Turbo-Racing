// ============================================================
// Turbo Racing — UI layer: menus, car/track selection,
// settings, HUD, pause/finish screens and the update popup.
// ============================================================

import { CARS, TRACKS, GAME_VERSION, getCar, getTrack } from './config.js';
import {
  getSave, addCoins, spendCoins, isCarUnlocked, isTrackUnlocked,
  unlockCar, unlockTrack, selectCar, selectColor, selectTrack,
  getBestLap, updateSettings
} from './save.js';
import { audio } from './audio.js';
import { formatTime } from './game.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(game, input) {
    this.game = game;
    this.input = input;
    this.carIndex = Math.max(0, CARS.findIndex(c => c.id === getSave().selectedCar));
    this.trackIndex = Math.max(0, TRACKS.findIndex(t => t.id === getSave().selectedTrack));
    this.currentMode = 'race';
    this.updateInfo = null;
    this._bindMenu();
    this._bindCarSelect();
    this._bindTrackSelect();
    this._bindSettings();
    this._bindHud();
    this._bindPauseFinish();
    this._bindUpdate();
    this._bindGameCallbacks();
    this.refreshMenu();
  }

  // ---------- Screen helpers ----------
  show(id) {
    for (const s of ['screen-menu', 'screen-car', 'screen-track', 'screen-settings',
                     'screen-pause', 'screen-finish', 'screen-update']) {
      $(s).classList.toggle('hidden', s !== id);
    }
  }
  showHud(on) {
    $('hud').classList.toggle('hidden', !on);
    $('touch-controls').classList.toggle('hidden', !on);
  }
  refreshCoins() {
    const coins = getSave().coins;
    $('menu-coins').textContent = coins;
    $('car-coins').textContent = coins;
    $('track-coins').textContent = coins;
  }
  refreshMenu() {
    this.refreshCoins();
    $('menu-version').textContent = GAME_VERSION;
    $('menu-selected-car').textContent = getCar(getSave().selectedCar).name;
    $('menu-selected-track').textContent = getTrack(getSave().selectedTrack).name;
  }

  showMainMenu() {
    this.showHud(false);
    this.show('screen-menu');
    this.refreshMenu();
    const save = getSave();
    this.game.showShowcase(
      getCar(save.selectedCar), save.selectedColor, getTrack(save.selectedTrack));
    audio.stopEngine();
    audio.startMusic();
  }

  // ---------- Main menu ----------
  _bindMenu() {
    $('btn-play').addEventListener('click', () => { audio.init(); audio.click(); this.startRace('race'); });
    $('btn-timetrial').addEventListener('click', () => { audio.init(); audio.click(); this.startRace('timetrial'); });
    $('btn-car').addEventListener('click', () => {
      audio.init(); audio.click();
      this.carIndex = Math.max(0, CARS.findIndex(c => c.id === getSave().selectedCar));
      this.show('screen-car');
      this.refreshCarSelect();
    });
    $('btn-track').addEventListener('click', () => {
      audio.init(); audio.click();
      this.trackIndex = Math.max(0, TRACKS.findIndex(t => t.id === getSave().selectedTrack));
      this.show('screen-track');
      this.refreshTrackSelect();
    });
    $('btn-settings').addEventListener('click', () => {
      audio.init(); audio.click();
      this.show('screen-settings');
      this.refreshSettings();
    });
    $('btn-quit').addEventListener('click', async () => {
      audio.click();
      try {
        const { App } = await import('@capacitor/app');
        await App.exitApp();
      } catch (e) {
        // In a browser there is nothing to quit; show a hint instead.
        $('btn-quit').textContent = '✕ CLOSE THE TAB TO QUIT';
        setTimeout(() => { $('btn-quit').innerHTML = '✕&nbsp; QUIT'; }, 1800);
      }
    });
  }

  startRace(mode) {
    this.currentMode = mode;
    const save = getSave();
    this.show(null);
    this.showHud(true);
    $('pause-finish').classList.toggle('hidden', mode !== 'timetrial');
    audio.stopMusic();
    this.game.startRace({
      carDef: getCar(save.selectedCar),
      colorIndex: save.selectedColor,
      trackDef: getTrack(save.selectedTrack),
      mode,
      difficulty: save.settings.difficulty,
      input: this.input
    });
  }

  // ---------- Car select ----------
  _bindCarSelect() {
    $('car-prev').addEventListener('click', () => {
      audio.click();
      this.carIndex = (this.carIndex - 1 + CARS.length) % CARS.length;
      this.refreshCarSelect();
    });
    $('car-next').addEventListener('click', () => {
      audio.click();
      this.carIndex = (this.carIndex + 1) % CARS.length;
      this.refreshCarSelect();
    });
    $('car-action').addEventListener('click', () => {
      const car = CARS[this.carIndex];
      if (isCarUnlocked(car.id)) {
        selectCar(car.id);
        audio.click();
        this.refreshCarSelect();
        this.refreshMenu();
      } else if (spendCoins(car.price)) {
        unlockCar(car.id);
        selectCar(car.id);
        audio.coin();
        this.refreshCarSelect();
        this.refreshMenu();
      } else {
        audio.beep(196, 0.22, 'square', 0.14);
        $('car-action').textContent = 'NOT ENOUGH COINS';
        setTimeout(() => this.refreshCarSelect(), 1300);
      }
    });
    $('car-back').addEventListener('click', () => { audio.click(); this.showMainMenu(); });
  }

  refreshCarSelect() {
    const car = CARS[this.carIndex];
    const save = getSave();
    this.refreshCoins();
    $('car-name').textContent = car.name;
    $('car-desc').textContent = car.description;
    $('stat-speed').style.width = `${car.stats.speed * 100}%`;
    $('stat-accel').style.width = `${car.stats.acceleration * 100}%`;
    $('stat-handling').style.width = `${car.stats.handling * 100}%`;

    const colorsEl = $('car-colors');
    colorsEl.innerHTML = '';
    car.colors.forEach((color, i) => {
      const sw = document.createElement('button');
      sw.className = 'color-swatch' +
        (save.selectedCar === car.id && save.selectedColor === i ? ' selected' : '');
      sw.style.background = '#' + color.body.toString(16).padStart(6, '0');
      sw.title = color.name;
      sw.addEventListener('click', () => {
        audio.click();
        if (isCarUnlocked(car.id)) {
          selectCar(car.id, i);
        } else {
          selectColor(i);
        }
        this.game.updateShowcaseCar(car, i);
        this.refreshCarSelect();
      });
      colorsEl.appendChild(sw);
    });

    const action = $('car-action');
    if (!isCarUnlocked(car.id)) {
      action.textContent = `🔒 UNLOCK — 🪙 ${car.price}`;
    } else if (save.selectedCar === car.id) {
      action.textContent = '✓ SELECTED';
    } else {
      action.textContent = 'SELECT';
    }

    // Preview this car in the 3D showcase.
    const colorIdx = save.selectedCar === car.id ? save.selectedColor : 0;
    this.game.updateShowcaseCar(car, colorIdx);
  }

  // ---------- Track select ----------
  _bindTrackSelect() {
    $('track-prev').addEventListener('click', () => {
      audio.click();
      this.trackIndex = (this.trackIndex - 1 + TRACKS.length) % TRACKS.length;
      this.refreshTrackSelect();
    });
    $('track-next').addEventListener('click', () => {
      audio.click();
      this.trackIndex = (this.trackIndex + 1) % TRACKS.length;
      this.refreshTrackSelect();
    });
    $('track-action').addEventListener('click', () => {
      const track = TRACKS[this.trackIndex];
      if (isTrackUnlocked(track.id)) {
        selectTrack(track.id);
        audio.click();
        this.refreshTrackSelect();
        this.refreshMenu();
      } else if (spendCoins(track.price)) {
        unlockTrack(track.id);
        selectTrack(track.id);
        audio.coin();
        this.refreshTrackSelect();
        this.refreshMenu();
      } else {
        audio.beep(196, 0.22, 'square', 0.14);
        $('track-action').textContent = 'NOT ENOUGH COINS';
        setTimeout(() => this.refreshTrackSelect(), 1300);
      }
    });
    $('track-back').addEventListener('click', () => { audio.click(); this.showMainMenu(); });
  }

  refreshTrackSelect() {
    const track = TRACKS[this.trackIndex];
    const save = getSave();
    this.refreshCoins();
    $('track-name').textContent = track.name;
    $('track-desc').textContent = track.description;
    $('track-best').textContent = formatTime(getBestLap(track.id));
    const action = $('track-action');
    if (!isTrackUnlocked(track.id)) {
      action.textContent = `🔒 UNLOCK — 🪙 ${track.price}`;
    } else if (save.selectedTrack === track.id) {
      action.textContent = '✓ SELECTED';
    } else {
      action.textContent = 'SELECT';
    }
    // Preview the track scenery behind the panel.
    if (this.game.trackDef?.id !== track.id) {
      this.game.showShowcase(getCar(save.selectedCar), save.selectedColor, track);
    }
  }

  // ---------- Settings ----------
  _bindSettings() {
    const segmented = (id, key, onChange) => {
      const el = $(id);
      el.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', () => {
          audio.init(); audio.click();
          updateSettings({ [key]: btn.dataset.value });
          this.refreshSettings();
          if (onChange) onChange(btn.dataset.value);
        });
      });
    };
    segmented('setting-graphics', 'graphics', (v) => this.game.setQuality(v));
    segmented('setting-difficulty', 'difficulty');
    segmented('setting-steering', 'steering', (v) => this.input.setSteeringMode(v));

    $('setting-music').addEventListener('input', (e) => {
      const v = e.target.value / 100;
      updateSettings({ musicVolume: v });
      audio.init();
      audio.setMusicVolume(v);
      audio.startMusic();
    });
    $('setting-sfx').addEventListener('input', (e) => {
      const v = e.target.value / 100;
      updateSettings({ sfxVolume: v });
      audio.init();
      audio.setSfxVolume(v);
      audio.click();
    });
    $('settings-back').addEventListener('click', () => { audio.click(); this.showMainMenu(); });
  }

  refreshSettings() {
    const s = getSave().settings;
    const mark = (id, value) => {
      $(id).querySelectorAll('button').forEach(btn => {
        btn.classList.toggle('selected', btn.dataset.value === value);
      });
    };
    mark('setting-graphics', s.graphics);
    mark('setting-difficulty', s.difficulty);
    mark('setting-steering', s.steering);
    $('setting-music').value = Math.round(s.musicVolume * 100);
    $('setting-sfx').value = Math.round(s.sfxVolume * 100);
  }

  // ---------- HUD ----------
  _bindHud() {
    this.input.bindButton($('touch-left'), 'left');
    this.input.bindButton($('touch-right'), 'right');
    this.input.bindButton($('touch-gas'), 'gas');
    this.input.bindButton($('touch-brake'), 'brake');
    this.input.bindButton($('touch-nitro'), 'nitro');
    $('btn-camera').addEventListener('click', () => { audio.click(); this.game.toggleCamera(); });
    $('btn-pause').addEventListener('click', () => this.openPause());
    this.input.onPause = () => {
      if (this.game.mode === 'racing' || this.game.mode === 'countdown') this.openPause();
      else if (this.game.mode === 'paused') this.closePause();
    };
    this.input.onCamera = () => {
      if (this.game.mode === 'racing') this.game.toggleCamera();
    };
    this.minimapCtx = $('minimap').getContext('2d');
  }

  openPause() {
    if (this.game.mode !== 'racing' && this.game.mode !== 'countdown') return;
    audio.click();
    this.game.pause();
    this.show('screen-pause');
  }
  closePause() {
    audio.click();
    this.show(null);
    this.game.resume();
  }

  updateHud() {
    if (this.game.mode === 'menu') return;
    const hud = this.game.getHudState();
    if (!hud) return;
    $('hud-speed').textContent = hud.speedKmh;
    $('hud-lap').textContent = hud.mode === 'timetrial'
      ? `LAP ${this.game.player.lap}`
      : `LAP ${hud.lap}/${hud.totalLaps}`;
    $('hud-position').textContent = hud.mode === 'timetrial'
      ? '⏱ TT'
      : `${hud.position}/${hud.totalCars}`;
    $('hud-time').textContent = formatTime(hud.raceTime);
    $('hud-lap-time').textContent = `Lap ${formatTime(hud.lapTime)}`;
    $('hud-best').textContent = `Best ${formatTime(hud.trackBestLap)}`;
    const fill = $('nitro-fill');
    fill.style.width = `${hud.nitro}%`;
    fill.classList.toggle('active', hud.nitroActive);
    const mm = $('minimap');
    this.game.drawMinimap(this.minimapCtx, mm.width, mm.height);
  }

  // ---------- Pause / finish ----------
  _bindPauseFinish() {
    $('pause-resume').addEventListener('click', () => this.closePause());
    $('pause-restart').addEventListener('click', () => {
      audio.click();
      this.show(null);
      this.game.restartRace();
    });
    $('pause-finish').addEventListener('click', () => {
      audio.click();
      this.show(null);
      this.game.finishTimeTrial();
    });
    $('pause-menu').addEventListener('click', () => {
      audio.click();
      this.game.quitToMenu();
      this.showMainMenu();
    });

    $('finish-restart').addEventListener('click', () => {
      audio.click();
      this.show(null);
      this.showHud(true);
      this.game.restartRace();
    });
    $('finish-menu').addEventListener('click', () => {
      audio.click();
      this.game.quitToMenu();
      this.showMainMenu();
    });
    $('finish-next').addEventListener('click', () => {
      audio.click();
      // Advance to the next unlocked track (wrapping around).
      const save = getSave();
      let idx = TRACKS.findIndex(t => t.id === save.selectedTrack);
      for (let i = 0; i < TRACKS.length; i++) {
        idx = (idx + 1) % TRACKS.length;
        if (isTrackUnlocked(TRACKS[idx].id)) break;
      }
      selectTrack(TRACKS[idx].id);
      this.startRace(this.currentMode);
    });
  }

  showFinish(results) {
    addCoins(results.coins);
    audio.coin();
    const ordinals = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
    if (results.mode === 'timetrial') {
      $('finish-title').textContent = '⏱ Time Trial Complete';
    } else if (results.position === 1) {
      $('finish-title').textContent = '🏆 1st Place!';
    } else {
      $('finish-title').textContent = `🏁 ${ordinals[results.position - 1]} Place`;
    }
    $('finish-time').textContent = formatTime(results.totalTime);
    $('finish-best').textContent = formatTime(results.bestLap);
    $('finish-coins').textContent = `🪙 ${results.coins}`;
    const list = $('finish-standings');
    list.innerHTML = '';
    results.standings.forEach((entry, i) => {
      const li = document.createElement('li');
      if (entry.isPlayer) li.className = 'me';
      const left = document.createElement('span');
      left.textContent = `${i + 1}. ${entry.name}`;
      const right = document.createElement('span');
      right.textContent = entry.finished ? formatTime(entry.time) : '—';
      li.append(left, right);
      list.appendChild(li);
    });
    $('finish-standings').classList.toggle('hidden', results.mode === 'timetrial');
    this.showHud(false);
    this.show('screen-finish');
    this.refreshCoins();
  }

  // ---------- Update popup ----------
  _bindUpdate() {
    $('update-download').addEventListener('click', () => {
      audio.click();
      if (this.updateInfo) window.open(this.updateInfo.downloadUrl, '_system');
      this.showMainMenu();
    });
    $('update-later').addEventListener('click', () => {
      audio.click();
      this.showMainMenu();
    });
  }

  showUpdate(info) {
    this.updateInfo = info;
    $('update-version').textContent = info.version;
    $('update-notes').textContent = info.notes || 'Bug fixes and improvements.';
    this.show('screen-update');
  }

  // ---------- Game callbacks ----------
  _bindGameCallbacks() {
    this.game.onCountdown = (value) => {
      const el = $('countdown');
      el.textContent = value === 'GO' ? 'GO!' : value;
      el.classList.remove('hidden');
      // Restart the pop animation.
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
      if (value === 'GO') {
        setTimeout(() => el.classList.add('hidden'), 850);
      }
    };
    this.game.onLap = (lap, lapTime, isRecord) => {
      const banner = $('lap-banner');
      const total = this.game.totalLaps;
      if (this.game.raceMode === 'race' && lap === total) {
        banner.textContent = '🏁 FINAL LAP!';
      } else if (isRecord) {
        banner.textContent = `⭐ New best lap ${formatTime(lapTime)}`;
      } else {
        banner.textContent = `Lap ${formatTime(lapTime)}`;
      }
      banner.classList.remove('hidden');
      clearTimeout(this._lapBannerTimer);
      this._lapBannerTimer = setTimeout(() => banner.classList.add('hidden'), 2600);
    };
    this.game.onWrongWay = (on) => {
      $('wrong-way').classList.toggle('hidden', !on);
    };
    this.game.onFinish = (results) => this.showFinish(results);
  }
}
