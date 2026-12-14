// Touch buttons for phones and tablets: a pad on the left (walk ↑ ↓, turn ← →), FIRE / JUMP / weapon on the right,
// pause at the top. Every button pretends to be the keyboard key it stands for (a KeyboardEvent sent to window), so
// the game's own input (src/game/input.js) reads it like a real key and nothing else changes.
// Shown only on a touch screen and only while something is being played (a level, the race, SWEET SHOT); a real key
// hides them (a tablet with a keyboard), a touch brings them back. Held upright, a note asks to turn the screen.
// While playing, the page can't be zoomed (pinch or double tap), as in La Favorita; menus and pause still zoom.

const TOUCH = typeof window !== 'undefined' && (navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches);

// No zoom while playing: touch-action none on the page (class nozoom, style.css), the viewport capped at scale 1
// (Android), and Safari's gesture events cancelled (Safari ignores user-scalable=no). Lifted again in menus and pause.
const viewport = typeof document !== 'undefined' ? document.querySelector('meta[name="viewport"]') : null;
const freeViewport = viewport?.getAttribute('content') ?? '';
let noZoom = false;
function setNoZoom(on) {
  if (on === noZoom) return;
  noZoom = on;
  document.documentElement.classList.toggle('nozoom', on);
  viewport?.setAttribute('content', on ? `${freeViewport}, maximum-scale=1, user-scalable=no` : freeViewport);
}
if (TOUCH) for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, e => { if (noZoom) e.preventDefault(); });

function send(type, code) {
  const key = code === 'Space' ? ' ' : code.startsWith('Arrow') || code === 'Enter' || code === 'Escape' ? code : code.slice(3).toLowerCase();
  window.dispatchEvent(new KeyboardEvent(type, { code, key, bubbles: true }));
}

// Something being played right now, with no menu over it (window.__orsi is set at the end of main.js).
function playing() {
  if (document.querySelector('.screen.show')) return false;
  const o = /** @type {any} */ (window).__orsi;
  if (!o) return false;
  const active = o.race || o.bonus || o.game;
  return !!active && !active.paused && !active.over;
}

function createTouch() {
  const root = document.createElement('div');
  root.className = 'touch';
  root.innerHTML = `
    <div class="touch-pad"><span class="u">▲</span><span class="d">▼</span><span class="l">◀</span><span class="r">▶</span></div>
    <button class="touch-btn fire" data-code="Space">FIRE</button>
    <button class="touch-btn jump" data-code="Enter">JUMP</button>
    <button class="touch-btn weapon" data-code="KeyE">⇄</button>
    <button class="touch-btn pause" data-code="Escape">❚❚</button>`;
  const turn = document.createElement('div');
  turn.className = 'touch-turn';
  turn.textContent = 'Gira lo schermo in orizzontale per giocare ↻';
  document.getElementById('app')?.append(root, turn);

  // ---- the pad: one zone, the finger's place from its centre picks up to two arrows (diagonals too) ----
  const pad = /** @type {HTMLElement} */ (root.querySelector('.touch-pad'));
  const held = new Set();
  let padFinger = -1;
  const setArrows = want => {
    for (const c of held) if (!want.has(c)) { held.delete(c); send('keyup', c); }
    for (const c of want) if (!held.has(c)) { held.add(c); send('keydown', c); }
  };
  const fromFinger = e => {
    const b = pad.getBoundingClientRect();
    const x = (e.clientX - (b.left + b.width / 2)) / (b.width / 2), y = (e.clientY - (b.top + b.height / 2)) / (b.height / 2);
    const want = new Set();
    if (y < -0.35) want.add('ArrowUp');
    if (y > 0.35) want.add('ArrowDown');
    if (x < -0.35) want.add('ArrowLeft');
    if (x > 0.35) want.add('ArrowRight');
    setArrows(want);
  };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); padFinger = e.pointerId; pad.setPointerCapture(e.pointerId); fromFinger(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === padFinger) fromFinger(e); });
  const padUp = e => { if (e.pointerId !== padFinger) return; padFinger = -1; setArrows(new Set()); };
  pad.addEventListener('pointerup', padUp);
  pad.addEventListener('pointercancel', padUp);

  // ---- the round buttons: held while the finger is on them ----
  for (const btn of root.querySelectorAll('.touch-btn')) {
    const code = /** @type {HTMLElement} */ (btn).dataset.code;
    let finger = -1;
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      finger = e.pointerId; btn.setPointerCapture(e.pointerId);
      btn.classList.add('on'); send('keydown', code);
    });
    const up = e => { if (e.pointerId !== finger) return; finger = -1; btn.classList.remove('on'); send('keyup', code); };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
  }
  root.addEventListener('contextmenu', e => e.preventDefault()); // a long press must not open the browser's menu

  // ---- a real keyboard hides the buttons, a touch shows them again ----
  let keyboard = false;
  window.addEventListener('keydown', e => { if (e.isTrusted) keyboard = true; }, true);
  window.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') keyboard = false; }, true);

  // ---- shown only while playing; the words follow what is being played ----
  const fire = /** @type {HTMLElement} */ (root.querySelector('.fire'));
  const jump = /** @type {HTMLElement} */ (root.querySelector('.jump'));
  const weapon = /** @type {HTMLElement} */ (root.querySelector('.weapon'));
  let wasOn = false;
  const tick = () => {
    const live = playing();
    setNoZoom(live);
    const on = !keyboard && live;
    if (!on && wasOn) { setArrows(new Set()); } // the menu came up with a finger still on the pad
    wasOn = on;
    root.classList.toggle('show', on);
    turn.classList.toggle('show', on && window.innerHeight > window.innerWidth);
    const o = /** @type {any} */ (window).__orsi;
    const race = !!o?.race, bonus = !!o?.bonus;
    fire.textContent = race ? 'GAS' : 'FIRE';
    jump.style.display = race || bonus ? 'none' : '';
    weapon.style.display = race ? 'none' : '';
    root.classList.toggle('nohud', race || bonus);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

if (TOUCH) createTouch();
