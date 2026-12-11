// Learner preferences kept on this device (localStorage "gs-prefs"): caption size, reduced motion and 3D scenes.
// Voice on or off stays with the narrator ("gs-muted"), so the top bar button and Settings always agree.
const KEY = 'gs-prefs', SKIP = 'gs-3d-skip';
const ALLOWED = { captions: ['normal', 'large', 'xl'], motion: ['system', 'reduce'], quality: ['auto', 'low', 'high', 'off'] };
const DEF = { captions: 'normal', motion: 'system', quality: 'auto' };

export function getPrefs() {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* storage blocked or damaged */ }
  const out = { ...DEF };
  for (const k of Object.keys(ALLOWED)) if (ALLOWED[k].includes(raw[k])) out[k] = raw[k];
  return out;
}
export function setPref(k, v) {
  if (!ALLOWED[k]?.includes(v)) return getPrefs();
  const p = { ...getPrefs(), [k]: v };
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage blocked: applies for this visit only */ }
  applyPrefs(p);
  return p;
}
export function applyPrefs(p = getPrefs()) {
  const d = document.documentElement;
  d.dataset.captions = p.captions;
  if (p.motion === 'reduce') d.dataset.motion = 'reduce'; else delete d.dataset.motion;
}

// "Reduce motion" in Settings acts like the device setting: every existing matchMedia('(prefers-reduced-motion...)')
// check in the app (3D camera moves, the walkthrough, the news line, smooth scrolling) then sees "reduce".
// A real MediaQueryList is returned ('all' always matches, 'not all' never does), so listeners still work.
let patched = false;
export function patchMotionQuery() {
  if (patched || typeof window.matchMedia !== 'function') return;
  patched = true;
  const orig = window.matchMedia.bind(window);
  window.matchMedia = q => {
    if (getPrefs().motion === 'reduce' && typeof q === 'string') {
      if (/prefers-reduced-motion\s*:\s*reduce/.test(q)) return orig('all');
      if (/prefers-reduced-motion\s*:\s*no-preference/.test(q)) return orig('not all');
    }
    return orig(q);
  };
}

// 3D is skipped when Settings says off, or for this tab after "Continue without 3D" on a slow load.
export function skip3d() {
  if (getPrefs().quality === 'off') return true;
  try { return sessionStorage.getItem(SKIP) === '1'; } catch { return false; }
}
export function skip3dThisVisit() { try { sessionStorage.setItem(SKIP, '1'); } catch { /* ignore */ } }
export function clearSkip3d() { try { sessionStorage.removeItem(SKIP); } catch { /* ignore */ } }
