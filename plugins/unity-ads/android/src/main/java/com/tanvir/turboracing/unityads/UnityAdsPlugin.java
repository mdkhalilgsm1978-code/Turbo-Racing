package com.tanvir.turboracing.unityads;

import android.app.Activity;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.unity3d.ads.InitializationConfiguration;
import com.unity3d.ads.InitializationListener;
import com.unity3d.ads.UnityAdsError;
import com.unity3d.ads.IUnityAdsLoadListener;
import com.unity3d.ads.IUnityAdsShowListener;
import com.unity3d.ads.UnityAds;
import com.unity3d.ads.metadata.MetaData;
import com.unity3d.services.banners.BannerErrorInfo;
import com.unity3d.services.banners.BannerView;
import com.unity3d.services.banners.UnityBannerSize;

import android.os.Handler;
import android.os.Looper;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/**
 * Turbo Racing — Unity Ads Capacitor plugin (Android).
 *
 * JS API (window.Capacitor.Plugins.UnityAds):
 *   initialize({ gameId, testMode })      -> { initialized, version }
 *   loadAd({ placementId })               -> { placementId, loaded }
 *   showAd({ placementId })               -> { placementId, completed, state }
 *   isReady({ placementId })              -> { placementId, ready }
 *   showBanner({ placementId })           -> { placementId, shown }
 *   hideBanner()                          -> { hidden }
 * Events: adLoaded, adFailedToLoad, adShown, adCompleted, adFailedToShow,
 *         bannerLoaded, bannerFailedToLoad, bannerClicked.
 *
 * showAd resolves ONLY from the SDK show-complete callback, with
 * completed=true exclusively for UnityAdsShowCompletionState.COMPLETED,
 * so JS can never grant a rewarded reward for a skipped/failed ad.
 */
@CapacitorPlugin(name = "UnityAds")
public class UnityAdsPlugin extends Plugin {

    private static final String TAG = "TURBO_RACING_UNITY_ADS";

    private boolean initialized = false;
    private boolean initInFlight = false;
    private int initAttempts = 0;
    private String lastInitError = "";
    private final List<PluginCall> pendingInitCalls = new ArrayList<>();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Runnable initTimeoutRunnable = null;
    private static final long INIT_TIMEOUT_MS = 20000;
    private final Set<String> loadedPlacements = new HashSet<>();
    private final Set<String> loadingPlacements = new HashSet<>();
    private final Map<String, PluginCall> pendingShowCalls = new HashMap<>();
    private final Map<String, PluginCall> pendingLoadCalls = new HashMap<>();

    private BannerView bannerView = null;
    private String bannerPlacementId = null;
    private boolean bannerWanted = false;
    private PluginCall pendingBannerCall = null;

    @Override
    public void load() {
        super.load();
        Log.i(TAG, "Native plugin registered: UnityAds (bridge connected)");
    }

    /* ------------------------------------------------------------ init */

    @PluginMethod
    public void initialize(final PluginCall call) {
        final String gameId = call.getString("gameId");
        final boolean testMode = Boolean.TRUE.equals(call.getBoolean("testMode", true));
        if (gameId == null || gameId.isEmpty()) {
            call.reject("gameId is required");
            return;
        }
        if (initialized || UnityAds.isInitialized()) {
            initialized = true;
            JSObject ret = new JSObject();
            ret.put("initialized", true);
            ret.put("version", UnityAds.getVersion());
            call.resolve(ret);
            return;
        }
        final Activity activity = getActivity();
        if (activity == null) {
            call.reject("No activity available");
            return;
        }
        synchronized (this) {
            if (initInFlight) {
                // Single-flight: join the running attempt, never call
                // UnityAds.initialize twice concurrently (SDK drops the
                // second listener, which can hang JS forever).
                call.setKeepAlive(true);
                pendingInitCalls.add(call);
                Log.i(TAG, "initialize joined in-flight attempt");
                return;
            }
            initInFlight = true;
            initAttempts++;
            call.setKeepAlive(true);
            pendingInitCalls.add(call);
        }
        // Watchdog: if the SDK callback never fires, fail the calls so JS
        // can show the error and retry with a fresh initialize.
        initTimeoutRunnable = new Runnable() {
            @Override public void run() {
                List<PluginCall> pending;
                synchronized (UnityAdsPlugin.this) {
                    if (!initInFlight) return;
                    if (UnityAds.isInitialized()) { completeInit(); return; }
                    initInFlight = false;
                    pending = new ArrayList<>(pendingInitCalls);
                    pendingInitCalls.clear();
                }
                lastInitError = "TIMEOUT after " + INIT_TIMEOUT_MS + "ms";
                Log.w(TAG, "Unity Ads init timeout after " + INIT_TIMEOUT_MS + "ms");
                JSObject data = new JSObject();
                data.put("error", "TIMEOUT");
                data.put("message", "init timeout — retrying");
                notifyListeners("initializationFailed", data);
                for (PluginCall c : pending) {
                    c.reject("init timeout — retrying");
                    c.setKeepAlive(false);
                }
            }
        };
        mainHandler.postDelayed(initTimeoutRunnable, INIT_TIMEOUT_MS);
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    UnityAds.setDebugMode(testMode);
                    // Privacy/consent metadata BEFORE initialize (newer SDK
                    // docs require consent configured during init; missing
                    // consent can stall initialization).
                    try {
                        android.content.Context appCtx = activity.getApplicationContext();
                        MetaData gdpr = new MetaData(appCtx);
                        gdpr.set("gdpr.consent", true);
                        gdpr.commit();
                        MetaData privacy = new MetaData(appCtx);
                        privacy.set("privacy.consent", true);
                        privacy.commit();
                    } catch (Exception e) {
                        Log.w(TAG, "consent metadata failed: " + e.getMessage());
                    }
                    try { UnityAds.setUserConsent(Boolean.TRUE); } catch (Exception ignored) {}
                    Log.i(TAG, "UnityAds.initialize (InitializationConfiguration) gameId=" + gameId
                        + " testMode=" + testMode + " sdk=" + UnityAds.getVersion()
                        + " attempt=" + initAttempts);
                    // NEW API (SDK 4.22): old initialize(Context,gameId,testMode,listener)
                    // is deprecated; its callback never fired on the test device.
                    InitializationConfiguration config =
                        new InitializationConfiguration.Builder(gameId.trim())
                            .withContext(activity.getApplicationContext())
                            .withTestMode(testMode)
                            .build();
                    UnityAds.initialize(config, new InitializationListener() {
                        @Override
                        public void onInitializationComplete(UnityAdsError error) {
                            if (error == null) {
                                completeInit();
                            } else {
                                failInit("Unity Ads init failed: " + error.getCode()
                                             + " " + error.getMessage(),
                                         String.valueOf(error.getCode()), error.getMessage());
                            }
                        }
                    });
                } catch (Exception e) {
                    failInit("Unity Ads init exception: " + e.getMessage(), "EXCEPTION", e.getMessage());
                }
            }
        });
    }

    private void completeInit() {
        List<PluginCall> pending;
        synchronized (this) {
            initialized = true;
            initInFlight = false;
            pending = new ArrayList<>(pendingInitCalls);
            pendingInitCalls.clear();
        }
        if (initTimeoutRunnable != null) mainHandler.removeCallbacks(initTimeoutRunnable);
        Log.i(TAG, "Unity Ads initialized");
        JSObject ret = new JSObject();
        ret.put("initialized", true);
        ret.put("version", UnityAds.getVersion());
        notifyListeners("initialized", ret);
        for (PluginCall c : pending) { c.resolve(ret); c.setKeepAlive(false); }
    }

    private void failInit(String rejectMsg, String error, String message) {
        List<PluginCall> pending;
        synchronized (this) {
            initInFlight = false;
            pending = new ArrayList<>(pendingInitCalls);
            pendingInitCalls.clear();
        }
        if (initTimeoutRunnable != null) mainHandler.removeCallbacks(initTimeoutRunnable);
        lastInitError = rejectMsg;
        Log.w(TAG, rejectMsg);
        JSObject data = new JSObject();
        data.put("error", error);
        data.put("message", message);
        notifyListeners("initializationFailed", data);
        for (PluginCall c : pending) { c.reject(rejectMsg); c.setKeepAlive(false); }
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("initialized", initialized || UnityAds.isInitialized());
        ret.put("initInFlight", initInFlight);
        ret.put("version", UnityAds.getVersion());
        ret.put("attempts", initAttempts);
        ret.put("lastError", lastInitError);
        call.resolve(ret);
    }

    /* -------------------------------------------------- load / show ads */

    @PluginMethod
    public void loadAd(final PluginCall call) {
        final String placementId = call.getString("placementId");
        if (placementId == null || placementId.isEmpty()) {
            call.reject("placementId is required");
            return;
        }
        if (loadedPlacements.contains(placementId)) {
            JSObject ret = new JSObject();
            ret.put("placementId", placementId);
            ret.put("loaded", true);
            call.resolve(ret);
            return;
        }
        call.setKeepAlive(true);
        synchronized (this) {
            PluginCall previous = pendingLoadCalls.put(placementId, call);
            if (previous != null && previous != call) {
                previous.reject("Superseded by a newer loadAd call");
                previous.setKeepAlive(false);
            }
        }
        loadPlacement(placementId);
    }

    private void loadPlacement(final String placementId) {
        if (!initialized && !UnityAds.isInitialized()) {
            failPendingLoad(placementId, "Unity Ads is not initialized");
            return;
        }
        synchronized (this) {
            if (loadingPlacements.contains(placementId)) return;
            loadingPlacements.add(placementId);
        }
        try {
            UnityAds.load(placementId, new IUnityAdsLoadListener() {
                @Override
                public void onUnityAdsAdLoaded(String loadedId) {
                    synchronized (UnityAdsPlugin.this) {
                        loadingPlacements.remove(loadedId);
                        loadedPlacements.add(loadedId);
                    }
                    Log.i(TAG, "Ad loaded: " + loadedId);
                    JSObject data = new JSObject();
                    data.put("placementId", loadedId);
                    data.put("loaded", true);
                    notifyListeners("adLoaded", data);
                    PluginCall pending;
                    synchronized (UnityAdsPlugin.this) {
                        pending = pendingLoadCalls.remove(loadedId);
                    }
                    if (pending != null) {
                        pending.resolve(data);
                        pending.setKeepAlive(false);
                    }
                }

                @Override
                public void onUnityAdsFailedToLoad(String failedId,
                        UnityAds.UnityAdsLoadError error, String message) {
                    synchronized (UnityAdsPlugin.this) {
                        loadingPlacements.remove(failedId);
                        loadedPlacements.remove(failedId);
                    }
                    Log.w(TAG, "Ad failed to load " + failedId + ": " + error + " " + message);
                    JSObject data = new JSObject();
                    data.put("placementId", failedId);
                    data.put("error", String.valueOf(error));
                    data.put("message", message);
                    notifyListeners("adFailedToLoad", data);
                    failPendingLoad(failedId, "Failed to load " + failedId + ": " + error);
                }
            });
        } catch (Exception e) {
            synchronized (this) {
                loadingPlacements.remove(placementId);
            }
            failPendingLoad(placementId, "load exception: " + e.getMessage());
        }
    }

    private void failPendingLoad(String placementId, String message) {
        PluginCall pending;
        synchronized (this) {
            pending = pendingLoadCalls.remove(placementId);
        }
        if (pending != null) {
            pending.reject(message);
            pending.setKeepAlive(false);
        }
    }

    @PluginMethod
    public void isReady(PluginCall call) {
        String placementId = call.getString("placementId");
        JSObject ret = new JSObject();
        ret.put("placementId", placementId);
        ret.put("ready", placementId != null && loadedPlacements.contains(placementId));
        ret.put("initialized", initialized || UnityAds.isInitialized());
        call.resolve(ret);
    }

    @PluginMethod
    public void showAd(final PluginCall call) {
        final String placementId = call.getString("placementId");
        if (placementId == null || placementId.isEmpty()) {
            call.reject("placementId is required");
            return;
        }
        if (!loadedPlacements.contains(placementId)) {
            // Never fake a show: kick a (re)load and tell JS it was not ready.
            loadPlacement(placementId);
            call.reject("Ad not ready: " + placementId);
            return;
        }
        final Activity activity = getActivity();
        if (activity == null) {
            call.reject("No activity available");
            return;
        }
        call.setKeepAlive(true);
        synchronized (this) {
            PluginCall previous = pendingShowCalls.put(placementId, call);
            if (previous != null && previous != call) {
                previous.reject("Superseded by a newer showAd call");
                previous.setKeepAlive(false);
            }
        }
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    UnityAds.show(activity, placementId, new IUnityAdsShowListener() {
                        @Override
                        public void onUnityAdsShowFailure(String failedId,
                                UnityAds.UnityAdsShowError error, String message) {
                            Log.w(TAG, "Ad show failed " + failedId + ": " + error + " " + message);
                            synchronized (UnityAdsPlugin.this) {
                                loadedPlacements.remove(failedId);
                            }
                            JSObject data = new JSObject();
                            data.put("placementId", failedId);
                            data.put("error", String.valueOf(error));
                            data.put("message", message);
                            notifyListeners("adFailedToShow", data);
                            PluginCall pending = takePendingShow(failedId);
                            if (pending != null) {
                                JSObject ret = new JSObject();
                                ret.put("placementId", failedId);
                                ret.put("completed", false);
                                ret.put("state", "FAILED");
                                pending.resolve(ret);
                                pending.setKeepAlive(false);
                            }
                            loadPlacement(failedId); // preload the next one
                        }

                        @Override
                        public void onUnityAdsShowStart(String shownId) {
                            JSObject data = new JSObject();
                            data.put("placementId", shownId);
                            notifyListeners("adShown", data);
                        }

                        @Override
                        public void onUnityAdsShowClick(String clickedId) {
                            JSObject data = new JSObject();
                            data.put("placementId", clickedId);
                            notifyListeners("adClicked", data);
                        }

                        @Override
                        public void onUnityAdsShowComplete(String completedId,
                                UnityAds.UnityAdsShowCompletionState state) {
                            boolean completed =
                                state == UnityAds.UnityAdsShowCompletionState.COMPLETED;
                            Log.i(TAG, "Ad completed " + completedId + ": " + state);
                            if (completed) Log.i(TAG, "Reward granted for " + completedId);
                            synchronized (UnityAdsPlugin.this) {
                                loadedPlacements.remove(completedId);
                            }
                            JSObject data = new JSObject();
                            data.put("placementId", completedId);
                            data.put("completed", completed);
                            data.put("state", String.valueOf(state));
                            notifyListeners("adCompleted", data);
                            PluginCall pending = takePendingShow(completedId);
                            if (pending != null) {
                                pending.resolve(data);
                                pending.setKeepAlive(false);
                            }
                            loadPlacement(completedId); // preload the next one
                        }
                    });
                } catch (Exception e) {
                    PluginCall pending = takePendingShow(placementId);
                    if (pending != null) {
                        pending.reject("show exception: " + e.getMessage());
                        pending.setKeepAlive(false);
                    }
                }
            }
        });
    }

    private PluginCall takePendingShow(String placementId) {
        synchronized (this) {
            return pendingShowCalls.remove(placementId);
        }
    }

    /* ------------------------------------------------------------ banner */

    @PluginMethod
    public void showBanner(final PluginCall call) {
        final String placementId = call.getString("placementId");
        if (placementId == null || placementId.isEmpty()) {
            call.reject("placementId is required");
            return;
        }
        final Activity activity = getActivity();
        if (activity == null) {
            call.reject("No activity available");
            return;
        }
        bannerWanted = true;
        call.setKeepAlive(true);
        if (pendingBannerCall != null && pendingBannerCall != call) {
            pendingBannerCall.reject("Superseded by a newer showBanner call");
            pendingBannerCall.setKeepAlive(false);
        }
        pendingBannerCall = call;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (bannerView != null && placementId.equals(bannerPlacementId)) {
                        // Reuse the existing banner even if currently GONE
                        // (hidden during gameplay): destroying + reloading on
                        // every return to menu risks fresh no-fill and delays.
                        // A failed banner is already destroyed in
                        // onBannerFailedToLoad, so a surviving view is loaded
                        // or loading. Resolve the pending call too (previously
                        // it hung forever on this path).
                        bannerView.setVisibility(View.VISIBLE);
                        bannerView.bringToFront();
                        bannerView.requestLayout();
                        JSObject data = new JSObject();
                        data.put("placementId", bannerPlacementId);
                        data.put("shown", true);
                        resolvePendingBanner(data);
                        return;
                    }
                    destroyBannerView();
                    bannerPlacementId = placementId;
                    bannerView = new BannerView(activity, placementId, new UnityBannerSize(320, 50));
                    bannerView.setListener(new BannerView.IListener() {
                        @Override
                        public void onBannerLoaded(BannerView view) {
                            Log.i(TAG, "Banner loaded: " + bannerPlacementId);
                            if (bannerWanted && view != null) {
                                view.setVisibility(View.VISIBLE);
                                view.bringToFront();
                                view.requestLayout();
                                view.invalidate();
                            }
                            JSObject data = new JSObject();
                            data.put("placementId", bannerPlacementId);
                            data.put("shown", bannerWanted);
                            notifyListeners("bannerLoaded", data);
                            resolvePendingBanner(data);
                        }

                        @Override
                        public void onBannerShown(BannerView view) {
                            Log.i(TAG, "Banner shown: " + bannerPlacementId);
                            JSObject data = new JSObject();
                            data.put("placementId", bannerPlacementId);
                            notifyListeners("bannerShown", data);
                        }

                        @Override
                        public void onBannerFailedToLoad(BannerView view, BannerErrorInfo errorInfo) {
                            String message = errorInfo != null ? errorInfo.errorMessage : "unknown";
                            Log.w(TAG, "Banner failed: " + message);
                            JSObject data = new JSObject();
                            data.put("placementId", bannerPlacementId);
                            data.put("message", message);
                            notifyListeners("bannerFailedToLoad", data);
                            destroyBannerView(); // recreate fresh on retry
                            PluginCall pending = pendingBannerCall;
                            pendingBannerCall = null;
                            if (pending != null) {
                                pending.reject("Banner failed to load: " + message);
                                pending.setKeepAlive(false);
                            }
                        }

                        @Override
                        public void onBannerClick(BannerView view) {
                            JSObject data = new JSObject();
                            data.put("placementId", bannerPlacementId);
                            notifyListeners("bannerClicked", data);
                        }

                        @Override
                        public void onBannerLeftApplication(BannerView view) {
                            JSObject data = new JSObject();
                            data.put("placementId", bannerPlacementId);
                            notifyListeners("bannerLeftApplication", data);
                        }
                    });
                    // Explicit 320x50dp size (not WRAP_CONTENT): guarantees
                    // the banner gets a real layout area at the bottom of
                    // the decor view even before creative content measures.
                    float density = activity.getResources().getDisplayMetrics().density;
                    FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                        Math.round(320 * density),
                        Math.round(50 * density));
                    params.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
                    ViewGroup decor = (ViewGroup) activity.getWindow().getDecorView();
                    bannerView.setElevation(100f);
                    decor.addView(bannerView, params);
                    bannerView.setVisibility(View.INVISIBLE); // until loaded
                    bannerView.load();
                } catch (Exception e) {
                    PluginCall pending = pendingBannerCall;
                    pendingBannerCall = null;
                    if (pending != null) {
                        pending.reject("showBanner exception: " + e.getMessage());
                        pending.setKeepAlive(false);
                    }
                }
            }
        });
    }

    private void resolvePendingBanner(JSObject data) {
        PluginCall pending = pendingBannerCall;
        pendingBannerCall = null;
        if (pending != null) {
            pending.resolve(data);
            pending.setKeepAlive(false);
        }
    }

    @PluginMethod
    public void hideBanner(PluginCall call) {
        bannerWanted = false;
        final Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (bannerView != null) {
                        bannerView.setVisibility(View.GONE);
                    }
                }
            });
        }
        JSObject ret = new JSObject();
        ret.put("hidden", true);
        call.resolve(ret);
    }

    private void destroyBannerView() {
        if (bannerView != null) {
            try {
                ViewGroup parent = (ViewGroup) bannerView.getParent();
                if (parent != null) parent.removeView(bannerView);
                bannerView.destroy();
            } catch (Exception e) {
                Log.w(TAG, "Banner destroy failed: " + e.getMessage());
            }
            bannerView = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        final Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    destroyBannerView();
                }
            });
        }
        super.handleOnDestroy();
    }
}
