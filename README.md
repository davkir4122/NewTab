<p align="center"><img src="assets/logo.png" width="112" height="112" alt="Ridgeline Tab logo"></p>

<h1 align="center">Ridgeline Tab</h1>

<p align="center"><b>A calm new tab: a big clock tucked behind the mountains, your apps in a dock, and focus tools when you need them.</b></p>

---

## Free

- A large clock that sits **behind** the mountains, with the date and weather above it
- The Mountains wallpaper, clock size, weight, colour, fade and position
- A dock of your own apps (paste a link, the icon is found for you), Bar or Drawer style
- One search box for your apps and the web (Google, Claude, ChatGPT, Perplexity and more)
- Notes, To-do, Pomodoro, World clock, Calendar and other widgets
- Chill and Work modes (up to 5), night mode. Switch modes from the keyboard on any tab: **Alt+1** for the first mode, **Alt+2** for the second, and so on (Option+number on a Mac). Change the keys at chrome://extensions/shortcuts (Chrome sets up to four by default, so mode 5's key is yours to pick)

## Pro ($3 once, on up to 5 computers)

Unlock in **Settings → Ridgeline Tab Pro** with the licence key from
[Gumroad](https://davkir.gumroad.com/l/oikmqr).

| Feature | What it does |
| --- | --- |
| **3D wallpapers** | Use your own photo. The on-device depth model (an optional 27 MB download, run with the bundled ONNX Runtime) cuts out the foreground so the clock sits behind the subject. Your photo is never uploaded. Without the model, the photo still works as a flat wallpaper. |
| **Focus mode** | A Pomodoro widget (focus and break lengths you choose) that blocks the sites on your list during focus time only. The blocker turns off the moment a break starts or you stop. |
| **Tab workspaces** | Save every tab in the window as a named set; reopen it in a new window or the current one; delete it. |
| **Daily goals** | To-dos with a daily goal, a progress ring and a streak of days in a row you met it. |
| **Study sounds** | Rain, café and lo-fi, synthesised live with the Web Audio API (no recordings bundled), with their own volumes. They keep playing after you leave the tab, alongside Focus. |
| **Wallpaper packs** | Glen, Mist and Dusk, plus automatic day and night switching at the hours you pick. |
| **Backup and sync** | Settings, modes, apps and widgets follow you through Chrome sync (photos, icons and notes stay local), plus export and import of a backup file. |

## Privacy

No account, no server, no analytics. Everything lives in your browser. See
[store/PRIVACY.md](store/PRIVACY.md) and the permission notes in
[store/PERMISSIONS.md](store/PERMISSIONS.md). Ridgeline Tab asks for extra access (tabs, a
widget's one site) only at the moment you turn on the feature that needs it.

## Install from source

1. Download or clone this repository
2. Open `chrome://extensions` and turn on **Developer mode**
3. **Load unpacked** and choose the folder that has `manifest.json` in it
4. Open a new tab and choose **Keep it** if Chrome asks

## Development

Plain HTML, CSS and JavaScript modules, no build step. `tests/` holds the Playwright checks
(see `tests/README.md`); it is left out of release zips.

## Credits

Ridgeline Tab is built on [BetterTab](https://github.com/rahul-codes-insta/better-tab) by
Rahul Codes, released under the MIT licence (see [LICENSE](LICENSE)). The 3D Wallpaper Engine
uses Depth Anything V2 Small (Apache-2.0) and ONNX Runtime Web (MIT, see
`vendor/ort/NOTICE.txt`).


## Releasing

Bump `version` in manifest.json, add a line to `WHATS_NEW` in js/app.js if the release has something users should know about, merge to main, then publish a GitHub release tagged `v<version>`. A workflow attaches `RidgelineTab.zip`, and every copy with *Tell me about new versions* on shows the update the next day.
