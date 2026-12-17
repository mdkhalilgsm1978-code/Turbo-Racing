// ============================================================
// Turbo Racing v2 — neon GSAP UI: splash, menu, level map,
// garage (upgrades/customization), shop (spin wheel +
// achievements), pre-race, HUD, pause, finish, settings.
// ============================================================

import gsap from 'gsap';
import {
  CARS, LEVELS, WORLDS, GAME_VERSION, getCar, getLevel, getWorld,
  applyUpgrades, statBars, statNumbers, upgradeCost,
  UPGRADE_STATS, UPGRADE_MAX, PAINTS, RIMS, NEONS, SPOILERS,
  ACHIEVEMENTS, SPIN_PRIZES, xpForNextLevel, levelTargetTime
} from './config.js';
import {
  getSave, spendCoins, addCoins, addGems, ownsCar, unlockCar, selectCar,
  getUpgrades, buyUpgrade, getCustomization, setCustomization,
  ownsCustom, unlockCustom, getStars, totalStars, isLevelUnlocked,
  getBestLap, metricValue, claimAchievement, canSpinToday, markSpinDone,
  updateSettings, resetProgress, getProfile, setProfileName, setProfileAvatar
} from './save.js';
import { audio } from './audio.js';
import { t, setLanguage } from './i18n.js';
import { formatTime } from './game.js';
import { adsOnScreen, adsHideBanner, onAdsChange, rewardedReady, showRewarded, noteRaceFinished, maybeShowInterstitial, adsStatus } from './ads.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const SCREENS = ['menu', 'levels', 'garage', 'shop', 'prerace', 'settings'];
const ACH_ICONS = {
  coinsCollected: '🪙', gemsCollected: '💎', racesWon: '🏆', racesFinished: '🏁',
  bossWins: '👑', starsTotal: '⭐', carsOwned: '🏎️', upgradesBought: '🔧',
  maxedCars: '🚀', bestComboTier: '🔥', distanceKm: '🛣️'
};

export class UI {
  constructor(game, input) {
    this.game = game;
    this.input = input;
    this.screen = 'splash';
    this.garageCarIndex = Math.max(0, CARS.findIndex(c => c.id === getSave().selectedCar));
    this.garageTab = 'upgrade';
    this.preraceLevel = getLevel(Math.min(30, getSave().unlockedLevel));
    this.preraceMode = 'race';
    this.spinning = false;
    this.wheelRotation = 0;
    this.displayedCoins = getSave().coins;
    this.displayedGems = getSave().gems;
    this._popupQueue = [];
    this._popupOpen = false;
    this._claimableCount = this._countClaimable();
    this._hudFrame = 0;

    $('menu-version').textContent = GAME_VERSION;
    this._bindMenu();
    this._bindGarage();
    this._bindShop();
    this._bindPrerace();
    this._bindSettings();
    this._bindHud();
    this._bindPauseFinish();
    this._bindGameCallbacks();
    this._bindButtonFx();
  }

  // ----------------------------------------------------------
  // Generic helpers
  // ----------------------------------------------------------
  _bindButtonFx() {
    document.addEventListener('pointerdown', (e) => {
      const btn = e.target.closest('button');
      if (btn && !btn.disabled) {
        audio.init();
        gsap.fromTo(btn, { scale: 0.94 }, { scale: 1, duration: 0.28, ease: 'elastic.out(1, 0.55)' });
      }
    });
  }

  toast(message) {
    const el = $('toast');
    el.textContent = message;
    el.classList.remove('hidden');
    gsap.killTweensOf(el);
    gsap.fromTo(el, { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.32, ease: 'back.out(2)' });
    gsap.to(el, { opacity: 0, y: 14, delay: 2.3, duration: 0.35, onComplete: () => el.classList.add('hidden') });
  }

  showPopup({ title, body, primary, secondary }) {
    this._popupQueue.push({ title, body, primary, secondary });
    this._nextPopup();
  }
  _nextPopup() {
    if (this._popupOpen || !this._popupQueue.length) return;
    const p = this._popupQueue.shift();
    this._popupOpen = true;
    $('popup-title').textContent = p.title;
    $('popup-body').innerHTML = p.body;
    const prim = $('popup-primary');
    const sec = $('popup-secondary');
    prim.textContent = p.primary.label;
    prim.onclick = () => { this._closePopup(); if (p.primary.fn) p.primary.fn(); };
    if (p.secondary) {
      sec.textContent = p.secondary.label;
      sec.classList.remove('hidden');
      sec.onclick = () => { this._closePopup(); if (p.secondary.fn) p.secondary.fn(); };
    } else {
      sec.classList.add('hidden');
    }
    $('popup-layer').classList.remove('hidden');
    gsap.fromTo('#popup-card',
      { scale: 0.7, y: 40, opacity: 0 },
      { scale: 1, y: 0, opacity: 1, duration: 0.45, ease: 'back.out(1.7)' });
  }
  _closePopup() {
    gsap.to('#popup-card', {
      scale: 0.85, opacity: 0, duration: 0.2, ease: 'power2.in',
      onComplete: () => {
        $('popup-layer').classList.add('hidden');
        this._popupOpen = false;
        this._nextPopup();
      }
    });
  }

  showUpdate(info) {
    this.showPopup({
      title: '🎉 UPDATE AVAILABLE',
      body: `Version <strong>${info.version}</strong> is ready to download.` +
        (info.notes ? `<div class="update-notes">${info.notes.replace(/</g, '&lt;')}</div>` : ''),
      primary: { label: '⬇ DOWNLOAD UPDATE', fn: () => window.open(info.downloadUrl, '_blank') },
      secondary: { label: 'LATER' }
    });
  }

  _countClaimable() {
    const save = getSave();
    return ACHIEVEMENTS.filter(a =>
      !save.achievementsClaimed.includes(a.id) && metricValue(a.metric) >= a.target).length;
  }

  refreshTopBar() {
    const save = getSave();
    const coinObj = { v: this.displayedCoins };
    gsap.to(coinObj, {
      v: save.coins, duration: 0.7, ease: 'power2.out',
      onUpdate: () => { $('top-coins').textContent = fmt(coinObj.v); },
      onComplete: () => { this.displayedCoins = save.coins; }
    });
    const gemObj = { v: this.displayedGems };
    gsap.to(gemObj, {
      v: save.gems, duration: 0.7, ease: 'power2.out',
      onUpdate: () => { $('top-gems').textContent = fmt(gemObj.v); },
      onComplete: () => { this.displayedGems = save.gems; }
    });
    $('player-level').textContent = save.playerLevel;
    document.querySelector('.player-name').textContent =
      (save.profile.name || 'Player').toUpperCase();
    document.querySelector('.avatar-face').textContent = save.profile.avatar || '🏁';
    const xpNeeded = xpForNextLevel(save.playerLevel);
    const frac = save.playerLevel >= 50 ? 1 : Math.min(1, save.xp / xpNeeded);
    gsap.to('#xp-fill', { width: `${frac * 100}%`, duration: 0.7, ease: 'power2.out' });
    gsap.to('#xp-ring', { strokeDashoffset: 119.4 * (1 - frac), duration: 0.7, ease: 'power2.out' });

    const claimable = this._countClaimable();
    $('ach-badge').classList.toggle('hidden', claimable === 0);
    if (claimable > this._claimableCount && this.screen !== 'shop') {
      this.toast('🏆 Achievement reward ready to claim!');
      audio.achievement();
    }
    this._claimableCount = claimable;
  }

  showScreen(name) {
    this.screen = name;
    for (const s of SCREENS) $(`screen-${s}`).classList.toggle('hidden', s !== name);
    $('topbar').classList.toggle('hidden', !SCREENS.includes(name));
    $('hud').classList.add('hidden');
    $('touch-controls').classList.add('hidden');
    $('screen-pause').classList.add('hidden');
    $('screen-finish').classList.add('hidden');
    $('speed-lines').classList.add('hidden');
    this.refreshTopBar();
    adsOnScreen(name);
    audio.whoosh();
    const el = $(`screen-${name}`);
    gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.32, ease: 'power2.out' });
  }

  // ----------------------------------------------------------
  // Splash
  // ----------------------------------------------------------
  splash() {
    const tips = [
      '🪙 Collect coins in a chain to build your combo multiplier!',
      '💎 Blue gems hide on the outside of sharp corners.',
      '🏁 Finish a race to unlock the next level.',
      '🚗 Upgrade your car in the garage to beat the bosses.',
      '🎡 Come back daily for a free spin in the shop!',
      '📯 Tap the horn button — poo-poo!'
    ];
    $('splash-tip').textContent = tips[Math.floor(Math.random() * tips.length)];
    const tl = gsap.timeline();
    tl.from('.logo-turbo', { x: -140, opacity: 0, duration: 0.55, ease: 'power3.out' })
      .from('.logo-racing', { x: 140, opacity: 0, duration: 0.55, ease: 'power3.out' }, '-=0.35')
      .to('.logo-sweep', { left: '110%', duration: 0.8, ease: 'power2.inOut' }, '-=0.15')
      .to('#splash-bar', { width: '100%', duration: 1.25, ease: 'power2.inOut' }, '-=0.55')
      .to('.splash-car', { left: '100%', duration: 1.25, ease: 'power2.inOut' }, '<')
      .to('#splash', {
        opacity: 0, duration: 0.45, delay: 0.15,
        onStart: () => this.showMainMenu(),
        onComplete: () => $('splash').classList.add('hidden')
      });
  }

  // ----------------------------------------------------------
  // Main menu
  // ----------------------------------------------------------
  _bindMenu() {
    $('btn-play').onclick = () => {
      audio.click();
      const save = getSave();
      let target = Math.min(30, save.unlockedLevel);
      for (let id = 1; id <= Math.min(30, save.unlockedLevel); id++) {
        if (getStars(id) === 0) { target = id; break; }
      }
      this.openPrerace(getLevel(target));
    };
    $('btn-levels').onclick = () => { audio.click(); this.openLevels(); };
    $('btn-garage').onclick = () => { audio.click(); this.openGarage(); };
    $('btn-shop').onclick = () => { audio.click(); this.openShop(); };
    const freeCoins = async (btn) => { if (!rewardedReady()) { this.toast('🎬 Ad loading… try again in a moment'); return; }
      btn.disabled = true; const done = await showRewarded(false);
      if (done) { addCoins(100); this.toast('🎬 +🪙 100 coins! Watch again for more'); this.refreshTopBar(); }
      else this.toast('Ad not completed — no coins');
      this._refreshFreeCoins(); };
    ['btn-free-coins','btn-free-coins-shop'].forEach(id=>{ const b=$(id); if(b) b.onclick=()=>{audio.click(); freeCoins(b);}; });
    onAdsChange(()=>this._refreshFreeCoins()); this._refreshFreeCoins();
    $('btn-settings').onclick = () => { audio.click(); this.openSettings(); };
    $('btn-achievements').onclick = () => { audio.click(); this.openShop(); };
    document.querySelector('.player-chip').style.cursor = 'pointer';
    document.querySelector('.player-chip').onclick = () => { audio.click(); this.openProfile(); };
    document.querySelectorAll('[data-back]').forEach(btn => {
      btn.onclick = () => {
        audio.click();
        if (btn.dataset.back === 'levels') this.openLevels();
        else this.showMainMenu();
      };
    });
  }

  _refreshFreeCoins() { const ready = rewardedReady();
    [['btn-free-coins','🎬 FREE COINS +🪙100'],['btn-free-coins-shop','WATCH AD +🪙100']].forEach(([id,label])=>{ const b=$(id); if(!b)return; b.disabled=!ready; b.textContent=ready?label:label+' (ad loading…)'; }); }
  showMainMenu() {
    const save = getSave();
    const car = getCar(save.selectedCar);
    this.game.showShowcase(car, getCustomization(car.id), 'menu');
    this.game.setShowcaseView('menu');
    $('menu-selection').innerHTML =
      `🚗 <strong>${car.name}</strong> &nbsp;·&nbsp; ⭐ ${totalStars()}/90 &nbsp;·&nbsp; ${t('level')} ${Math.min(30, save.unlockedLevel)}`;
    this.showScreen('menu');
    gsap.killTweensOf('#btn-play');
    gsap.set('#btn-play', { scale: 1, opacity: 1, x: 0 });
    gsap.fromTo('.menu-buttons .btn',
      { x: -70, opacity: 0 },
      { x: 0, opacity: 1, duration: 0.45, stagger: 0.07, ease: 'back.out(1.6)',
        onComplete: () => gsap.to('#btn-play',
          { scale: 1.045, duration: 0.75, yoyo: true, repeat: -1, ease: 'sine.inOut' }) });
    gsap.fromTo('.game-title', { y: -36, opacity: 0 }, { y: 0, opacity: 1, duration: 0.55, ease: 'power3.out' });
    if (audio.ctx) audio.startMusic('menu');
    if (this.onMenuShown) this.onMenuShown();
  }

  // ----------------------------------------------------------
  // Player profile
  // ----------------------------------------------------------
  openProfile() {
    const save = getSave();
    const profile = getProfile();
    const avatars = ['🏁', '🏎️', '🚗', '👨', '🧑‍✈️', '🦸', '🐯', '🦁', '🐼', '🚀', '⚽', '🎮'];
    const avatarGrid = avatars.map(a =>
      `<button class="profile-avatar ${a === profile.avatar ? 'selected' : ''}" data-avatar="${a}">${a}</button>`
    ).join('');
    this.showPopup({
      title: t('profile'),
      body: `
        <div class="profile-stats">
          <div><span>${t('playerLevel')}</span><strong>${save.playerLevel}</strong></div>
          <div><span>${t('stars')}</span><strong>⭐ ${totalStars()}/90</strong></div>
          <div><span>${t('racesFinished')}</span><strong>${save.stats.racesFinished}</strong></div>
          <div><span>${t('racesWon')}</span><strong>🏆 ${save.stats.racesWon}</strong></div>
          <div><span>${t('distanceDriven')}</span><strong>${save.stats.distanceKm.toFixed(1)} km</strong></div>
          <div><span>${t('coinsCollected')}</span><strong>🪙 ${fmt(save.stats.coinsCollected)}</strong></div>
        </div>
        <label class="profile-label">${t('yourName')}</label>
        <input id="profile-name-input" class="profile-input" type="text" maxlength="16"
               value="${profile.name.replace(/"/g, '&quot;')}" placeholder="Enter your name" />
        <label class="profile-label">${t('chooseAvatar')}</label>
        <div class="profile-avatars">${avatarGrid}</div>`,
      primary: {
        label: t('saveProfile'),
        fn: () => {
          const input = document.getElementById('profile-name-input');
          if (input) setProfileName(input.value);
          const selected = document.querySelector('.profile-avatar.selected');
          if (selected) setProfileAvatar(selected.dataset.avatar);
          audio.purchase();
          this.toast(`👤 Profile saved — hello, ${getProfile().name}!`);
          this.refreshTopBar();
        }
      },
      secondary: { label: t('cancel') }
    });
    // Avatar picker wiring (popup DOM exists right after showPopup
    // when the queue is empty; retry briefly if queued).
    const wire = () => {
      const buttons = document.querySelectorAll('.profile-avatar');
      if (!buttons.length) { setTimeout(wire, 120); return; }
      buttons.forEach(btn => {
        btn.onclick = () => {
          buttons.forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
          audio.click();
        };
      });
    };
    wire();
  }

  // ----------------------------------------------------------
  // Level map
  // ----------------------------------------------------------
  openLevels() {
    this.showScreen('levels');
    $('levels-stars').textContent = totalStars();
    this._buildLevelMap();
    const current = document.querySelector('.level-node.current');
    if (current) {
      const scroller = $('level-map-scroll');
      scroller.scrollTop = Math.max(0, current.offsetTop - scroller.clientHeight * 0.45);
    }
    gsap.fromTo('.level-node',
      { scale: 0, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.4, stagger: { each: 0.018, from: 'start' }, ease: 'back.out(2.2)', clearProps: 'scale' });
  }

  _buildLevelMap() {
    const map = $('level-map');
    map.innerHTML = '';
    const save = getSave();
    const rowH = 116;
    const bannerH = 74;
    const positions = [];
    let y = 10;

    WORLDS.forEach((world, wi) => {
      const banner = document.createElement('div');
      banner.className = `world-banner ${world.id}`;
      banner.textContent = { city: '🌆 NEON CITY', desert: '🏜️ DESERT DUNES', snow: '🏔️ SNOWY MOUNTAIN' }[world.id];
      banner.style.marginTop = `${wi === 0 ? 6 : 30}px`;
      map.appendChild(banner);
      y += bannerH;
      for (let i = 0; i < 10; i++) {
        const level = LEVELS[wi * 10 + i];
        const xPct = 50 + Math.sin(i * 1.15 + wi * 0.7) * 31;
        positions.push({ level, xPct, y: y + rowH / 2 });
        y += rowH;
      }
    });
    map.style.height = `${y + 30}px`;

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'map-road');
    svg.setAttribute('viewBox', `0 0 680 ${y + 30}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.style.width = '100%';
    svg.style.height = `${y + 30}px`;
    const pts = positions.map(p => `${(p.xPct / 100) * 680},${p.y}`);
    const road = document.createElementNS(svgNS, 'path');
    road.setAttribute('d', `M ${pts.join(' L ')}`);
    road.setAttribute('fill', 'none');
    road.setAttribute('stroke', 'rgba(24,36,74,0.95)');
    road.setAttribute('stroke-width', '30');
    road.setAttribute('stroke-linecap', 'round');
    road.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(road);
    const dashes = document.createElementNS(svgNS, 'path');
    dashes.setAttribute('d', `M ${pts.join(' L ')}`);
    dashes.setAttribute('fill', 'none');
    dashes.setAttribute('stroke', 'rgba(255,214,10,0.75)');
    dashes.setAttribute('stroke-width', '3.5');
    dashes.setAttribute('stroke-dasharray', '14 16');
    dashes.setAttribute('stroke-linecap', 'round');
    svg.appendChild(dashes);
    map.appendChild(svg);

    for (const { level, xPct, y: nodeY } of positions) {
      const unlocked = isLevelUnlocked(level.id);
      const stars = getStars(level.id);
      const isCurrent = level.id === Math.min(30, save.unlockedLevel) && stars === 0;
      const node = document.createElement('button');
      node.className = 'level-node' +
        (unlocked ? '' : ' locked') +
        (level.boss ? ' boss' : '') +
        (isCurrent ? ' current' : '');
      node.style.left = `${xPct}%`;
      node.style.top = `${nodeY}px`;
      const starHtml = [0, 1, 2].map(i =>
        `<span class="${i < stars ? '' : 'off'}">★</span>`).join('');
      const tags = [
        level.boss ? '👑 BOSS' : '',
        level.night ? '🌙' : '',
        level.weather === 'rain' ? '🌧️' : level.weather === 'sandstorm' ? '💨' : level.weather === 'snow' ? '❄️' : '',
        level.reverse ? '↩️' : ''
      ].filter(Boolean).join(' ');
      node.innerHTML =
        (isCurrent ? '<span class="node-car">🏎️</span>' : '') +
        `<span class="node-num">${unlocked ? level.id : '🔒'}</span>` +
        `<span class="node-stars">${unlocked ? starHtml : ''}</span>` +
        (tags ? `<span class="node-tag">${tags}</span>` : '');
      node.onclick = () => {
        if (!unlocked) {
          audio.error();
          gsap.fromTo(node, { x: -5 }, { x: 0, duration: 0.4, ease: 'elastic.out(1, 0.3)' });
          this.toast(`🔒 Earn a star on level ${level.id - 1} to unlock!`);
          return;
        }
        audio.click();
        this.openPrerace(level);
      };
      map.appendChild(node);
    }
    const carIcon = document.querySelector('.node-car');
    if (carIcon) gsap.to(carIcon, { y: -7, duration: 0.55, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }

  // ----------------------------------------------------------
  // Garage
  // ----------------------------------------------------------
  _bindGarage() {
    $('garage-prev').onclick = () => this._garageStep(-1);
    $('garage-next').onclick = () => this._garageStep(1);
    document.querySelectorAll('.garage-tab').forEach(tab => {
      tab.onclick = () => {
        audio.click();
        this.garageTab = tab.dataset.tab;
        this._renderGarageTab();
      };
    });
    $('garage-action').onclick = () => this._garageAction();
    // Drag to rotate (anywhere except the panel / header buttons).
    const screen = $('screen-garage');
    let dragging = false;
    let lastX = 0;
    screen.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.garage-panel, .screen-head, button')) return;
      dragging = true;
      lastX = e.clientX;
      this.game.showcaseDragStart();
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      this.game.showcaseDrag(e.clientX - lastX);
      lastX = e.clientX;
    });
    window.addEventListener('pointerup', () => {
      if (dragging) { dragging = false; this.game.showcaseDragEnd(); }
    });
  }

  _garageCar() { return CARS[this.garageCarIndex]; }

  _garageStep(dir) {
    audio.click();
    this.garageCarIndex = (this.garageCarIndex + dir + CARS.length) % CARS.length;
    this._renderGarage(true);
  }

  openGarage() {
    const save = getSave();
    this.garageCarIndex = Math.max(0, CARS.findIndex(c => c.id === save.selectedCar));
    this.showScreen('garage');
    this.game.setShowcaseView('garage');
    if (!this.game.showcaseGroup) {
      const car = getCar(save.selectedCar);
      this.game.showShowcase(car, getCustomization(car.id), 'garage');
    }
    this._renderGarage(false);
    gsap.fromTo('.garage-panel', { x: 90, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, ease: 'back.out(1.5)' });
  }

  _renderGarage(animateCar) {
    const car = this._garageCar();
    const save = getSave();
    const owned = ownsCar(car.id);
    const selected = save.selectedCar === car.id;
    const physics = applyUpgrades(car, getUpgrades(car.id));

    $('garage-car-name').textContent = owned ? car.name : '??? ' + car.name;
    $('garage-car-sub').textContent =
      `Tier ${car.tier} · Top speed ${Math.round(physics.topSpeed * 3.6)} km/h` +
      (owned ? (selected ? ' · ✓ Selected' : ' · Owned') : ` · 🔒 ${fmt(car.price)} coins`);
    this.game.updateShowcaseCar(car, getCustomization(car.id), false);
    if (animateCar) {
      gsap.fromTo('#garage-car-name', { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, ease: 'back.out(2)' });
    }

    const action = $('garage-action');
    if (!owned) {
      action.textContent = `BUY — 🪙 ${fmt(car.price)}`;
      action.disabled = save.coins < car.price;
    } else if (selected) {
      action.textContent = '✓ SELECTED';
      action.disabled = true;
    } else {
      action.textContent = 'SELECT THIS CAR';
      action.disabled = false;
    }
    this._renderGarageTab();
    this.refreshTopBar();
  }

  _garageAction() {
    const car = this._garageCar();
    const save = getSave();
    if (!ownsCar(car.id)) {
      if (!spendCoins(car.price)) {
        audio.error();
        this.toast('🪙 Not enough coins!');
        return;
      }
      unlockCar(car.id);
      selectCar(car.id);
      audio.purchase();
      this.toast(`🎉 ${car.name} unlocked!`);
      gsap.fromTo('#coin-chip', { scale: 1.25 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.5)' });
    } else {
      selectCar(car.id);
      audio.purchase();
      this.toast(`🏎 ${car.name} selected`);
    }
    this._renderGarage(false);
  }

  _renderGarageTab() {
    document.querySelectorAll('.garage-tab').forEach(t =>
      t.classList.toggle('active', t.dataset.tab === this.garageTab));
    for (const name of ['upgrade', 'paint', 'parts']) {
      $(`garage-tab-${name}`).classList.toggle('hidden', name !== this.garageTab);
    }
    if (this.garageTab === 'upgrade') this._renderUpgrades();
    else if (this.garageTab === 'paint') this._renderPaints();
    else this._renderParts();
    const body = $(`garage-tab-${this.garageTab}`);
    gsap.fromTo(body.children, { y: 16, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.35, stagger: 0.045, ease: 'power2.out', clearProps: 'transform' });
  }

  _renderUpgrades() {
    const car = this._garageCar();
    const save = getSave();
    const owned = ownsCar(car.id);
    const upgrades = getUpgrades(car.id);
    const physics = applyUpgrades(car, upgrades);
    const bars = statBars(physics);
    const numbers = statNumbers(physics);
    const container = $('garage-tab-upgrade');
    container.innerHTML = '';

    if (!owned) {
      const note = document.createElement('p');
      note.style.cssText = 'color:var(--muted);font-weight:800;font-size:13px;margin-bottom:12px';
      note.textContent = '🔒 Buy this car to upgrade it. Stats shown are stock.';
      container.appendChild(note);
    }

    for (const stat of UPGRADE_STATS) {
      const level = upgrades[stat.id] || 0;
      const maxed = level >= UPGRADE_MAX;
      const cost = maxed ? 0 : upgradeCost(car, level);
      let afterHtml = '';
      let ghostPct = bars[stat.id] * 100;
      if (!maxed) {
        const nextUp = { ...upgrades, [stat.id]: level + 1 };
        const nextPhysics = applyUpgrades(car, nextUp);
        afterHtml = ` → <span class="after">${statNumbers(nextPhysics)[stat.id]}</span>`;
        ghostPct = statBars(nextPhysics)[stat.id] * 100;
      }
      const row = document.createElement('div');
      row.className = 'upgrade-row';
      row.innerHTML = `
        <div class="upgrade-head">
          <span class="upgrade-name">${stat.icon} ${stat.label}</span>
          <span class="upgrade-nums">${numbers[stat.id]}${afterHtml}</span>
        </div>
        <div class="upgrade-mid">
          <div class="stat-bar">
            <div class="fill-ghost" style="width:${ghostPct}%"></div>
            <div class="fill" data-w="${bars[stat.id] * 100}"></div>
          </div>
          <button class="btn-upgrade ${maxed ? 'maxed' : ''}" ${maxed || !owned || save.coins < cost ? 'disabled' : ''}>
            ${maxed ? 'MAX ✓' : `⬆ 🪙 ${fmt(cost)}`}
          </button>
        </div>
        <div class="upgrade-pips">${Array.from({ length: UPGRADE_MAX }, (_, i) =>
          `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</div>`;
      const btn = row.querySelector('.btn-upgrade');
      btn.onclick = () => {
        if (!spendCoins(cost)) { audio.error(); this.toast('🪙 Not enough coins!'); return; }
        buyUpgrade(car.id, stat.id);
        audio.purchase();
        this.game.vibrate('light');
        this._renderGarage(false);
      };
      container.appendChild(row);
    }
    // Animate bars.
    container.querySelectorAll('.stat-bar .fill').forEach(fill => {
      gsap.fromTo(fill, { width: '0%' }, { width: `${fill.dataset.w}%`, duration: 0.65, ease: 'power3.out' });
    });
  }

  _optionCard({ name, price, owned, selected, swatch, onClick }) {
    const card = document.createElement('button');
    card.className = 'option-card' + (selected ? ' selected' : '');
    card.innerHTML = `
      <div class="option-swatch" style="background:${swatch}"></div>
      <div class="option-name">${name}</div>
      <div class="option-price ${owned ? 'owned' : ''}">${owned ? (selected ? '✓ ON' : 'OWNED') : `🪙 ${fmt(price)}`}</div>`;
    card.onclick = onClick;
    return card;
  }

  _buyOrApply(kindPlural, kind, option, applyFn) {
    const car = this._garageCar();
    if (!ownsCar(car.id)) { audio.error(); this.toast('🔒 Buy the car first!'); return; }
    if (!ownsCustom(kindPlural, option.id)) {
      if (!spendCoins(option.price)) {
        audio.error();
        this.toast('🪙 Not enough coins!');
        gsap.fromTo('#coin-chip', { x: -4 }, { x: 0, duration: 0.45, ease: 'elastic.out(1, 0.3)' });
        return;
      }
      unlockCustom(kindPlural, option.id);
      audio.purchase();
      this.toast(`🎉 ${option.name} unlocked!`);
    } else {
      audio.click();
    }
    applyFn();
    setCustomization(car.id, kind, option.id);
    this.game.updateShowcaseCar(car, getCustomization(car.id), false);
    this._renderGarage(false);
  }

  _renderPaints() {
    const car = this._garageCar();
    const custom = getCustomization(car.id);
    const container = $('garage-tab-paint');
    container.innerHTML = '';

    const stockTitle = document.createElement('div');
    stockTitle.className = 'option-section-title';
    stockTitle.textContent = 'STOCK COLORS';
    container.appendChild(stockTitle);
    const stockGrid = document.createElement('div');
    stockGrid.className = 'option-grid';
    car.colors.forEach((hex, i) => {
      const css = '#' + hex.toString(16).padStart(6, '0');
      stockGrid.appendChild(this._optionCard({
        name: `Stock ${i + 1}`, price: 0, owned: true,
        selected: custom.paint === 'stock' && (custom.stockColor || 0) === i,
        swatch: css,
        onClick: () => {
          if (!ownsCar(car.id)) { audio.error(); this.toast('🔒 Buy the car first!'); return; }
          audio.click();
          const c = getCustomization(car.id);
          c.paint = 'stock';
          c.stockColor = i;
          setCustomization(car.id, 'paint', 'stock');
          this.game.updateShowcaseCar(car, getCustomization(car.id), false);
          this._renderGarage(false);
        }
      }));
    });
    container.appendChild(stockGrid);

    const paintTitle = document.createElement('div');
    paintTitle.className = 'option-section-title';
    paintTitle.textContent = 'SPECIAL PAINTS';
    container.appendChild(paintTitle);
    const grid = document.createElement('div');
    grid.className = 'option-grid';
    for (const paint of PAINTS.filter(p => p.id !== 'stock')) {
      const css = '#' + paint.color.toString(16).padStart(6, '0');
      grid.appendChild(this._optionCard({
        name: paint.name, price: paint.price,
        owned: ownsCustom('paints', paint.id),
        selected: custom.paint === paint.id,
        swatch: `linear-gradient(135deg, ${css}, #0a0f22)`,
        onClick: () => this._buyOrApply('paints', 'paint', paint, () => {})
      }));
    }
    container.appendChild(grid);
  }

  _renderParts() {
    const car = this._garageCar();
    const custom = getCustomization(car.id);
    const container = $('garage-tab-parts');
    container.innerHTML = '';
    const sections = [
      { title: '🛞 RIMS', catalog: RIMS, plural: 'rims', kind: 'rim',
        swatch: o => '#' + o.color.toString(16).padStart(6, '0') },
      { title: '✨ NEON UNDERGLOW', catalog: NEONS, plural: 'neons', kind: 'neon',
        swatch: o => o.color ? `radial-gradient(circle, #${o.color.toString(16).padStart(6, '0')}, #0a0f22 75%)` : '#232a42' },
      { title: '🪽 SPOILER', catalog: SPOILERS, plural: 'spoilers', kind: 'spoiler',
        swatch: () => 'linear-gradient(135deg, #3a4a7a, #0a0f22)' }
    ];
    for (const section of sections) {
      const title = document.createElement('div');
      title.className = 'option-section-title';
      title.textContent = section.title;
      container.appendChild(title);
      const grid = document.createElement('div');
      grid.className = 'option-grid';
      for (const option of section.catalog) {
        grid.appendChild(this._optionCard({
          name: option.name, price: option.price,
          owned: ownsCustom(section.plural, option.id),
          selected: custom[section.kind] === option.id,
          swatch: section.swatch(option),
          onClick: () => this._buyOrApply(section.plural, section.kind, option, () => {})
        }));
      }
      container.appendChild(grid);
    }
  }

  // ----------------------------------------------------------
  // Shop: daily spin + achievements
  // ----------------------------------------------------------
  _bindShop() {
    $('btn-spin').onclick = () => this._spinWheel();
  }

  openShop() {
    this.showScreen('shop');
    this._drawWheel();
    this._renderAchievements();
    this._refreshSpinButton();
    gsap.fromTo('.shop-wheel', { x: -70, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, ease: 'back.out(1.5)' });
    gsap.fromTo('.shop-achievements', { x: 70, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, ease: 'back.out(1.5)' });
  }

  _refreshSpinButton() {
    const btn = $('btn-spin');
    if (canSpinToday()) {
      btn.disabled = this.spinning;
      btn.textContent = '🎡 SPIN FREE';
      $('spin-note').textContent = 'One free spin every day!';
    } else {
      btn.disabled = true;
      btn.textContent = '✓ COME BACK TOMORROW';
      $('spin-note').textContent = 'You already used today\'s free spin.';
    }
  }

  _drawWheel() {
    const canvas = $('spin-wheel');
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const cx = size / 2, cy = size / 2, r = size / 2 - 6;
    const colors = ['#00b8d9', '#ff2e97', '#7c4dff', '#ff7b00', '#00c853', '#ff2e63', '#2962ff', '#ffb300'];
    ctx.clearRect(0, 0, size, size);
    const seg = (Math.PI * 2) / SPIN_PRIZES.length;
    SPIN_PRIZES.forEach((prize, i) => {
      const start = -Math.PI / 2 + i * seg;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, start, start + seg);
      ctx.closePath();
      ctx.fillStyle = colors[i % colors.length];
      ctx.fill();
      ctx.strokeStyle = 'rgba(7,11,26,0.85)';
      ctx.lineWidth = 3;
      ctx.stroke();
      // Label
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start + seg / 2);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 23px Rajdhani, sans-serif';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 4;
      ctx.fillText(prize.gems ? prize.label : `🪙${prize.label}`, r - 14, 7);
      ctx.restore();
    });
    // Rim lights
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2), 4.5, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 ? '#ffd60a' : '#ffffff';
      ctx.fill();
    }
  }

  _spinWheel() {
    if (this.spinning || !canSpinToday()) return;
    this.spinning = true;
    this._refreshSpinButton();
    audio.init();
    const segDeg = 360 / SPIN_PRIZES.length;
    const prizeIndex = Math.floor(Math.random() * SPIN_PRIZES.length);
    // Land the pointer (top) in the middle of the prize segment.
    const targetMod = (360 - (prizeIndex * segDeg + segDeg / 2)) % 360;
    const currentMod = ((this.wheelRotation % 360) + 360) % 360;
    const delta = ((targetMod - currentMod) + 360) % 360;
    const finalRotation = this.wheelRotation + 360 * 6 + delta;
    let lastSegment = -1;
    const state = { rot: this.wheelRotation };
    gsap.to(state, {
      rot: finalRotation, duration: 4.6, ease: 'power4.out',
      onUpdate: () => {
        this.wheelRotation = state.rot;
        $('spin-wheel').style.transform = `rotate(${state.rot}deg)`;
        const segNow = Math.floor((((state.rot % 360) + 360) % 360) / segDeg);
        if (segNow !== lastSegment) { lastSegment = segNow; audio.spinTick(); }
      },
      onComplete: () => {
        this.spinning = false;
        markSpinDone();
        const prize = SPIN_PRIZES[prizeIndex];
        if (prize.coins) addCoins(prize.coins);
        if (prize.gems) addGems(prize.gems);
        audio.spinWin();
        this.game.vibrate('medium');
        this.refreshTopBar();
        this._refreshSpinButton();
        this.showPopup({
          title: '🎉 YOU WON!',
          body: prize.coins
            ? `You won <strong>🪙 ${fmt(prize.coins)} coins</strong>!`
            : `You won <strong>💎 ${prize.gems} gems</strong>!`,
          primary: { label: 'AWESOME!' }
        });
      }
    });
  }

  _renderAchievements() {
    const save = getSave();
    const list = $('achievement-list');
    list.innerHTML = '';
    const sorted = [...ACHIEVEMENTS].sort((a, b) => {
      const rank = (x) => {
        if (save.achievementsClaimed.includes(x.id)) return 2;
        return metricValue(x.metric) >= x.target ? 0 : 1;
      };
      return rank(a) - rank(b);
    });
    for (const ach of sorted) {
      const value = Math.min(metricValue(ach.metric), ach.target);
      const claimed = save.achievementsClaimed.includes(ach.id);
      const claimable = !claimed && value >= ach.target;
      const rewardText = [
        ach.reward.coins ? `🪙 ${fmt(ach.reward.coins)}` : '',
        ach.reward.gems ? `💎 ${ach.reward.gems}` : ''
      ].filter(Boolean).join(' + ');
      const row = document.createElement('div');
      row.className = 'achievement-row' + (claimable ? ' claimable' : '') + (claimed ? ' claimed' : '');
      row.innerHTML = `
        <div class="achievement-icon">${claimed ? '✅' : ACH_ICONS[ach.metric] || '🏆'}</div>
        <div class="achievement-main">
          <div class="achievement-name">${ach.name}</div>
          <div class="achievement-desc">${ach.desc} — ${fmt(value)}/${fmt(ach.target)}</div>
          <div class="achievement-progress"><div style="width:${(value / ach.target) * 100}%"></div></div>
        </div>
        ${claimable
          ? `<button class="btn-claim">CLAIM ${rewardText}</button>`
          : `<div class="achievement-reward">${claimed ? 'CLAIMED' : rewardText}</div>`}`;
      const btn = row.querySelector('.btn-claim');
      if (btn) {
        btn.onclick = () => {
          claimAchievement(ach.id);
          if (ach.reward.coins) addCoins(ach.reward.coins);
          if (ach.reward.gems) addGems(ach.reward.gems);
          audio.achievement();
          this.toast(`🏆 ${ach.name}: +${rewardText}`);
          this.refreshTopBar();
          this._renderAchievements();
        };
      }
      list.appendChild(row);
    }
  }

  // ----------------------------------------------------------
  // Pre-race
  // ----------------------------------------------------------
  _bindPrerace() {
    $('prerace-mode').querySelectorAll('button').forEach(btn => {
      btn.onclick = () => {
        audio.click();
        this.preraceMode = btn.dataset.value;
        this._renderPrerace();
      };
    });
    $('prerace-difficulty').querySelectorAll('button').forEach(btn => {
      btn.onclick = () => {
        audio.click();
        updateSettings({ difficulty: btn.dataset.value });
        this._renderPrerace();
      };
    });
    $('btn-start-race').onclick = () => this._startRace();
  }

  openPrerace(level) {
    this.preraceLevel = level;
    this.preraceMode = 'race';
    this.showScreen('prerace');
    this._renderPrerace();
    gsap.fromTo('.prerace-track', { x: -70, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, ease: 'back.out(1.5)' });
    gsap.fromTo('.prerace-info', { x: 70, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, ease: 'back.out(1.5)' });
    gsap.killTweensOf('#btn-start-race');
    gsap.to('#btn-start-race', { scale: 1.05, duration: 0.65, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }

  _renderPrerace() {
    const level = this.preraceLevel;
    const world = getWorld(level.world);
    const save = getSave();
    const outline = this.game.getTrackOutline(level);
    const stars = getStars(level.id);

    $('prerace-title').textContent =
      `LEVEL ${level.id}${level.boss ? ' — 👑 BOSS RACE' : ''}`;
    $('prerace-track-name').textContent = level.layoutName;
    const meta = [
      world.name,
      `${level.laps} laps`,
      `${(outline.length / 1000).toFixed(2)} km`,
      `🪙 ${outline.coins}/lap`,
      level.reverse ? '↩️ Reverse' : '',
      level.night ? t('nightLanterns') : level.mood === 'sunrise' ? t('sunrise') : level.mood === 'noon' ? t('noon') : t('goldenHour'),
      level.weather === 'rain' ? t('rain') : level.weather === 'sandstorm' ? t('dustWind') : level.weather === 'snow' ? t('snow') : ''
    ].filter(Boolean).join(' · ');
    $('prerace-track-meta').textContent = meta;

    // Track outline drawing.
    const canvas = $('prerace-canvas');
    const ctx = canvas.getContext('2d');
    const pts = outline.points;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of pts) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    const pad = 26;
    const scale = Math.min((canvas.width - pad * 2) / (maxX - minX), (canvas.height - pad * 2) / (maxZ - minZ));
    const ox = (canvas.width - (maxX - minX) * scale) / 2;
    const oz = (canvas.height - (maxZ - minZ) * scale) / 2;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = ox + (p.x - minX) * scale;
      const y = oz + (p.z - minZ) * scale;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(0,229,255,0.35)';
    ctx.lineWidth = 17;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#101a38';
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.setLineDash([9, 11]);
    ctx.strokeStyle = 'rgba(255,214,10,0.9)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.setLineDash([]);
    // Start dot
    ctx.beginPath();
    ctx.arc(ox + (pts[0].x - minX) * scale, oz + (pts[0].z - minZ) * scale, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd60a';
    ctx.fill();

    // Mode + difficulty segmented states.
    $('prerace-mode').querySelectorAll('button').forEach(b =>
      b.classList.toggle('active', b.dataset.value === this.preraceMode));
    $('prerace-difficulty').querySelectorAll('button').forEach(b =>
      b.classList.toggle('active', b.dataset.value === save.settings.difficulty));

    // Star goals.
    const target = levelTargetTime(level, outline.length);
    const goalLabels = this.preraceMode === 'race' ? [
      level.boss ? 'Beat the boss rival' : `Finish in top ${level.starGoals.position}`,
      `Collect ${Math.round(level.starGoals.coinPct * 100)}% of track coins`,
      `Finish under ${formatTime(target)}`
    ] : [
      'Beat your best lap time!',
      `Collect coins for bonus rewards`,
      `${level.laps} laps against the clock`
    ];
    $('prerace-goals').innerHTML = goalLabels.map((label, i) => `
      <div class="goal-row">
        <span class="goal-star ${i < stars ? '' : 'off'}">★</span>
        <span>${label}</span>
      </div>`).join('');

    const car = getCar(save.selectedCar);
    $('prerace-car').textContent = car.name;
    $('prerace-best').textContent = formatTime(getBestLap(level.id));
  }

  _startRace() {
    adsHideBanner();
    audio.init();
    audio.click();
    const save = getSave();
    const car = getCar(save.selectedCar);
    const physics = applyUpgrades(car, getUpgrades(car.id));
    for (const s of SCREENS) $(`screen-${s}`).classList.add('hidden');
    $('topbar').classList.add('hidden');
    $('screen-finish').classList.add('hidden');
    $('screen-pause').classList.add('hidden');
    $('hud').classList.remove('hidden');
    $('touch-controls').classList.remove('hidden');
    $('speed-lines').classList.remove('hidden');
    this.screen = 'race';
    this.input.reset();
    this.game.startLevelRace({
      level: this.preraceLevel,
      mode: this.preraceMode,
      carDef: car,
      physics,
      customization: getCustomization(car.id),
      difficultyKey: save.settings.difficulty,
      cameraMode: save.settings.camera,
      vibration: save.settings.vibration,
      input: this.input
    });
    gsap.fromTo('#hud', { opacity: 0 }, { opacity: 1, duration: 0.4 });
  }

  // ----------------------------------------------------------
  // Settings
  // ----------------------------------------------------------
  _bindSettings() {
    const bindSegmented = (id, key, apply) => {
      $(id).querySelectorAll('button').forEach(btn => {
        btn.onclick = () => {
          audio.click();
          const value = btn.dataset.value;
          updateSettings({ [key]: key === 'vibration' ? value === 'on' : value });
          if (apply) apply(value);
          this._renderSettings();
        };
      });
    };
    bindSegmented('setting-graphics', 'graphics', v => this.game.setQuality(v));
    bindSegmented('setting-difficulty', 'difficulty');
    bindSegmented('setting-steering', 'steering', v => this.input.setSteeringMode(v));
    bindSegmented('setting-camera', 'camera');
    bindSegmented('setting-vibration', 'vibration', v => { this.game.vibrationEnabled = v === 'on'; });
    bindSegmented('setting-language', 'language', v => setLanguage(v));
    $('setting-music').addEventListener('input', (e) => {
      const v = e.target.value / 100;
      updateSettings({ musicVolume: v });
      audio.init();
      audio.setMusicVolume(v);
      if (!audio.musicTimer) audio.startMusic('menu');
    });
    $('setting-sfx').addEventListener('input', (e) => {
      const v = e.target.value / 100;
      updateSettings({ sfxVolume: v });
      audio.init();
      audio.setSfxVolume(v);
    });
    $('setting-sfx').addEventListener('change', () => audio.click());
    $('btn-check-update').onclick = () => {
      audio.click();
      if (this.onCheckUpdate) this.onCheckUpdate(true);
    };
    $('btn-reset-progress').onclick = () => {
      this.showPopup({
        title: '⚠️ RESET PROGRESS?',
        body: 'This deletes <strong>everything</strong>: coins, gems, cars, upgrades, stars and levels. This cannot be undone!',
        primary: {
          label: '🗑 YES, RESET',
          fn: () => {
            resetProgress();
            this.displayedCoins = getSave().coins;
            this.displayedGems = getSave().gems;
            this._claimableCount = 0;
            this.toast('Progress reset. Fresh start!');
            this.showMainMenu();
          }
        },
        secondary: { label: t('cancel') }
      });
    };
  }

  openSettings() {
    this.showScreen('settings');
    this._renderSettings();
    gsap.fromTo('.settings-panel', { y: 50, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: 'back.out(1.5)' });
  }

  _renderSettings() {
    const s = getSave().settings;
    const setSeg = (id, value) => {
      $(id).querySelectorAll('button').forEach(b =>
        b.classList.toggle('active', b.dataset.value === value));
    };
    setSeg('setting-graphics', s.graphics);
    setSeg('setting-difficulty', s.difficulty);
    setSeg('setting-steering', s.steering);
    setSeg('setting-camera', s.camera);
    setSeg('setting-vibration', s.vibration ? 'on' : 'off');
    setSeg('setting-language', s.language || 'en');
    $('setting-music').value = Math.round(s.musicVolume * 100);
    $('setting-sfx').value = Math.round(s.sfxVolume * 100);
    const adsEl=$('ads-status'); if(adsEl) adsEl.textContent=adsStatus();
  }

  // ----------------------------------------------------------
  // HUD
  // ----------------------------------------------------------
  _bindHud() {
    this.input.bindButton($('touch-left'), 'left');
    this.input.bindButton($('touch-right'), 'right');
    this.input.bindButton($('touch-gas'), 'gas');
    this.input.bindButton($('touch-brake'), 'brake');
    this.input.bindButton($('touch-nitro'), 'nitro');
    $('btn-pause').onclick = () => this.openPause();
    $('btn-horn').onclick = () => audio.horn();
    $('btn-camera').onclick = () => {
      audio.click();
      const mode = this.game.toggleCamera();
      updateSettings({ camera: mode });
      this.toast(mode === 'hood' ? '📷 Hood camera' : '📷 Chase camera');
    };
    this.input.onPause = () => {
      if (this.game.mode === 'racing' || this.game.mode === 'countdown') this.openPause();
      else if (this.game.mode === 'paused') this.closePause();
    };
    this.input.onCamera = () => $('btn-camera').click();
    this.input.onHorn = () => audio.horn();
  }

  updateHud() {
    if (this.screen !== 'race') return;
    const hud = this.game.getHudState();
    if (!hud) return;
    this._hudFrame++;

    $('hud-speed').textContent = hud.speedKmh;
    const speedFrac = Math.min(1, hud.speedKmh / 300);
    $('speedo-arc').style.strokeDashoffset = 339.3 * (1 - speedFrac);
    $('speedo-needle').style.transform = `rotate(${-135 + speedFrac * 270}deg)`;
    $('nitro-arc').style.strokeDashoffset = 405.3 * (1 - hud.nitroFraction);
    $('nitro-arc').style.stroke = hud.nitroActive ? '#ffd60a' : '#ff7b00';
    $('speed-lines').style.opacity = Math.min(0.9, hud.speedFactor * 0.9);

    const ordinals = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
    $('hud-position').textContent = hud.mode === 'timetrial' ? '⏱' : (ordinals[hud.position - 1] || hud.position);
    $('hud-position-total').textContent = hud.mode === 'timetrial' ? '' : `/${hud.totalCars}`;
    $('hud-lap').textContent = `LAP ${hud.lap}/${hud.totalLaps}`;
    const dmg=$('hud-damage'); if(dmg){dmg.textContent=`💥 DAMAGE ${hud.damage||0}%`; dmg.style.borderColor=(hud.damage>=66?'#ff3b30':hud.damage>=33?'#ff9500':'#ffd60a');}
    $('hud-time').textContent = formatTime(hud.raceTime);
    $('hud-lap-time').textContent = `Lap ${formatTime(hud.lapTime)}`;
    $('hud-best').textContent = `Best ${formatTime(hud.trackBestLap)}`;

    $('hud-coin-count').textContent = fmt(hud.coinValue);
    $('hud-gem-count').textContent = hud.gemsCollected > 0 ? `💎 ${hud.gemsCollected}` : '';
    const comboEl = $('hud-combo');
    if (hud.comboMultiplier > 1) {
      comboEl.classList.remove('hidden');
      $('hud-combo-mult').textContent = `x${hud.comboMultiplier}`;
      $('combo-fill').style.width = `${hud.comboFraction * 100}%`;
    } else {
      comboEl.classList.add('hidden');
    }

    if (this._hudFrame % 2 === 0) {
      const canvas = $('minimap');
      this.game.drawMinimap(canvas.getContext('2d'), canvas.width, canvas.height);
    }
  }

  _coinFly(event) {
    const layer = $('coin-fly-layer');
    const startX = event.screenX * window.innerWidth;
    const startY = event.screenY * window.innerHeight;
    const target = $('hud-coins').getBoundingClientRect();
    const coin = document.createElement('div');
    coin.className = 'fly-coin';
    coin.textContent = event.type === 'gem' ? '💎' : '🪙';
    coin.style.left = `${startX}px`;
    coin.style.top = `${startY}px`;
    if (event.type === 'gem') coin.style.fontSize = '34px';
    layer.appendChild(coin);
    gsap.to(coin, {
      left: target.left + 18, top: target.top + 14,
      scale: 0.55, duration: 0.62, ease: 'power2.in',
      onComplete: () => {
        coin.remove();
        gsap.fromTo('#hud-coins', { scale: 1.22 }, { scale: 1, duration: 0.35, ease: 'elastic.out(1, 0.5)' });
      }
    });
    const popup = document.createElement('div');
    popup.className = 'fly-popup';
    popup.textContent = event.type === 'gem' ? '+10 💎' : `+${event.value}`;
    if (event.multiplier > 1) popup.textContent += ` x${event.multiplier}`;
    popup.style.left = `${startX}px`;
    popup.style.top = `${startY - 26}px`;
    layer.appendChild(popup);
    gsap.to(popup, {
      y: -56, opacity: 0, duration: 0.85, ease: 'power2.out',
      onComplete: () => popup.remove()
    });
  }

  // ----------------------------------------------------------
  // Pause & finish
  // ----------------------------------------------------------
  _bindPauseFinish() {
    $('pause-resume').onclick = () => this.closePause();
    $('pause-restart').onclick = () => {
      audio.click();
      $('screen-pause').classList.add('hidden');
      this.input.reset();
      this.game.restartRace();
    };
    $('pause-finish').onclick = () => {
      audio.click();
      $('screen-pause').classList.add('hidden');
      this.game.finishTimeTrial();
    };
    $('pause-menu').onclick = () => {
      audio.click();
      this.game.quitToMenu();
      this.showMainMenu();
    };
    $('finish-next').onclick = async () => { await maybeShowInterstitial();
      audio.click();
      const nextId = Math.min(30, this.preraceLevel.id + 1);
      if (this.preraceLevel.id >= 30) this.openLevels();
      else this.openPrerace(getLevel(nextId));
    };
    $('finish-restart').onclick = () => {
      audio.click();
      $('screen-finish').classList.add('hidden');
      $('hud').classList.remove('hidden');
      $('touch-controls').classList.remove('hidden');
      this.screen = 'race';
      this.input.reset();
      this.game.restartRace();
    };
    $('finish-double').onclick = async () => {
      if (this._doubled || !this._finishResults) return;
      audio.click();
      const done = await showRewarded();
      if (done) { this._doubled = true; const bonus = this._finishResults.coins.total;
        addCoins(bonus); this.toast(`🎬 Double coins! +🪙 ${fmt(bonus)}`); this.refreshTopBar(); }
      else this.toast('🎬 Ad not completed — no bonus');
      this._refreshDoubleBtn();
    };
    onAdsChange(() => { this._refreshDoubleBtn(); this._refreshReviveBtn(); const el=$('ads-status'); if(el) el.textContent=adsStatus(); });

    $('gameover-revive').onclick = async () => {
      if (this._reviveUsed) return;
      audio.click();
      const done = await showRewarded(false);
      if (done && this.game.revive()) {
        this._reviveUsed = true;
        $('screen-gameover').classList.add('hidden');
        $('hud').classList.remove('hidden');
        $('touch-controls').classList.remove('hidden');
        this.screen = 'race'; this.input.reset();
        this.toast('❤️ Revived! Drive carefully');
      } else this.toast('🎬 Ad not completed — no revive');
      this._refreshReviveBtn();
    };
    $('gameover-restart').onclick = () => {
      audio.click(); $('screen-gameover').classList.add('hidden');
      $('hud').classList.remove('hidden'); $('touch-controls').classList.remove('hidden');
      this.screen = 'race'; this.input.reset(); this.game.restartRace();
    };
    $('gameover-menu').onclick = () => {
      audio.click(); $('screen-gameover').classList.add('hidden');
      this.game.quitToMenu(); this.showMainMenu();
    };
    $('finish-garage').onclick = async () => { audio.click(); await maybeShowInterstitial(); this.game.quitToMenu(); this.openGarage(); };
    $('finish-menu').onclick = async () => { audio.click(); await maybeShowInterstitial(); this.game.quitToMenu(); this.showMainMenu(); };
  }

  openPause() {
    if (this.game.mode !== 'racing' && this.game.mode !== 'countdown') return;
    this.game.pause();
    $('pause-finish').classList.toggle('hidden', this.game.raceMode !== 'timetrial');
    $('screen-pause').classList.remove('hidden');
    gsap.fromTo('#screen-pause .panel', { scale: 0.8, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.4, ease: 'back.out(1.8)' });
  }

  closePause() {
    audio.click();
    $('screen-pause').classList.add('hidden');
    this.game.resume();
  }

  _refreshDoubleBtn() {
    const b = $('finish-double'); if (!b) return;
    const total = this._finishResults ? this._finishResults.coins.total : 0;
    b.classList.toggle('hidden', this._doubled || total <= 0);
    b.disabled = !rewardedReady();
    b.textContent = rewardedReady() ? `🎬 2X COINS +🪙 ${fmt(total)}` : '🎬 2X COINS (ad loading…)';
  }

  _refreshReviveBtn() {
    const b = $('gameover-revive'); if (!b) return;
    b.classList.toggle('hidden', !!this._reviveUsed);
    b.disabled = !rewardedReady();
    b.textContent = rewardedReady() ? '🎬 REVIVE (Watch Ad)' : '🎬 REVIVE (ad loading…)';
  }
  _showGameOver(info) {
    this.screen = 'gameover';
    adsHideBanner();
    this._reviveUsed = !info.canRevive;
    const reasons = {
      crash: '💥 Too many hard crashes — your car is wrecked!',
      offtrack: '🌾 You went too far off the track!',
      stuck: '🛑 Your car got stuck!',
      timeout: '⏰ Time is up!'
    };
    $('gameover-reason').textContent = reasons[info.reason] || 'Game over!';
    $('touch-controls').classList.add('hidden');
    $('screen-gameover').classList.remove('hidden');
    this._refreshReviveBtn();
  }
  _showFinish(results) {
    this.screen = 'finish';
    adsHideBanner();
    noteRaceFinished();
    this._finishResults = results;
    this._doubled = false;
    this._refreshDoubleBtn();
    $('screen-gameover').classList.add('hidden');
    $('touch-controls').classList.add('hidden');
    $('speed-lines').classList.add('hidden');
    const ordinals = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
    const isTT = results.mode === 'timetrial';

    $('finish-position').textContent = isTT ? '⏱' : (ordinals[results.position - 1] || results.position);
    $('finish-title').textContent = isTT
      ? 'TIME TRIAL DONE!'
      : results.level.boss
        ? (results.position === 1 ? '👑 BOSS DEFEATED!' : 'BOSS WINS…')
        : results.position === 1 ? '🏆 VICTORY!'
        : results.position <= 3 ? '🎉 PODIUM FINISH!' : 'RACE COMPLETE';

    const starEls = $('finish-stars').children;
    for (let i = 0; i < 3; i++) starEls[i].classList.remove('earned');
    $('finish-stars').style.visibility = isTT ? 'hidden' : 'visible';
    $('finish-goals').innerHTML = results.stars
      ? results.stars.goals.map(g => `
          <div class="goal-row">
            <span class="goal-star ${g.done ? '' : 'off'}">★</span>
            <span>${g.label}</span>
            <span style="margin-left:auto">${g.done ? '✅' : '❌'}</span>
          </div>`).join('')
      : `<div class="goal-row"><span>🪙</span><span>Coins collected: ${Math.round(results.coinPct * 100)}% of track coins</span></div>`;

    $('finish-time').textContent = formatTime(results.totalTime);
    $('finish-best').textContent = formatTime(results.bestLap);
    $('finish-coins-pos').textContent = `🪙 ${fmt(results.coins.position)}`;
    $('finish-coins-col').textContent = `🪙 ${fmt(results.coins.collected)}${results.coins.gems ? ` (💎 ${results.coins.gems})` : ''}`;
    $('finish-xp-label').textContent = `+${results.xp} XP`;
    $('finish-standings').innerHTML = results.standings.map((s, i) => `
      <li class="${s.isPlayer ? 'me' : ''}">
        <span>${i + 1}. ${s.isPlayer ? '🏎 ' + getProfile().name : s.name}</span>
        <span>${s.finished && s.time ? formatTime(s.time) : '—'}</span>
      </li>`).join('');
    $('finish-next').textContent = results.level.id >= 30 ? '🗺 LEVELS' : 'NEXT ▶';

    $('screen-finish').classList.remove('hidden');
    const tl = gsap.timeline({ delay: 0.55 });
    tl.fromTo('.finish-panel', { y: 90, opacity: 0 }, { y: 0, opacity: 1, duration: 0.55, ease: 'back.out(1.4)' })
      .fromTo('#finish-position', { scale: 2.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, ease: 'power4.out' }, '-=0.15');

    // Sequential stars with sound.
    if (results.stars) {
      for (let i = 0; i < results.stars.earned; i++) {
        tl.call(() => {
          starEls[i].classList.add('earned');
          audio.star(i);
          this.game.vibrate('light');
        }, null, `+=${i === 0 ? 0.25 : 0.42}`)
          .fromTo(starEls[i], { scale: 2.4, rotation: -40 }, { scale: 1, rotation: 0, duration: 0.45, ease: 'back.out(2.5)' });
      }
    }
    // Coin count-up + XP bar.
    const coinObj = { v: 0 };
    tl.to(coinObj, {
      v: results.coins.total, duration: 1.1, ease: 'power2.out',
      onUpdate: () => { $('finish-coins-total').textContent = `🪙 ${fmt(coinObj.v)}`; }
    }, '-=0.2');
    const save = getSave();
    const xpFrac = save.playerLevel >= 50 ? 1 : Math.min(1, save.xp / xpForNextLevel(save.playerLevel));
    tl.fromTo('#finish-xp-fill', { width: '0%' }, { width: `${xpFrac * 100}%`, duration: 0.9, ease: 'power2.out' }, '<');
    tl.fromTo('#finish-standings li', { x: 46, opacity: 0 },
      { x: 0, opacity: 1, duration: 0.4, stagger: 0.08, ease: 'power2.out' }, '-=0.7');

    // Level-up popups after the celebration.
    if (results.levelUps && results.levelUps.length) {
      setTimeout(() => {
        for (const up of results.levelUps) {
          audio.levelUp();
          this.showPopup({
            title: '🎉 LEVEL UP!',
            body: `You reached <strong>Player Level ${up.level}</strong>!<br>` +
              `Reward: <strong>🪙 ${fmt(up.coins)} coins</strong>` +
              (up.gems ? ` + <strong>💎 ${up.gems} gems</strong>` : ''),
            primary: { label: 'AWESOME!' }
          });
        }
        this.refreshTopBar();
      }, 2400);
    }
    if (results.unlockedNext) {
      setTimeout(() => this.toast(`🔓 Level ${results.level.id + 1} unlocked!`), 1600);
    }
    this.refreshTopBar();
  }

  // ----------------------------------------------------------
  // Game callbacks
  // ----------------------------------------------------------
  _bindGameCallbacks() {
    this.game.onCountdown = (value) => {
      const el = $('countdown');
      el.classList.remove('hidden');
      el.textContent = value === 'GO' ? 'GO!' : value;
      el.classList.toggle('go', value === 'GO');
      gsap.fromTo(el, { scale: 1.9, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.32, ease: 'power3.out' });
      if (value === 'GO') {
        gsap.to(el, { opacity: 0, scale: 1.35, delay: 0.55, duration: 0.4,
          onComplete: () => el.classList.add('hidden') });
      }
    };
    this.game.onLap = (lap, lapTime, isBest) => {
      const el = $('lap-banner');
      const total = this.game.totalLaps;
      el.textContent = lap > total
        ? '🏁 FINISH!'
        : lap === total
          ? `🔥 FINAL LAP!  ${formatTime(lapTime)}`
          : isBest
            ? `⭐ NEW BEST LAP!  ${formatTime(lapTime)}`
            : `LAP ${lap}  ·  ${formatTime(lapTime)}`;
      el.classList.remove('hidden');
      gsap.killTweensOf(el);
      gsap.fromTo(el, { y: -34, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'back.out(2)' });
      gsap.to(el, { opacity: 0, delay: 2.2, duration: 0.4, onComplete: () => el.classList.add('hidden') });
      if (isBest) audio.star(1);
    };
    this.game.onWrongWay = (on) => {
      $('wrong-way').classList.toggle('hidden', !on);
    };
    this.game.onCoinCollect = (event) => this._coinFly(event);
    this.game.onFinish = (results) => this._showFinish(results);
    this.game.onGameOver = (info) => this._showGameOver(info);
  }
}
