<div align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="112" height="112" alt="">
  <h1>Pitwall for Android</h1>
  <p>
    <b>Follow and answer your Claude Code and Codex sessions from your phone.</b>
  </p>
  <p>
    <a href="https://github.com/aenzenith/pitwall-mobile/releases/latest"><b>Download</b></a> ·
    <a href="https://github.com/aenzenith/pitwall">Pitwall for the desktop</a> ·
    <a href="https://pitwall-dev.app/docs/phone-app">User guide</a>
  </p>
  <sub>Free and open source · Android 9 or later · seven languages</sub>
</div>

<br>

[Pitwall](https://github.com/aenzenith/pitwall) runs your dev servers and tells you when Claude Code
or Codex is waiting on you. This app brings it to your phone: the projects and their servers, the
sessions and what they wait for, the outputs, the board, the laps, fuel, today's work, the
checkpoint, Delta, the canvases your agents put up and the terminals. You answer a permission or a question, reply to a finished
session, decide on a canvas, start a server, give a card to an agent, and type into a terminal tab. Where you write, you
can also speak: the computer writes it down with its own speech model and puts the text in the box.

The phone talks to the Pitwall on your computer directly, over your local network or
[Tailscale](https://tailscale.com). There is no server in between and no account. Notifications,
if you turn them on, come through a [UnifiedPush](https://unifiedpush.org) app on the phone, such
as ntfy: the computer sends it an empty wake, and the phone asks the computer itself what happened. The app
also asks GitHub for a newer version of itself (see [Updates](#updates)). When you open a canvas, its
page may load the scripts, styles and fonts it names from unpkg, jsDelivr and Google Fonts, and from
nowhere else.

## How it stays safe

- **Paired, never discovered.** You pair the phone by scanning a QR code that Pitwall shows in
  Settings › Phone, then compare six digits on both screens. Every connection after that is a
  [Noise](https://noiseprotocol.org) handshake with the keys you paired, so the phone and the computer
  answer no one else.
- **Every act is signed.** Anything that changes something on the computer asks for your fingerprint,
  face or screen lock first, and carries a signature made by a key that never leaves the phone's
  secure hardware. The computer checks it, and checks what this phone may do, before it acts.
- **The computer decides.** What a phone may do (watch, answer or manage, and whether it may watch or
  write the terminals) is set on the computer and changed only there. Writing into a terminal is
  granted per tab and ends when you stop typing, after a time limit, or when the phone locks.
- **No blind approvals.** A permission is answered only as it stands on the computer at that moment. A
  choice that would let an agent go on without asking again is never made from the phone.
- **Locked by default.** The app opens locked, every time, and the key that reaches the computer is
  unsealed only while it is unlocked.
- **Canvases stand apart.** A page an agent wrote runs in a web view of its own, with no way to the app
  and in a process of its own. It can mark your pick, but only your button sends an answer.
- **Nothing kept.** The phone keeps the computer's address and its own sealed keys. It keeps no copy
  of your projects, outputs or conversations: it shows what the computer sends while it is connected.
  What you say is held in the computer's memory until it is written down, then dropped.
- **Empty wakes.** A notification's wake carries no project, event or time, so the push service
  sees only when the phone is woken. The lock screen names a project only if you turn that on at
  both ends, and the key that asks for it can ask for nothing else.

The code both ends speak (Noise setup, framing, signatures and the table of rights) is the
`pitwall-link` crate. This repository holds its own copy of it in `src-tauri/link`, and a change
to the protocol goes into the Pitwall repository's copy too.

## Install

1. On the computer, update Pitwall and turn on **Settings › Phone › Allow phone access**.
2. On the phone, download the APK from the
   [latest release](https://github.com/aenzenith/pitwall-mobile/releases/latest) and open it.
   Android asks you to let your browser or file manager install apps the first time.
3. Open Pitwall on the phone, tap **Pair** and scan the code that **Settings › Phone › Pair a
   phone** shows on the computer.

The app needs a 64-bit ARM phone with Android 9 or later and a screen lock. It isn't on Google
Play. Every release is signed with the same key, so a later version installs over the earlier one
and keeps the pairing, and Android refuses an APK signed with any other key. The signing
certificate's SHA-256 fingerprint is:

```
CE:BF:F8:1D:49:E8:25:7F:A3:A6:D9:F9:89:5C:86:D9:EF:F8:A1:F0:A2:EF:AF:5D:C5:CB:CB:DE:40:35:7B:EA
```

You can check a download with `apksigner verify --print-certs Pitwall-*.apk`.

## Updates

The app updates itself from this repository's releases. When it opens or comes back, at most every
six hours, it asks GitHub's API for the latest release (its version, and its APK's size and the
SHA-256 GitHub took of it) and asks for nothing else. A release needs nothing beside its APK. A newer version shows as a strip on the Overview and as a
row in Settings › App. **Update** downloads the APK from the release, and before anything is
installed the app checks its size and SHA-256, that it is Pitwall at a later version, and that it
is signed with the same key as the app already installed; a file that fails any of these is
deleted. Android asks once to let Pitwall install apps. On Android 12 and later the updates after
that install without another question, and a notification says when one is done (if Pitwall may
not post notifications yet, Android asks at the first update); earlier versions show Android's own
confirmation each time. The request carries nothing of yours, and the automatic
check can be turned off in Settings › App, where **Check now** looks when you ask.

Version 1.0.0 has no updater, so the step from it to a later version is one manual install.

## Building from source

The app holds everything it is built from: its copy of the desktop app's interface kit is in
`src/pw`, and its copy of the link crate is in `src-tauri/link`.

```sh
git clone https://github.com/aenzenith/pitwall-mobile
cd pitwall-mobile && npm ci
```

You need Node 22 or later, Rust with the `aarch64-linux-android` target, JDK 17, and the Android
SDK with NDK 27.2.12479018. The build scripts are written for macOS and look for these in their
default places there; set `ANDROID_HOME`, `NDK_HOME` and `JAVA_HOME` when yours are elsewhere.

- **Debug build:** start the dev server with `npx vite --port 1460 --strictPort`, then run
  `sh src-tauri/android-debug.sh`. The APK lands in
  `src-tauri/gen/android/app/build/outputs/apk/arm64/debug/` and loads its page from the dev server.
- **Release build:** bundle the page with `npx vite build`, then run
  `sh src-tauri/android-release.sh`. It signs with Pitwall's own release key, which only the
  maintainer has; change its signing step to use your own key.

## Tests

- `cargo test --manifest-path src-tauri/Cargo.toml`: the link, against a stand-in computer.
- `npx vue-tsc --noEmit`: types.
- `npx vitest run`: how a terminal's waiting dialog is read off its screen.
- [`tools/harness`](tools/harness/README.md): the screens' behaviour in headless Chromium against a
  mocked computer.

## License

[MIT](LICENSE)
