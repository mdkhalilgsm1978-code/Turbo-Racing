/* @turboracing/unity-ads — JS registration stub.
   The game itself talks to window.Capacitor.Plugins.UnityAds directly
   (src/ads.js); this file exists so the package is a well-formed
   Capacitor plugin if it is ever imported from a bundler. */
import { registerPlugin } from '@capacitor/core';

const UnityAds = registerPlugin('UnityAds');

export { UnityAds };
