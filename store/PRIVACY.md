# Ridgeline Tab: privacy policy

Ridgeline Tab has no account and no server of its own. Your settings, apps, notes, to-dos,
workspaces and wallpapers are stored in your browser and never sent to us. There are no
analytics, no ads, and no selling or sharing of data.

Ridgeline Tab only contacts an outside service when you use a feature that needs it:

- **App icons:** the App Store search and Google's favicon service, with the address of a site
  you add to the dock, to find its icon.
- **Weather:** Open-Meteo, with the city you pick or your approximate location (only if you
  choose "Use my location" and allow it in Chrome).
- **Pro licence:** your licence key is checked with Gumroad (api.gumroad.com) when you activate
  it and about once a week after that. Nothing else is sent.
- **3D wallpapers (Pro):** a one-time download of the depth model from Hugging Face. Your photos
  are processed on your own computer and never uploaded.
- **Sync (Pro, off until you turn it on):** your settings, modes, apps and widgets are stored in
  Chrome sync (chrome.storage.sync), which Chrome keeps in your own Google account. Wallpaper
  photos, icons and notes are not synced.
- **Widgets you connect:** Gmail (which accounts are signed in), GitHub, GitLab, Jira, a calendar
  link or Pinterest. Each is contacted only after you add that widget and allow access to that
  one site. Sign-ins and tokens stay on your computer and are left out of backups.
- **Updates (only when installed from GitHub, not from the Chrome Web Store):** GitHub's public
  releases API, to see whether a newer version is out.

Focus mode's site blocker runs inside Chrome (declarativeNetRequest). Ridgeline Tab does not read,
record or send the pages you visit. Tab workspaces read the addresses and titles of the tabs in
the current window only when you press Save, and keep them on your computer.

Questions: open an issue at https://github.com/davkir4122/NewTab
