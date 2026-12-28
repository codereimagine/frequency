<div align="center">

# 📻 frequency

### An internet radio you tune by hand, like a 1969 set.

$\textcolor{#c08bff}{\textsf{tune}}$ · $\textcolor{#ffb347}{\textsf{listen}}$ · $\textcolor{#ff6bd6}{\textsf{on air}}$

*No accounts, no sign-up, no ads, and nothing about you is stored anywhere but your device.*

**▶ Open it — [codereimagine.github.io/frequency](https://codereimagine.github.io/frequency/)**

<sub><b>SET 1 · 2 · 3</b>: fifteen genres on one dial</sub>
<p>
  <img src="docs/screenshots/set-1.png" width="30%" alt="frequency, set 1: a jazz station on air, the needle in the JAZZ row" />
  <img src="docs/screenshots/set-2.png" width="30%" alt="frequency, set 2: a rock station on air, the needle in the ROCK row" />
  <img src="docs/screenshots/set-3.png" width="30%" alt="frequency, set 3: a soul station on air, the needle in the SOUL row" />
</p>

<sub>By <b>Bert Peters</b> · <a href="https://github.com/codereimagine">codereimagine</a></sub>

</div>

---

## 📻 What is it?

frequency is a radio. Turn the big knob and the needle slides along a $\textcolor{#ffb347}{\textsf{neon scale}}$, through a little static, until it lands on a real station somewhere in the world. Tap play and it's on air.

Fifteen genres sit on one dial in three sets of five: jazz, news, classical, ambient and talk; rock, pop, hip-hop, country and electronic; soul, reggae, latin, blues and lo-fi. A small $\textcolor{#c08bff}{\textsf{band switch}}$ flips between them, like the AM/FM switch on an old set.

No app store, no account, nothing to sign up for. Open the link and it plays. Like it? Add it to your home screen like any other app.

## ✨ How we do things differently

Most apps want your account, your data, and your attention. Every codereimagine app is built $\textcolor{#ff6bd6}{\textsf{the other way round}}$:

- **Private by default** — no accounts, no tracking, nothing sold. What you listen to stays on *your* device.
- **No ads, no clutter** — nothing on the screen is trying to sell you something.
- **Yours to keep** — installs like an app and opens offline, even on a weak signal.
- **Fully open & free** — the whole thing is public (Apache-2.0). Nothing hidden.
- **Made to feel good** — an everyday tool should be beautiful, not just functional.

## 👀 What you can do with it

- **Tune by hand** — turn the knob and feel each station click into place, with static in between.
- **Fifteen genres, one dial** — three sets of five, one tap apart.
- **Know where you're listening** — a scrolling line shows where the station is, its language, and the time there right now, night or day.
- **Control it from the lock screen** — play, pause and next from your phone's lock screen or your headphones.
- **Anywhere** — on phones and computers.

## 🧭 How to use it

1. **Open it** — tap [codereimagine.github.io/frequency](https://codereimagine.github.io/frequency/).
2. **Play** — tap **PLAY** in the middle of the knob. You'll hear static for a moment while the station connects, then it's **ON AIR**.
3. **Change station** — turn the knob, or tap **NEXT**. A station that doesn't answer is skipped for you.
4. **Change genre set** — tap the small chrome knob by **FREQUENCY** (marked **1 2 3**, *tap to switch*).
5. **Keep it** — add it to your home screen. It remembers your set.

## 🛠️ Run or build it yourself (developers)

```bash
git clone https://github.com/codereimagine/frequency.git
cd frequency && npm ci
npm run dev        # local dev server
npm test           # unit tests
npm run lint       # oxlint
npm run build      # type-check + production build → dist/
npm run preview    # preview the production build
```

<details><summary><b>🔧 Under the hood</b></summary>

- **Stations:** the free, community-run [Radio Browser](https://www.radio-browser.info/) directory, searched by genre with automatic failover between its mirrors. When no mirror answers, the dial falls back to the last list it saw, then to a hand-picked pack of 115 stations shipped inside the app, so it always tunes.
- **What leaves your device:** the genre you're on and your phone's language (to find stations in it, falling back to worldwide) go to Radio Browser; the station you play streams straight from that station's own server. Both see your IP address, as any request does. Nothing else is sent: no account, no analytics, no tracking.
- **Playback:** HTTPS streams only (MP3/AAC). A stream that hasn't started after 8 seconds is retried three times, then skipped. Lock-screen controls use the Media Session API.
- **Sound:** the static and the tuning click are generated on the device with Web Audio: no audio files, no network.
- **Where and when:** each station's country and coordinates come with the station data; the local time is worked out on your device from its time zone (`Intl`).
- **Offline:** the app shell is cached by a service worker (never stations or streams). Offline, the dial opens and says *no signal*.
- **Security:** a strict Content Security Policy: the page may only talk to Radio Browser and play HTTPS audio. No referrer is sent.
- **Stack:** React 19 · TypeScript · Vite · `vite-plugin-pwa` (Workbox) · Vitest · oxlint.

</details>

## 🙌 Credits & thanks

Built with [Claude Code](https://claude.com/claude-code). $\textcolor{#ffb347}{\textsf{Nothing here is hidden}}$ — frequency stands on:

- **Stations** — [Radio Browser](https://www.radio-browser.info/), whose station data is public domain. The streams themselves belong to each station.
- **Fonts** — [Barlow Condensed](https://fonts.google.com/specimen/Barlow+Condensed) and [VT323](https://fonts.google.com/specimen/VT323) (SIL Open Font License 1.1), bundled through Fontsource.
- **Emoji** — standard Unicode, drawn by your device.

## 📄 License

Apache-2.0 — see [LICENSE](LICENSE).
