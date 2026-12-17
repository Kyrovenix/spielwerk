// Does this device have what a game needs? A game without touch controls needs a mouse and a
// keyboard (or a controller, if it supports one). The games stay visible in the overview; only when
// one is opened on a device that clearly lacks the input, a short message says so, with the choice
// to start anyway (a keyboard or mouse may be connected without the browser knowing yet).
//
// Not by screen size: a tablet with a mouse or trackpad (iPad with Magic Keyboard, Android with a
// mouse) reports a fine pointer and is fine; a laptop with a touch screen also has a fine pointer.
// The check is repeated: a key press, a mouse movement or a controller button after the message was
// shown closes it by itself.

const mq = (q) => { try { return matchMedia(q).matches; } catch { return false; } };

// what the game needs: 'kbm' (mouse and keyboard), 'kbm-or-pad', or '' (touch works)
export function needs(g) {
  if (g.needs) return g.needs;
  if (g.controls?.touch) return '';
  return g.controls?.pad ? 'kbm-or-pad' : 'kbm';
}

// what this device offers right now (as far as the browser tells)
export function devices() {
  let pad = false;
  try { pad = [...(navigator.getGamepads?.() || [])].some((p) => p && p.connected); } catch { pad = false; }
  return {
    fine: mq('(any-pointer: fine)') || seen.mouse, // mouse, trackpad, pen with hover
    keyboard: seen.key || mq('(any-pointer: fine)') && !mq('(pointer: coarse)'), // desktops and laptops
    touch: (navigator.maxTouchPoints || 0) > 0 || mq('(any-pointer: coarse)'),
    pad: pad || seen.pad,
  };
}

// input seen on this page (a connected keyboard or mouse shows itself when it is used)
const seen = { key: false, mouse: false, pad: false };
if (typeof addEventListener === 'function') {
  addEventListener('keydown', (e) => { if (!e.isComposing && e.key && e.key.length < 20) seen.key = true; }, { passive: true });
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') seen.mouse = true; }, { passive: true });
  addEventListener('gamepadconnected', () => { seen.pad = true; });
}

// true when the game can not be played well here
export function lacking(g) {
  const n = needs(g);
  if (!n) return false;
  const d = devices();
  const kbm = d.fine && (d.keyboard || !d.touch);
  if (n === 'kbm') return !kbm;
  if (n === 'kbm-or-pad') return !kbm && !d.pad;
  return false;
}

// The message in the game frame. onPlay: start anyway; it also starts by itself when a keyboard or
// mouse turns up. Returns a function that removes the message.
export function showNotice(frame, g, { onPlay, onBack }) {
  const n = needs(g);
  const box = document.createElement('div');
  box.className = 'sw-compat';
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-labelledby', 'sw-compat-t');
  const title = 'Maus und Tastatur erforderlich';
  const text = n === 'kbm-or-pad'
    ? 'Dieses Spiel benötigt eine Maus und Tastatur oder einen Controller. Verbinde eine geeignete Steuerung oder spiele es auf einem Computer.'
    : 'Dieses Spiel benötigt eine Maus und Tastatur. Verbinde eine geeignete Steuerung oder spiele es auf einem Computer.';
  box.innerHTML = `<div class="sw-compat-in">
    <svg class="sw-compat-ic" viewBox="0 0 48 32" aria-hidden="true"><rect x="1.5" y="1.5" width="31" height="20" rx="3" fill="none" stroke="currentColor" stroke-width="3"/><path d="M7 8h3M13 8h3M19 8h3M25 8h3M7 14h21" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><rect x="36.5" y="9.5" width="10" height="21" rx="5" fill="none" stroke="currentColor" stroke-width="3"/><path d="M41.5 13v5" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>
    <h2 id="sw-compat-t">${title}</h2>
    <p>${text}</p>
    <div class="sw-row"><button type="button" class="sw-play sw-sm" data-c="play">Trotzdem starten</button><button type="button" class="sw-ghost sw-sm" data-c="back">Andere Spiele</button></div>
  </div>`;
  // small screens: over the whole page (the playing frame is too small for the message there)
  const small = mq('(max-width: 760px)') || mq('(max-height: 520px)');
  if (small) { box.classList.add('sw-fixed'); document.body.appendChild(box); } else frame.appendChild(box);
  let done = false;
  const close = () => { if (done) return; done = true; box.remove(); removeEventListener('keydown', recheck); removeEventListener('pointermove', recheck); removeEventListener('gamepadconnected', recheck); };
  // the input turned up after all: start the game without asking again
  const recheck = (e) => {
    if (e.type === 'pointermove' && e.pointerType !== 'mouse') return;
    if (!lacking(g)) { close(); onPlay(); }
  };
  addEventListener('keydown', recheck); addEventListener('pointermove', recheck); addEventListener('gamepadconnected', recheck);
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    close();
    if (b.dataset.c === 'play') onPlay(); else onBack();
  });
  requestAnimationFrame(() => box.querySelector('[data-c="play"]')?.focus({ preventScroll: true }));
  return close;
}
