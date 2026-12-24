# Chrome Web Store: permission justifications (Ridgeline Tab 2.0.0)

**Single purpose:** replaces Chrome's new tab page with a calm home screen (clock, wallpaper,
app dock, search, notes, weather and optional focus tools).

## Install warnings users see

"Replace the page you see when opening a new tab", "Read the icons of the websites you visit", "Block content on any page" (checked by loading the 2.0.0 zip in Chromium).

## Required permissions

| Permission | Why |
| --- | --- |
| `storage` | Saves settings, apps, notes, to-dos and workspaces locally; `chrome.storage.sync` is used only if the user turns on Pro sync. |
| `unlimitedStorage` | Wallpaper photos the user adds, cached app icons and the optional 27 MB on-device depth model can exceed the default local quota. No install warning. |
| `favicon` | Shows the icons of the user's dock apps from Chrome's own favicon cache (fallback when a site's icon can't be fetched). Warning shown: "Read the icons of the websites you visit". |
| `declarativeNetRequest` | Focus mode's site blocker: while a focus session runs, one dynamic rule blocks the sites on the user's own list; it is removed when the break starts or the session stops. Also removes a sign-in header from Gmail's feed for the Gmail widget (only after the user grants mail.google.com). Warning shown: "Block content on any page". |
| `alarms` | Ends a focus block or break on time, even when no new tab is open, so the blocker turns off when it should. No install warning. |
| `offscreen` | Plays the study sounds (synthesised live, no recordings) and the focus chime from an offscreen document, so they keep playing after the user leaves the new tab. No install warning. |

`chrome_url_overrides.newtab` replaces the new tab page.

## Optional permissions (asked for at the moment a feature needs them)

| Permission | Asked when | Why |
| --- | --- | --- |
| `tabs` | The user saves a tab workspace, or turns on Modes → Separate tabs | Reads the addresses of the tabs in the current window so they can be saved and reopened. |
| `identity` | The user signs in to the Pinterest widget | `launchWebAuthFlow` for the user's own Pinterest app. |
| Host access `https://*/*` (optional) | Only one site at a time, when the user connects a widget to it (mail.google.com, github.com, a GitLab or Jira site, a calendar link, pinterest.com), or presses "Update now" on a GitHub install | Reading that one service's data for the widget. Never requested for all sites. |

## Removed since 1.x

- `<all_urls>` host permission: removed (icon lookup now uses services that allow it, with Chrome's favicon cache as fallback).
- Content scripts on Netflix, Prime Video and JioHotstar ("Keep watching"): removed.
- `geolocation`: removed (weather uses a city search; "Use my location" relies on Chrome's normal location prompt).
- `identity`, `tabs`: moved to optional. `declarativeNetRequestWithHostAccess`: replaced by `declarativeNetRequest`.

## Remote code

None. All JavaScript and the ONNX Runtime WebAssembly are bundled. The depth model downloaded for
3D wallpapers is data (an ONNX file), not code.

## Data use

No personal data is collected or transmitted to the developer. See PRIVACY.md.
