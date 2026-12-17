// Turbo Racing — Unity Ads (v3.1.1)
// Banner: menu screens only. Rewarded: double coins on finish screen.
// Interstitial: after every 3rd finished race (on leaving finish screen).
// Reward granted ONLY on SDK COMPLETED. Web: complete no-op.
const GAME_ID = '800538731';
const TEST_MODE = false;
const PLACEMENTS = { banner:'BP_Banner_Android', rewarded:'BP_Rewarded_Android', interstitial:'BP_Interstitial_Android' };
const MENU_SCREENS = new Set(['menu','levels','garage','shop','prerace','settings']);
const KEY='turbo-racing-ads-races-finished';
let plugin=null, native=false, initialized=false, initPromise=null, attempts=0;
let ready={rewarded:false,interstitial:false}, bannerWanted=false, bannerShown=false, rewardedThisFinish=false;
let bannerState='idle', bannerError='', bannerRetryTimer=null, bannerTries=0, initError='';
const listeners=[];
function detect(){ try{ const c=window.Capacitor; if(!c) return null;
  const isN=typeof c.isNativePlatform==='function'?c.isNativePlatform():(c.platform&&c.platform!=='web');
  if(!isN) return null;
  if(typeof c.isPluginAvailable==='function'&&!c.isPluginAvailable('UnityAds')) return null;
  return (c.Plugins&&c.Plugins.UnityAds)||null; }catch(e){return null;} }
function refresh(){ try{const c=window.Capacitor; native=!!c&&(typeof c.isNativePlatform==='function'?c.isNativePlatform():(c.platform&&c.platform!=='web'));}catch(e){} plugin=detect(); return native; }
function emit(){ listeners.slice().forEach(f=>{try{f()}catch(e){}}); }
function preload(k){ if(!native||!initialized||!plugin) return;
  plugin.loadAd({placementId:PLACEMENTS[k]}).then(()=>{ready[k]=true;emit();})
  .catch(()=>{ready[k]=false;emit(); setTimeout(()=>{if(native&&initialized&&!ready[k])preload(k);},15000);}); }
let wired=false;
function wire(){ if(wired||!plugin||!plugin.addListener) return; wired=true;
  plugin.addListener('initialized',()=>onInit());
  plugin.addListener('adLoaded',d=>{ if(!d)return;
    if(d.placementId===PLACEMENTS.rewarded)ready.rewarded=true;
    if(d.placementId===PLACEMENTS.interstitial)ready.interstitial=true; emit(); });
  plugin.addListener('bannerLoaded',()=>{bannerState='loaded';bannerShown=true;bannerError='';clearTimeout(bannerRetryTimer);emit();});
  plugin.addListener('bannerShown',()=>{bannerState='shown';bannerShown=true;emit();});
  plugin.addListener('bannerFailedToLoad',d=>{bannerState='failed';bannerShown=false;bannerError=(d&&(d.error||d.message))||'no fill';emit();scheduleBannerRetry();});
  plugin.addListener('adFailedToLoad',d=>{ if(!d)return;
    if(d.placementId===PLACEMENTS.rewarded)ready.rewarded=false;
    if(d.placementId===PLACEMENTS.interstitial)ready.interstitial=false; emit(); }); }
function scheduleBannerRetry(){ clearTimeout(bannerRetryTimer);
  bannerRetryTimer=setTimeout(()=>{ if(bannerWanted&&initialized&&bannerState!=='shown'&&bannerState!=='loaded')applyBanner(); },15000); }
function applyBanner(){ if(!native||!plugin) return;
  if(bannerWanted&&initialized&&bannerState!=='shown'&&bannerState!=='loaded'&&bannerState!=='loading'){
    bannerState='loading'; bannerTries++; emit();
    plugin.showBanner({placementId:PLACEMENTS.banner})
      .then(()=>{ if(bannerState==='loading')bannerState='loaded'; bannerShown=true; emit(); })
      .catch(e=>{ bannerState='failed'; bannerShown=false; bannerError=String((e&&e.message)||e||'no fill'); emit(); scheduleBannerRetry(); }); }
  else if(!bannerWanted&&(bannerShown||bannerState==='loaded'||bannerState==='shown')){ bannerShown=false; bannerState='hidden'; clearTimeout(bannerRetryTimer);
    try{plugin.hideBanner();}catch(e){} emit(); } }
function onInit(){ if(initialized)return; initialized=true; attempts=0;
  preload('rewarded'); preload('interstitial'); applyBanner(); emit(); }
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
export async function showRewarded(){ if(!rewardedReady()) return false;
  ready.rewarded=false; emit();
  try{ const r=await plugin.showAd({placementId:PLACEMENTS.rewarded});
    const done=!!(r&&r.completed); if(done)rewardedThisFinish=true; preload('rewarded'); return done;
  }catch(e){ preload('rewarded'); return false; } }
function racesFinished(){ try{return Math.max(0,parseInt(localStorage.getItem(KEY),10)||0);}catch(e){return 0;} }
export function noteRaceFinished(){ rewardedThisFinish=false;
  const n=racesFinished()+1; try{localStorage.setItem(KEY,String(n));}catch(e){} return n; }
export async function maybeShowInterstitial(){ const n=racesFinished();
  if(!native||!initialized||!ready.interstitial||n<3||n%3!==0||rewardedThisFinish) return false;
  ready.interstitial=false; emit();
  try{ const r=await plugin.showAd({placementId:PLACEMENTS.interstitial});
    preload('interstitial'); return !!(r&&r.completed);
  }catch(e){ preload('interstitial'); return false; } }
export function adsStatus(){ refresh();
  if(!native) return 'Ads: Web (no ads)';
  return `Ads: bridge=yes plugin=${plugin?'yes':'no'} init=${initialized} banner=${bannerState}${bannerError?' ('+bannerError+')':''} tries=${bannerTries} rewarded=${ready.rewarded?'ready':'loading'} interstitial=${ready.interstitial?'ready':'loading'}${initError&&!initialized?' initError='+initError:''}`; }
export const ADS_CONFIG={GAME_ID,PLACEMENTS,TEST_MODE};
