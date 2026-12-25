<p align="center">
  <img src="apps/mobile/assets/icon.png" width="120" alt="Waypoint logo: a dotted path leading to a mint diamond">
</p>

<h1 align="center">Waypoint</h1>

<p align="center"><b>A calm planner for busy, ADHD-ish heads.<br>It shows you one thing to do, and makes it easy to start.</b></p>

<p align="center">
  <a href="https://github.com/tanayprabhakar/waypoint/releases/latest">Android app</a> ·
  <a href="https://tanayprabhakar.github.io/waypoint/app/">Open in your browser</a> ·
  <a href="https://tanayprabhakar.github.io/waypoint/">See what it does</a> ·
  <a href="#for-developers">Build it yourself</a>
</p>

---

## The problem

Most to-do apps are built for people whose brains already work like a to-do app. If yours doesn't, they make things worse:

- **A long list freezes you.** Twenty open tasks look like one huge wall, so you pick none of them.
- **Starting is the hard part.** "Write report" is clear, but you can't find the first move.
- **Time slips away.** It's suddenly 6 pm and you're not sure where the day went.
- **Apps punish you.** A red "overdue" pile and a broken 40-day streak make you feel bad, and you stop opening the app.
- **Ideas get lost.** The thought you had in the shower is gone by the time you find the right app.

## How Waypoint helps

| When you feel… | Waypoint… |
|---|---|
| Overwhelmed by the list | Shows **one** task, the "Just this" card. The rest are tucked away until you want them. |
| Stuck at the start | Gives every task a **tiny start**, like "open the doc and write one sentence", plus a 5-minute timer. |
| Lost in time | Shows a **time-left bar**: how much of your day is left before bed. |
| Low on energy | Lets you tap **Low / Okay / High**, and suggests the easy, short things first on low days. |
| Guilty about yesterday | **Rolls unfinished tasks into today** by itself, or moves them to tomorrow in one tap. Nothing resets, and the rule is simply *don't miss two days in a row*. |
| Like you did nothing | Keeps a **Progress** page: everything you finished this week, because it's more than it feels like. |
| A thought is about to escape | Has a **+** button and a home-screen widget to save anything in two seconds. It suggests the right place, and you confirm with one tap. |

## What's inside

- **Today**: the one task to do, its tiny start, the time-left bar, energy buttons and one-tap habits.
- **Tasks**: Today, Upcoming, Someday and Goals. Bigger goals show only their next step. Tap a task to move it to another day.
- **Made a mistake?** Tap **⋯** on anything to turn it into a task, habit, note or idea, or delete it. **Undo** appears after every change.
- **Habits**: tap when you've done one, tap again to undo.
- **Notes**: notes and ideas in one searchable list. `#tags`, `[[links between notes]]`, link previews, and one old note resurfaced each day.
- **Progress** (top of Today): what you got done this week, the days you showed up, and one gentle pattern it noticed about you.
- **Home-screen widget**: your one task with **Done** and **Not now**, right on your home screen.
- **Desktop app (optional)**: the same planner on your computer, with keyboard shortcuts. Link it to your phone by scanning a QR code.

## Get Waypoint

| You have… | Best way | Widget | Sync with a computer |
|---|---|---|---|
| An Android phone | **The Android app** | Yes | Yes |
| An iPhone, or any laptop | **The web app**, in your browser | No | No (stays in that browser) |
| An iPhone and a Mac, and want the real app | **Install by cable** | No | Yes |

### Android

1. Download the `.apk` file from the [latest release](https://github.com/tanayprabhakar/waypoint/releases/latest).
2. Open it on your phone. Android asks you to allow installs from that app (your browser or Files). Allow it once.
3. Open **Waypoint**. It works straight away, offline, with nothing to sign up for.
4. Optional: long-press your home screen → **Widgets** → **Waypoint: Just this**.

### iPhone or laptop: the web app

Open **[tanayprabhakar.github.io/waypoint/app](https://tanayprabhakar.github.io/waypoint/app/)**. It's the same app, running in your browser.

- **iPhone:** in Safari, tap **Share → Add to Home Screen**. It then opens full-screen like a normal app, and works offline.
- **Laptop:** it switches to a desktop layout with a sidebar. Press **Ctrl/Cmd + K** to capture, **Ctrl/Cmd + Enter** to save, **Esc** to close, and **1–4** to switch screens. In Chrome or Edge you can also install it from the address bar.

Your data is saved in that browser on that device only. Clearing Safari's website data deletes it, and it doesn't sync anywhere.

### iPhone by cable (free, for people with a Mac)

Apple only lets apps onto an iPhone through the App Store, TestFlight, or a cable from a Mac. With a free Apple account:

1. Install **Xcode** from the Mac App Store and open it once. In **Xcode → Settings → Accounts**, add your Apple ID.
2. Plug in your iPhone, unlock it, and tap **Trust This Computer**.
3. On the iPhone, turn on **Settings → Privacy & Security → Developer Mode**, and restart when asked.
4. On the Mac, in this project folder, run:
   ```sh
   ./scripts/install-iphone.sh
   ```
5. The first time, the iPhone says "Untrusted Developer". Go to **Settings → General → VPN & Device Management**, tap your Apple ID and **Trust**.

With a free Apple account, the app stops opening after **7 days**. Run the script again to renew it; your data is kept. Home-screen widgets are Android-only for now.

## Your first five minutes

1. Tap **+** and write down everything on your mind, one line each. Dates and times are understood: "call mom tomorrow 10 min".
2. Check **Save as** (task, habit, note or idea), change it if it guessed wrong, and save.
3. Open **Today**. Do the one card, or tap **Not now**. That's the whole app.

## Use it on your computer too (optional)

Your phone works fully on its own. If you also want your phone's data on your computer, or a backup, run the small sync server on a computer on the same Wi-Fi. (This is different from the web app above: it syncs live with the Android or cable-installed iPhone app.)

```sh
npm install
npm run build -w web
npm run server        # prints http://<your-computer's-ip>:8787
```

Open that address on the computer, then on your phone tap **Settings** on Today → **Scan QR to link a computer**.

Desktop shortcuts: **Ctrl/Cmd + K** capture · **1–8** switch view · **← → ↑ ↓ N** sort the inbox.

## Privacy and security

- **Your data stays with you.** No accounts, no ads, no analytics, no cloud. Everything lives on your phone, and on your own computer if you link one.
- **Smart, but local.** Sorting uses simple rules plus a tiny model trained on your own choices, on your device.
- **Linking is safe by design.** Pairing codes work once and expire in a minute. Device tokens are 256-bit random values, and the server keeps only their hashes. Unlinking a device cuts it off immediately.
- **Link previews can't be turned against you.** The server fetches only public websites, and refuses anything on your home network, even through DNS tricks.
- **Locked-down app.** The only permission that asks you is the camera, for scanning the pairing QR code. Backups to other places are off.
- **One caveat:** sync between phone and computer is plain HTTP, which is fine on your home Wi-Fi. To sync over the internet, use [Tailscale](https://tailscale.com) or give the server a certificate (`ORBIT_TLS_CERT` and `ORBIT_TLS_KEY`).

Found a security problem? Please email tanayprabhakar10@gmail.com instead of opening a public issue.

---

## For developers

```
apps/mobile     Android app (Expo, React Native) and the home-screen widget
apps/web        Desktop web app (Vite, React)
packages/core   Shared logic: data model, capture parsing, scoring, insights, sync
server          Sync, QR pairing and link previews (Node, SQLite, WebSocket)
docs            The showcase page (GitHub Pages)
```

Needs Node 22.13 or newer.

```sh
npm install
npm test              # core logic and server
npm run typecheck     # every package
npm run mobile        # dev build in Expo Go
./scripts/build-web-app.sh   # the browser version, into docs/app (served by GitHub Pages)
```

### Build a signed release APK

Needs Java 17 and the Android SDK (`brew install openjdk@17 && brew install --cask android-commandlinetools` on a Mac).

```sh
WAYPOINT_KEYSTORE=~/keys/waypoint-release.jks \
WAYPOINT_KEY_ALIAS=waypoint \
WAYPOINT_KEYSTORE_PASSWORD_FILE=~/keys/password.txt \
./scripts/build-apk.sh
```

The APK lands in `dist-apk/`. Keep the keystore safe and out of git: every update must be signed with the same key.

### How sync works

Every record carries `updatedAt`. The server keeps the newest copy (last write wins) and tells the other devices over a WebSocket to pull. Devices work offline and catch up when they reconnect.

## License

[MIT](LICENSE) © Tanay Prabhakar
