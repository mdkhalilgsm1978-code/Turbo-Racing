// Turbo Racing — Unity Ads + Adsterra banner fallback (v3.1.6)
// Music/SFX are silenced for EVERY video ad and resumed after (audio.silenceForAd).
// Banner: menu screens only. Rewarded: double coins on finish screen.
// Interstitial: after every 3rd finished race (on leaving finish screen).
// Reward granted ONLY on SDK COMPLETED. Web: complete no-op.
import { audio } from './audio.js';
const GAME_ID = '800538731';
const TEST_MODE = false;
const PLACEMENTS = { banner:'BP_Banner_Android', rewarded:'BP_Rewarded_Android', interstitial:'BP_Interstitial_Android' };
const MENU_SCREENS = new Set(['menu','levels','garage','shop','prerace','settings']);
const KEY='turbo-racing-ads-races-finished';
let plugin=null, native=false, initialized=false, initPromise=null, attempts=0;
let ready={rewarded:false,interstitial:false}, bannerWanted=false, bannerShown=false, rewardedThisFinish=false;
let launchAdDone=false, launchAdShowing=false, launchTries=0, lastInterstitialAt=0;
let bannerState='idle', bannerError='', bannerRetryTimer=null, bannerTries=0, initError='';
let videoShowing=false, adsterraLoaded=false;
const listeners=[];
function detect(){ try{ const c=window.Capacitor; if(!c) return null;
  const isN=typeof c.isNativePlatform==='function'?c.isNativePlatform():(c.platform&&c.platform!=='web');
  if(!isN) return null;
  if(typeof c.isPluginAvailable==='function'&&!c.isPluginAvailable('UnityAds')) return null;
  return (c.Plugins&&c.Plugins.UnityAds)||null; }catch(e){return null;} }
function refresh(){ try{const c=window.Capacitor; native=!!c&&(typeof c.isNativePlatform==='function'?c.isNativePlatform():(c.platform&&c.platform!=='web'));}catch(e){} plugin=detect(); return native; }
async function showVideoAd(placementId){ videoShowing=true; updateFallback(); audio.silenceForAd(); try{ return await plugin.showAd({placementId}); } finally{ videoShowing=false; audio.resumeAfterAd(); updateFallback(); } }
function emit(){ listeners.slice().forEach(f=>{try{f()}catch(e){}}); }
/* Adsterra 320x50 fallback: visible on menu screens ONLY while Unity banner
   is not loaded/shown and no video ad is playing. Unity retry continues;
   if Unity fill arrives, fallback hides. No iframe (offline/no-fill) = hidden. */
function updateFallback(){ try{ const el=document.getElementById('adsterraBanner'); if(!el) return;
  if(!adsterraLoaded && el.querySelector('iframe')) adsterraLoaded=true;
  const unityUp = bannerState==='loaded'||bannerState==='shown';
  const show = !!(bannerWanted && adsterraLoaded && !unityUp && !videoShowing);
  el.classList.toggle('is-visible',show);
  el.classList.toggle('is-offscreen',!bannerWanted||videoShowing);
}catch(e){} }
(function watchAdsterra(){ function arm(){ try{ const el=document.getElementById('adsterraBanner');
  if(!el){ setTimeout(arm,250); return; }
  const check=()=>{ if(el.querySelector('iframe')){ adsterraLoaded=true; updateFallback(); } };
  check();
  if(typeof MutationObserver!=='undefined') new MutationObserver(check).observe(el,{childList:true,subtree:true});
  let tries=0; const poll=setInterval(()=>{ check(); if(adsterraLoaded||++tries>40) clearInterval(poll); },500);
}catch(e){} }
  if(typeof document!=='undefined'&&document.readyState==='loading') document.addEventListener('DOMContentLoaded',arm); else arm(); })();
function preload(k){ if(!native||!initialized||!plugin) return;
  plugin.loadAd({placementId:PLACEMENTS[k]}).then(()=>{ready[k]=true;emit(); if(k==='interstitial')tryLaunchAd();})
  .catch(()=>{ready[k]=false;emit(); setTimeout(()=>{if(native&&initialized&&!ready[k])preload(k);},15000);}); }
let wired=false;
function wire(){ if(wired||!plugin||!plugin.addListener) return; wired=true;
  plugin.addListener('initialized',()=>onInit());
  plugin.addListener('adLoaded',d=>{ if(!d)return;
    if(d.placementId===PLACEMENTS.rewarded)ready.rewarded=true;
    if(d.placementId===PLACEMENTS.interstitial){ready.interstitial=true; tryLaunchAd();} emit(); });
  plugin.addListener('bannerLoaded',()=>{bannerState='loaded';bannerShown=true;bannerError='';clearTimeout(bannerRetryTimer);updateFallback();emit();});
  plugin.addListener('bannerShown',()=>{bannerState='shown';bannerShown=true;updateFallback();emit();});
  plugin.addListener('bannerFailedToLoad',d=>{bannerState='failed';bannerShown=false;bannerError=(d&&(d.error||d.message))||'no fill';updateFallback();emit();scheduleBannerRetry();});
  plugin.addListener('adFailedToLoad',d=>{ if(!d)return;
    if(d.placementId===PLACEMENTS.rewarded)ready.rewarded=false;
    if(d.placementId===PLACEMENTS.interstitial)ready.interstitial=false; emit(); }); }
function scheduleBannerRetry(){ clearTimeout(bannerRetryTimer);
  bannerRetryTimer=setTimeout(()=>{ if(bannerWanted&&initialized&&bannerState!=='shown'&&bannerState!=='loaded')applyBanner(); },15000); }
function applyBanner(){ updateFallback(); if(!native||!plugin) return;
  if(bannerWanted&&initialized&&bannerState!=='shown'&&bannerState!=='loaded'&&bannerState!=='loading'){
    bannerState='loading'; bannerTries++; emit();
    plugin.showBanner({placementId:PLACEMENTS.banner})
      .then(()=>{ if(bannerState==='loading')bannerState='loaded'; bannerShown=true; updateFallback(); emit(); })
      .catch(e=>{ bannerState='failed'; bannerShown=false; bannerError=String((e&&e.message)||e||'no fill'); updateFallback(); emit(); scheduleBannerRetry(); }); }
  else if(!bannerWanted&&(bannerShown||bannerState==='loaded'||bannerState==='shown')){ bannerShown=false; bannerState='hidden'; clearTimeout(bannerRetryTimer);
    try{plugin.hideBanner();}catch(e){} updateFallback(); emit(); } }
function onInit(){ if(initialized)return; initialized=true; attempts=0;
  preload('rewarded'); preload('interstitial'); applyBanner(); emit(); tryLaunchAd(); }
async function tryLaunchAd(){ if(launchAdDone||launchAdShowing||!native||!initialized||!plugin) return;
  if(!ready.interstitial){ if(launchTries<10){launchTries++; setTimeout(tryLaunchAd,3000);} return; }
  launchAdDone=true; launchAdShowing=true; ready.interstitial=false; emit();
  try{ await showVideoAd(PLACEMENTS.interstitial); }catch(e){}
  lastInterstitialAt=Date.now(); launchAdShowing=false; preload('interstitial'); emit(); }
export function initAds(){ refresh();
  if(!native) return Promise.resolve(false);
  if(!plugin){ if(attempts<5){attempts++; setTimeout(()=>{initPromise=null;initAds();},5000*attempts);} return Promise.resolve(false); }
  if(initialized) return Promise.resolve(true);
  if(initPromise) return initPromise;
  wire();
  let p; try{p=plugin.initialize({gameId:GAME_ID,testMode:TEST_MODE});}catch(e){p=Promise.reject(e);}
  const timed=Promise.race([Promise.resolve(p),new Promise((_,rej)=>setTimeout(()=>rej(new Error('init timeout')),15000))]);
  initPromise=timed.then(()=>{initPromise=null;onInit();return true;}).catch(err=>{
    initError=String((err&&err.message)||err); console.warn('[TurboRacing] Unity Ads init failed',err); emit(); initPromise=null; attempts++;
    setTimeout(()=>{if(!initialized)initAds();},Math.min(60000,5000*Math.pow(2,attempts-1))); return false; });
  return initPromise; }
export function adsOnScreen(name){ bannerWanted=MENU_SCREENS.has(name); refresh(); applyBanner();
  if(native&&!initialized&&!initPromise) initAds(); }
export function adsHideBanner(){ bannerWanted=false; applyBanner(); }
export function onAdsChange(fn){ if(typeof fn==='function')listeners.push(fn); }
export function rewardedReady(){ return native&&initialized&&ready.rewarded; }
export async function showRewarded(markFinish=true){ if(!rewardedReady()) return false;
  ready.rewarded=false; emit();
  try{ const r=await showVideoAd(PLACEMENTS.rewarded);
    const done=!!(r&&r.completed); if(done&&markFinish)rewardedThisFinish=true; preload('rewarded'); return done;
  }catch(e){ preload('rewarded'); return false; } }
function racesFinished(){ try{return Math.max(0,parseInt(localStorage.getItem(KEY),10)||0);}catch(e){return 0;} }
export function noteRaceFinished(){ rewardedThisFinish=false;
  const n=racesFinished()+1; try{localStorage.setItem(KEY,String(n));}catch(e){} return n; }
export async function maybeShowInterstitial(){ const n=racesFinished();
  if(!native||!initialized||!ready.interstitial||n<3||n%3!==0||rewardedThisFinish||Date.now()-lastInterstitialAt<60000) return false;
  ready.interstitial=false; emit();
  try{ const r=await showVideoAd(PLACEMENTS.interstitial);
    lastInterstitialAt=Date.now(); preload('interstitial'); return !!(r&&r.completed);
  }catch(e){ preload('interstitial'); return false; } }
export const ADS_CONFIG={GAME_ID,PLACEMENTS,TEST_MODE};
