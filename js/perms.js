// Optional permissions, asked for only when a feature that needs them is turned on.
//
// Ridgeline Tab installs with as little access as it can. Anything more is listed under
// optional_permissions / optional_host_permissions in manifest.json and requested here, from a
// click (Chrome only shows its "Allow" prompt during a user gesture).
//
//   tabs            Tab workspaces (save a window's tabs) and Modes → Separate tabs
//   identity        Pinterest sign-in
//   https://*/*     only the one site a widget talks to (Gmail, GitHub, GitLab, Jira, a calendar
//                   link, Pinterest) or GitHub when "Update now" downloads a release
//
// Outside the extension (a local preview) there's nothing to ask, so everything says yes.
const P = globalThis.chrome?.permissions;

/** The host pattern Chrome wants for a URL's site, e.g. https://example.com/* */
export function originOf(url) {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return null;
    return `${u.protocol}//${u.hostname}/*`;
  } catch { return null; }
}

/** True when the permissions (and origins) are already granted. Never prompts. */
export async function has({ permissions = [], origins = [] } = {}) {
  if (!P?.contains) return true;
  try { return await P.contains({ permissions, origins: origins.filter(Boolean) }); } catch { return false; }
}

/**
 * Ask for permissions / origins. Must be called straight from a click or key press: call it first
 * in the handler, before any other await. Resolves true when granted (or already granted).
 */
export async function ask({ permissions = [], origins = [] } = {}) {
  if (!P?.request) return true;
  const req = { permissions, origins: origins.filter(Boolean) };
  try { return await P.request(req); } catch { return has(req); }
}

/** ask() for the sites behind a list of URLs. */
export const askHosts = (...urls) => ask({ origins: urls.map(originOf).filter(Boolean) });
export const hasHosts = (...urls) => has({ origins: urls.map(originOf).filter(Boolean) });

/** Gives up access that's no longer used (e.g. when a feature is turned off). */
export async function drop({ permissions = [], origins = [] } = {}) {
  if (!P?.remove) return true;
  try { return await P.remove({ permissions, origins }); } catch { return false; }
}
