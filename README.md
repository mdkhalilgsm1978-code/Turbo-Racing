# 🌴 Golden Village Racing

A complete 3D car racing game for Android, built with **Three.js** (3D rendering),
**cannon-es** (physics), **GSAP** (UI animations), **Vite** (bundling) and
**Capacitor** (Android wrapper). GitHub Actions builds a signed release APK and
publishes it to GitHub Releases automatically. The game works fully offline,
with no login and no paid assets — every 3D model is generated from code and
the fonts are bundled in the repo.

## What's new in v3.0.0 — Golden Village Classic Racing

- Complete theme change: warm Bengal countryside instead of neon —
  coconut palms, banana/mango trees, bamboo groves, thatched huts,
  rice paddies, a flowing river with boats and wooden bridges
- 3 worlds renamed: **Shonar Gram**, **Nodir Char**, **Sheet er Gram**;
  time-of-day moods per level (sunrise / noon / golden hour / lantern
  night) plus rain, dust wind and snow
- 6 vintage cars (1920s tourer → old pickup) with round chrome
  headlights, whitewall tires, spoked wheels, leather interior,
  license plate with your profile name, and a "poo-poo" horn
- Wooden signboard UI, aged-paper panels, brass badges, vintage
  fonts (Rye + Roboto Slab) and an **English / বাংলা** language switch
- Player profile (name + avatar), finishing a race unlocks the next
  level, balanced tilt steering, hardened in-app update check
- Village audio: birds, river, wind, flute + dotara + tabla music,
  wooden button thuds — all procedural, still fully offline

## Features (v2.0.0)

- **30 levels across 3 worlds** — Neon City 🌆, Desert Dunes 🏜️ and Snowy
  Mountain 🏔️ — each with **4 track layouts** (12 total, 24 with reverse
  direction), night races, and rain / sandstorm / snow weather
- **Star goals** on every level (finish position, coin collection %, target
  time); earn at least 1 star to unlock the next level
- **Boss races** on levels 10, 20 and 30 against one very fast named rival
  (VEX, SAHARA, FROST)
- **6 unlockable cars** (Spark Hatch → Aurora One), each with its own body style
- **Upgrades**: 5 stats (top speed, acceleration, handling, nitro, brakes) ×
  10 levels per car, with animated stat bars and before → after numbers
- **Customization**: special paints (metallic gold, chrome, carbon…), rims,
  neon underglow and spoilers — buy once, use on every car, live garage preview
  with drag-to-rotate turntable
- **Coin collecting on track**: spinning golden coins in lines and arcs, rare
  blue gems (worth 10) hidden on risky lines, combo multiplier up to x5,
  coins fly into the HUD counter
- **Player XP and Player Level 1–50** with coin/gem level-up rewards
- **18 achievements** with claimable coin/gem rewards and progress bars
- **Daily free spin wheel** in the shop
- **Race mode** vs 5 AI opponents (Easy / Medium / Hard) that follow the
  racing line, avoid walls and each other; **Time Trial** with best-lap saving
- Arcade physics: acceleration, braking, **drifting**, **nitro boost** (refills
  slowly, faster while drifting), collisions with cars and walls
- **Neon glassmorphism UI** animated with GSAP: splash screen, winding level
  map, garage, shop, pre-race preview, circular speedometer HUD with curved
  nitro bar, minimap, speed-lines effect, sequential star celebration
- Countdown 3-2-1-GO, pause menu, wrong-way warning, final-lap banner,
  haptic vibration on pickups and impacts
- Progress (coins, gems, cars, upgrades, stars, best times, settings) saved in
  `localStorage`, with a reset-progress option; v1 saves migrate automatically
- **Controls**: large touch buttons (steer, gas, brake, nitro) or tilt steering;
  keyboard for browser testing (arrows/WASD, Space = brake, Shift = nitro,
  C = camera, P/Esc = pause); landscape locked
- Chase camera + hood camera with speed-sensitive FOV, shadows, fog, tire
  smoke, nitro flames and weather particles
- Graphics quality Low / Medium / High (Low runs smoothly on budget phones)
- Sounds generated with the Web Audio API: engine pitch by speed, tire screech,
  collisions, coin/combo chimes, per-world music themes, volume sliders
- **In-app update check**: on launch the game asks the GitHub Releases API for
  the newest version and offers a download if one is available

## Project structure

```
Turbo-Racing/
├── .github/workflows/release.yml   # CI: signed APK -> GitHub Release
├── index.html                      # UI screens, HUD, touch controls
├── capacitor.config.json           # Capacitor app id / name
├── vite.config.js
├── package.json
├── src/
│   ├── main.js                     # entry point, render loop
│   ├── config.js                   # cars, worlds, levels, economy, tuning
│   ├── game.js                     # scene, showcase, races, particles
│   ├── trackBuilder.js             # spline -> road, scenery, coin placement
│   ├── carModel.js                 # 6 car bodies + customization from primitives
│   ├── carPhysics.js               # cannon-es arcade car controller
│   ├── coins.js                    # coin/gem field, combos, sparkles
│   ├── ai.js                       # AI opponents
│   ├── input.js                    # keyboard / touch / tilt
│   ├── audio.js                    # Web Audio sound engine
│   ├── ui.js                       # GSAP screens, HUD, popups
│   ├── save.js                     # localStorage save data (+ v1 migration)
│   ├── updateCheck.js              # GitHub Releases update check
│   ├── style.css                   # neon UI styles
│   └── assets/fonts/               # Orbitron + Russo One (bundled, offline)
└── android/                        # Capacitor Android project (Gradle)
```

## Test in a browser first

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
npm run dev
```

Open the printed URL (usually http://localhost:5173). Drive with the arrow keys
or WASD, Space = brake, Shift = nitro, C = camera, P = pause. The on-screen
touch buttons also work with the mouse.

## Build the Android APK with GitHub Actions

### 1. Create a signing keystore (one time)

You need a JDK installed. Run this and answer the questions; remember the
passwords and the alias you choose:

```bash
keytool -genkeypair -v -keystore release.keystore -alias upload \
  -keyalg RSA -keysize 2048 -validity 10000
```

Keep `release.keystore` somewhere safe and private — every future update must
be signed with the same key, or phones will refuse to install it over the old
version. **Never commit the keystore to the repo.**

### 2. Add the 4 repository secrets

In your GitHub repo go to **Settings → Secrets and variables → Actions →
New repository secret** and add:

| Secret | Value |
| --- | --- |
| `KEYSTORE_HEX` | Hex encoding of the keystore file (command below) |
| `KEYSTORE_PASSWORD` | The keystore password you set |
| `KEY_ALIAS` | The alias (e.g. `upload`) |
| `KEY_PASSWORD` | The key password (often the same as the keystore password) |

Create the hex value:

```bash
# macOS / Linux
xxd -p -c 0 release.keystore > keystore-hex.txt

# Windows PowerShell
[BitConverter]::ToString([IO.File]::ReadAllBytes("release.keystore")).Replace("-","").ToLower() | Set-Content keystore-hex.txt
```

Copy the whole contents of `keystore-hex.txt` into the `KEYSTORE_HEX` secret
(one long line, no spaces or line breaks). Hex is used instead of base64
because it survives copy-paste through the GitHub web UI more reliably; the
workflow decodes it with `xxd -r -p` and prints the decoded size and SHA-256
so you can verify it arrived intact.

### 3. Trigger a release build

Either push a version tag:

```bash
git tag v2.0.0
git push origin v2.0.0
```

…or, using only the GitHub website: open the **Actions** tab →
**Build & Release Android APK** → **Run workflow**, type the version
(e.g. `2.0.0`) and run it. You can also create the tag from
**Releases → Draft a new release → Choose a tag → Create new tag**.

The workflow installs Node and Java 17, runs `npm ci`, `npm run build` and
`npx cap sync android`, decodes the keystore, builds the signed release APK
with Gradle, and creates a GitHub Release with the APK attached.
`versionName` comes from the tag and `versionCode` is derived from it
(1.0.0 → 10000, 1.0.1 → 10001, 2.0.0 → 20000), so it always increases.

### 4. Install on your phone

Open the repo's **Releases** page on your phone, download
`TurboRacing-v2.0.0.apk`, and tap it to install. It installs over v1.0.0 and
keeps your saved progress. Android may ask you to allow installing from your
browser the first time — that is normal for APKs outside the Play Store.

> **Note on the in-app update check:** it reads the GitHub Releases API without
> a login, so the repository must be **public** for the update popup to work.
> On a private repo the game simply skips the check.

## Troubleshooting

- **`Secret KEYSTORE_HEX is missing`** — add the 4 secrets (step 2). Secret
  names are case-sensitive.
- **Keystore decode errors / wrong SHA-256 in the log** — the hex secret
  probably contains line breaks or spaces. Regenerate it as one line and paste
  it again.
- **`Keystore was tampered with, or password was incorrect`** —
  `KEYSTORE_PASSWORD` does not match the keystore. **`Failed to read key ...
  from store`** — `KEY_ALIAS` or `KEY_PASSWORD` is wrong.
- **`npm ci` fails with lockfile errors** — run `npm install` locally and commit
  the updated `package-lock.json`.
- **Gradle / Java errors** — the workflow pins Java 17 (required by Capacitor 6).
  If you upgrade Capacitor, check its Java requirement.
- **App installs but shows a blank screen** — make sure `npm run build`
  succeeded and `npx cap sync android` ran before the Gradle build (the
  workflow does both). Locally, run those two commands again.
- **Update popup never appears** — the repo must be public, and the latest
  release tag must be a higher version than the installed one.
- **New APK will not install over the old one** — it was signed with a
  different keystore. Always sign with the same keystore, or uninstall the old
  app first (you will lose saved progress).
