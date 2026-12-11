# 🏎️ Turbo Racing

A complete 3D car racing game for Android, built with **Three.js** (3D rendering),
**cannon-es** (physics), **Vite** (bundling) and **Capacitor** (Android wrapper).
GitHub Actions builds a signed release APK and publishes it to GitHub Releases
automatically. The game works fully offline, with no login and no paid assets —
every 3D model is generated from code.

## Features

- **Main menu**: Play, Time Trial, Select Car, Select Track, Settings, Quit
- **3 cars** (Falcon GT, Viper R, Titan X) with different speed / acceleration /
  handling, each with **3 colours**
- **3 tracks**: City Circuit, Desert Dash, Snow Peak — closed loops with curbs,
  barriers, scenery and a start/finish gantry
- **Race mode**: 3 laps vs **5 AI opponents** that follow the racing line, avoid
  walls and each other, and vary in skill (Easy / Medium / Hard)
- **Time Trial mode** with best-lap saving
- Arcade physics: acceleration, braking, **drifting**, **nitro boost** (bar
  refills slowly, faster while drifting), collisions with cars and walls
- HUD: speedometer, lap, position (e.g. 2/6), lap timer, best lap, **minimap**,
  nitro bar
- Countdown 3-2-1-GO, finish screen with position, times, coins earned,
  Restart / Next Track / Menu
- **Coins**: earn by finishing races, spend to unlock cars and tracks
- Progress (coins, unlocks, best times, settings) saved in `localStorage`
- Pause menu, wrong-way warning, final-lap banner
- **Controls**: large touch buttons (steer, gas, brake, nitro) or tilt steering;
  keyboard for browser testing (arrows/WASD, Space = brake, Shift = nitro,
  C = camera, P/Esc = pause); landscape locked
- Chase camera + hood camera, shadows, fog, tire smoke and nitro flame particles
- Graphics quality Low / Medium / High (Low runs smoothly on budget phones)
- Sounds generated with the Web Audio API: engine pitch by speed, tire screech,
  collisions, countdown beeps, background music, with volume sliders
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
│   ├── config.js                   # cars, tracks, difficulty, tuning
│   ├── game.js                     # scene, cameras, race logic, particles
│   ├── trackBuilder.js             # spline -> road, curbs, barriers, scenery
│   ├── carModel.js                 # cars built from primitives
│   ├── carPhysics.js               # cannon-es arcade car controller
│   ├── ai.js                       # AI opponents
│   ├── input.js                    # keyboard / touch / tilt
│   ├── audio.js                    # Web Audio sound engine
│   ├── ui.js                       # menus, HUD, pause/finish, update popup
│   ├── save.js                     # localStorage save data
│   ├── updateCheck.js              # GitHub Releases update check
│   └── style.css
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
| `KEYSTORE_BASE64` | Base64 of the keystore file (command below) |
| `KEYSTORE_PASSWORD` | The keystore password you set |
| `KEY_ALIAS` | The alias (e.g. `upload`) |
| `KEY_PASSWORD` | The key password (often the same as the keystore password) |

Create the base64 value:

```bash
# macOS / Linux
base64 -w 0 release.keystore > keystore-base64.txt

# Windows PowerShell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("release.keystore")) | Set-Content keystore-base64.txt
```

Copy the whole contents of `keystore-base64.txt` into the `KEYSTORE_BASE64`
secret (one long line, no spaces or line breaks).

### 3. Trigger a release build

Either push a version tag:

```bash
git tag v1.0.0
git push origin v1.0.0
```

…or, using only the GitHub website: open the **Actions** tab →
**Build & Release Android APK** → **Run workflow**, type the version
(e.g. `1.0.0`) and run it. You can also create the tag from
**Releases → Draft a new release → Choose a tag → Create new tag**.

The workflow installs Node and Java 17, runs `npm ci`, `npm run build` and
`npx cap sync android`, decodes the keystore, builds the signed release APK
with Gradle, and creates a GitHub Release with the APK attached.
`versionName` comes from the tag and `versionCode` is derived from it
(1.0.0 → 10000, 1.0.1 → 10001, 1.2.0 → 10200), so it always increases.

### 4. Install on your phone

Open the repo's **Releases** page on your phone, download
`TurboRacing-v1.0.0.apk`, and tap it to install. Android may ask you to allow
installing from your browser the first time — that is normal for APKs outside
the Play Store.

> **Note on the in-app update check:** it reads the GitHub Releases API without
> a login, so the repository must be **public** for the update popup to work.
> On a private repo the game simply skips the check.

## Troubleshooting

- **`Secret KEYSTORE_BASE64 is missing`** — add the 4 secrets (step 2). Secret
  names are case-sensitive.
- **`base64: invalid input` or keystore decode errors** — the base64 secret
  probably contains line breaks or spaces. Regenerate it as one line
  (`base64 -w 0`) and paste it again.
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
