// The RACES: everything drawn by the code on a 2D canvas over the 3D (src/race/race.js): the cockpit of the race's
// vehicle (data/race.js `cockpit`: the tractor's red bonnet, exhaust, speedometer and steering wheel; the boat's
// wooden bow, speedometer and the outboard's tiller), the bear's paws, the place, the lap and the time, the big
// words in the middle (3 2 1 GO!, WRONG WAY!, FINAL LAP!, the result) and the little map of the track.
// In two (split screen) one cockpit per half and one map for both, on the line between the halves.
import { standings, ordinal } from '../core/race.js';

const INK = '#111111';
const font = (size, kind = 'Bangers, Impact, sans-serif') => `${Math.round(size)}px ${kind}`;

export class RaceHud {
  /** @param {import('./race.js').TractorRace} race */
  constructor(race) {
    this.race = race;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'race';
    this.ctx = this.canvas.getContext('2d');
    const { samples } = race.track;
    this.mapPts = samples.filter((_, i) => i % 9 === 0);
    const xs = samples.map(c => c.x), zs = samples.map(c => c.z);
    this.mapBox = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  /** Draws everything over the 3D for these views (src/race/race.js `views()`). */
  draw(views) {
    const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);
    const sx = W / (views[0].w || W), sy = H / (views.reduce((a, v) => a + v.h, 0) || H);
    for (const v of views) {
      const box = { x: v.x * sx, y: v.y * sy, w: v.w * sx, h: v.h * sy };
      this.drawCockpit(box, v.r);
      this.drawInfo(box, v.r);
    }
    if (views.length > 1) { ctx.fillStyle = INK; ctx.fillRect(0, views[1].y * sy - 4, W, 8); }
    // the little map: in the corner, or (in two) one for both, on the line between the halves
    if (views.length > 1) this.drawMap({ x: 0, y: views[1].y * sy - 130 * (H / 720), w: W, h: H }, null, H / 720 * 1.05);
    else this.drawMap({ x: 0, y: 0, w: W, h: H }, views[0].r, Math.max(0.6, H / 720));
  }

  /** @param {CanvasTextAlign} [align] */
  text(str, x, y, size, color, align = 'center') {
    const ctx = this.ctx;
    ctx.font = font(size); ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, size / 9); ctx.strokeStyle = INK; ctx.fillStyle = color;
    ctx.strokeText(str, x, y); ctx.fillText(str, x, y);
  }

  drawCockpit(b, r) {
    // (kept inside its own half of the split screen; the Pi port's 2D layer has no clip: nothing is drawn below
    // the view's bottom anyway)
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip();
    if (this.race.def.cockpit === 'boat') this.drawBoat(b, r); else this.drawTractor(b, r);
    ctx.restore();
  }

  // The speedometer, in the bottom-left corner of the cockpit.
  drawSpeedometer(gx, gy, gr, s, speed) {
    const ctx = this.ctx;
    ctx.fillStyle = '#f4ecd8'; ctx.lineWidth = 6 * s; ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    const sp = Math.min(1, Math.abs(speed) / this.race.def.speed.bear), a = Math.PI * (0.8 + sp * 1.4);
    ctx.lineWidth = 5 * s; ctx.strokeStyle = '#e3262b';
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(a) * gr * 0.8, gy + Math.sin(a) * gr * 0.8); ctx.stroke();
    ctx.strokeStyle = INK;
  }

  // A bear's paw (fur, the light pad) at (px, py), turned by `ang`.
  drawPaw(px, py, ang, s, r) {
    const ctx = this.ctx;
    ctx.fillStyle = r.bear?.fur || '#8b5a36'; ctx.lineWidth = 6 * s; ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.ellipse(px, py, 46 * s, 36 * s, ang + Math.PI / 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = r.bear?.light || '#d9a877';
    ctx.beginPath(); ctx.arc(px, py + 4 * s, 15 * s, 0, Math.PI * 2); ctx.fill();
  }

  // The boat: the wooden bow pointing ahead (planks, the gunwales, a little pennant on the tip), the bow waves
  // splashing up with the speed, the speedometer, and on the right the outboard motor's tiller in the bear's paw,
  // swinging the other way from where the boat turns (as a real tiller does).
  drawBoat(b, r) {
    const ctx = this.ctx, s = b.h / 720, cx = b.x + b.w / 2, by = b.y + b.h, t = r.t, T = this.race.time;
    const sway = Math.sin(T * 1.1) * 6 * s, shakeY = (t.bumped > 0 ? Math.sin(T * 70) * 4 * s : 0) + Math.sin(T * 1.7) * 5 * s;
    const small = s < 0.75, fast = Math.min(1, Math.abs(t.speed) / this.race.def.speed.bear);
    ctx.save();
    ctx.translate(sway, shakeY);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = INK;
    const tipX = cx, tipY = by - 250 * s, L = cx - 430 * s, R = cx + 430 * s;
    // the bow waves: white foam thrown up either side of the tip, higher with the speed
    if (fast > 0.05) {
      ctx.fillStyle = '#f4f7fb'; ctx.lineWidth = 4 * s;
      for (const side of [-1, 1]) {
        const k = Math.sin(T * 14 + side), h = (14 + 34 * fast + 4 * k) * s, out = (250 + 90 * fast) * s;
        ctx.beginPath();
        ctx.moveTo(tipX + side * 10 * s, tipY + 16 * s);
        ctx.quadraticCurveTo(tipX + side * out * 0.55, tipY + 40 * s - h, tipX + side * out, tipY + 110 * s);
        ctx.quadraticCurveTo(tipX + side * out * 0.5, tipY + 100 * s, tipX + side * 10 * s, tipY + 30 * s);
        ctx.fill(); ctx.stroke();
      }
    }
    // the deck: a long V of planks from the bottom corners to the tip
    ctx.beginPath();
    ctx.moveTo(L, by + 10); ctx.quadraticCurveTo(cx - 210 * s, by - 150 * s, tipX, tipY);
    ctx.quadraticCurveTo(cx + 210 * s, by - 150 * s, R, by + 10); ctx.closePath();
    ctx.fillStyle = '#c8a06a'; ctx.fill();
    ctx.lineWidth = 7 * s; ctx.stroke();
    // the planks (one path: lighter on the Raspberry Pi)
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    for (const k of [-0.62, -0.3, 0, 0.3, 0.62]) { ctx.moveTo(tipX, tipY + 8 * s); ctx.lineTo(cx + k * 520 * s, by + 10); }
    ctx.stroke();
    // the gunwales: dark wooden rails along both sides, the red stripe of the hull
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * 430 * s, by + 10); ctx.quadraticCurveTo(cx + side * 210 * s, by - 150 * s, tipX, tipY);
      ctx.lineWidth = 34 * s; ctx.strokeStyle = INK; ctx.stroke();
      ctx.lineWidth = 22 * s; ctx.strokeStyle = '#8b5a36'; ctx.stroke();
      ctx.lineWidth = 6 * s; ctx.strokeStyle = '#e3262b'; ctx.stroke();
    }
    ctx.strokeStyle = INK;
    if (!small) {
      // a little ink hatching on the shaded side of the deck
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) { const x = cx + 120 * s + i * 30 * s; ctx.moveTo(x, by); ctx.lineTo(x + 34 * s, by - 50 * s); }
      ctx.stroke();
    }
    // the bench across the boat, just in front of the bear
    ctx.fillStyle = '#8b5a36'; ctx.lineWidth = 6 * s;
    ctx.beginPath(); ctx.rect(cx - 330 * s, by - 46 * s, 660 * s, 30 * s); ctx.fill(); ctx.stroke();
    // the pennant on the tip, flapping
    const flap = Math.sin(T * 9) * 8 * s;
    ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.moveTo(tipX, tipY + 4 * s); ctx.lineTo(tipX, tipY - 70 * s); ctx.stroke();
    ctx.fillStyle = '#ffd400';
    ctx.beginPath(); ctx.moveTo(tipX, tipY - 70 * s); ctx.lineTo(tipX - 52 * s, tipY - 58 * s + flap); ctx.lineTo(tipX, tipY - 44 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
    this.drawSpeedometer(cx - 170 * s, by - 100 * s, 44 * s, s, t.speed);
    // the tiller: from the motor behind the bear (bottom right) forward into the boat; steering right swings it left
    const px = cx + 340 * s, py = by, ang = -Math.PI / 2 - 0.6 - t.steer * 0.35, len = 270 * s;
    const hx = px + Math.cos(ang) * len, hy = py + Math.sin(ang) * len;
    ctx.lineWidth = 40 * s; ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.lineWidth = 28 * s; ctx.strokeStyle = '#2b2b2b';
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(hx, hy); ctx.stroke();
    // its rubber grip, and the motor's cap peeping in at the corner
    ctx.lineWidth = 30 * s; ctx.strokeStyle = '#e3262b';
    ctx.beginPath(); ctx.moveTo(px + Math.cos(ang) * len * 0.62, py + Math.sin(ang) * len * 0.62); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.fillStyle = '#ff7a12'; ctx.lineWidth = 7 * s;
    ctx.beginPath(); ctx.ellipse(px + 40 * s, py, 120 * s, 70 * s, 0, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke();
    this.drawPaw(px + Math.cos(ang) * len * 0.8, py + Math.sin(ang) * len * 0.8, ang + Math.PI / 2, s, r);
    // the other paw on the gunwale
    this.drawPaw(cx - 372 * s, by - 34 * s, -0.5, s, r);
    ctx.restore();
  }

  // The red bonnet, the exhaust, the speedometer and the steering wheel with the bear's paws: drawn by the code.
  drawTractor(b, r) {
    const ctx = this.ctx, s = b.h / 720, cx = b.x + b.w / 2, by = b.y + b.h, t = r.t;
    const shakeY = t.bumped > 0 ? Math.sin(this.race.time * 70) * 4 * s : Math.sin(r.bob * 2.3) * 2 * s;
    ctx.save();
    ctx.translate(0, shakeY);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // bonnet
    ctx.beginPath();
    ctx.moveTo(cx - 360 * s, by + 10); ctx.lineTo(cx - 190 * s, by - 150 * s); ctx.lineTo(cx + 190 * s, by - 150 * s); ctx.lineTo(cx + 360 * s, by + 10);
    ctx.closePath();
    ctx.fillStyle = '#e3262b'; ctx.fill();
    ctx.lineWidth = 7 * s; ctx.strokeStyle = INK; ctx.stroke();
    // its seam, the vents and a little ink hatching on the shaded side
    // (one path for each width: fewer calls, lighter on the Raspberry Pi; the small views of the split screen skip
    // the details)
    const small = s < 0.75;
    ctx.lineWidth = 4 * s;
    ctx.beginPath(); ctx.moveTo(cx, by - 150 * s); ctx.lineTo(cx, by);
    for (let i = 0; i < 4; i++) {
      const y = by - 120 * s + i * 26 * s;
      ctx.moveTo(cx + 60 * s, y); ctx.lineTo(cx + 150 * s + i * 12 * s, y);
    }
    ctx.stroke();
    if (!small) {
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const x = cx - 300 * s + i * 22 * s;
        ctx.moveTo(x, by); ctx.lineTo(x + 40 * s, by - 60 * s);
      }
      ctx.stroke();
    }
    // the exhaust pipe with puffs of smoke
    ctx.fillStyle = '#2b2b2b'; ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.rect(cx + 205 * s, by - 330 * s, 26 * s, 190 * s); ctx.fill(); ctx.stroke();
    const puffs = small ? 2 : 3;
    for (let i = 0; i < puffs; i++) {
      const k = ((this.race.time * (1.2 + Math.abs(t.speed) / 8) + i / puffs) % 1 + 1) % 1, rr = (10 + 22 * k) * s;
      ctx.globalAlpha = 0.85 * (1 - k);
      ctx.fillStyle = '#d8d2c4';
      ctx.beginPath(); ctx.arc(cx + 218 * s + k * 30 * s, by - 345 * s - k * 120 * s, rr, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 3 * s; ctx.stroke();
    }
    ctx.globalAlpha = 1;
    this.drawSpeedometer(cx - 290 * s, by - 70 * s, 52 * s, s, t.speed);
    // the steering wheel: its upper half, turning with the steering
    const wr = 175 * s, turn = t.steer * 1.1, wy = by + 6 * s;
    ctx.lineWidth = 30 * s; ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.arc(cx, wy, wr, Math.PI, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 16 * s; ctx.strokeStyle = '#3a3a3a';
    ctx.beginPath(); ctx.arc(cx, wy, wr, Math.PI, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 14 * s;
    for (const k of [0, 2 / 3, 4 / 3]) {
      const ang = -Math.PI / 2 + turn + k * Math.PI;
      if (Math.sin(ang) > -0.05) continue; // only the spokes pointing up show
      ctx.beginPath(); ctx.moveTo(cx, wy); ctx.lineTo(cx + Math.cos(ang) * wr, wy + Math.sin(ang) * wr); ctx.stroke();
    }
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(cx, wy, 30 * s, Math.PI, Math.PI * 2); ctx.fill();
    // the paws on the wheel
    for (const k of [-0.62, 0.62]) {
      const ang = -Math.PI / 2 + k + turn;
      const px = cx + Math.cos(ang) * wr, py = wy + Math.sin(ang) * wr;
      if (py > by) continue;
      this.drawPaw(px, py, ang, s, r);
    }
    ctx.restore();
  }

  // Place, lap, time, the little map; in the middle 3 2 1 GO!, WRONG WAY!, FINAL LAP!, the result.
  drawInfo(b, r) {
    const ctx = this.ctx, s = Math.max(0.6, b.h / 720), t = r.t, order = standings(this.race.racers), place = order.indexOf(r) + 1;
    const pad = 22 * s;
    this.text(ordinal(place), b.x + pad, b.y + pad + 70 * s, 84 * s, place === 1 ? '#ffd400' : '#ffffff', 'left');
    ctx.font = font(84 * s);
    const pw = ctx.measureText(ordinal(place)).width;
    this.text(`/${this.race.racers.length}`, b.x + pad + pw + 8 * s, b.y + pad + 70 * s, 44 * s, '#ffffff', 'left');
    const laps = this.race.def.laps, lap = Math.max(1, Math.min(laps, t.lap + 1));
    this.text(`LAP ${lap}/${laps}`, b.x + pad, b.y + pad + 118 * s, 40 * s, '#ffffff', 'left');
    const time = Math.max(0, (t.finished ?? this.race.time));
    this.text(`${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`, b.x + pad, b.y + pad + 160 * s, 34 * s, '#f4ecd8', 'left');
    if (this.race.mode === 'coop') this.text(r.name, b.x + b.w / 2, b.y + pad + 40 * s, 36 * s, r.color);
    // the big words in the middle
    const cx = b.x + b.w / 2, cy = b.y + b.h * 0.36;
    if (this.race.time < 0) {
      const n = Math.ceil(-this.race.time);
      if (n <= 3) this.text(String(n), cx, cy + 50 * s, 170 * s, n === 1 ? '#ffd400' : '#ffffff');
      else this.text('READY?', cx, cy + 30 * s, 110 * s, '#ffffff');
      return;
    }
    const f = r.flash?.stay || (r.flash && this.race.time - r.flash.t < 1.6) ? r.flash : this.race.flash && this.race.time - this.race.flash.t < 0.9 ? this.race.flash : null;
    if (f) this.text(f.text, cx, cy + 40 * s, 120 * s, f.color);
    else if (t.wrongWay && t.finished === null) this.text('WRONG WAY!', cx, cy + 30 * s, 90 * s, '#ff2d8a');
  }

  drawMap(b, r, s) {
    const ctx = this.ctx, box = this.mapBox, mw = 230 * s, mh = mw * (box.z1 - box.z0) / (box.x1 - box.x0);
    const x0 = b.x + b.w - mw - 26 * s, y0 = b.y + 22 * s;
    const P = (x, z) => [x0 + (x - box.x0) / (box.x1 - box.x0) * mw, y0 + (z - box.z0) / (box.z1 - box.z0) * mh];
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const [w, c] of /** @type {Array<[number, string]>} */ ([[16 * s, INK], [8 * s, this.race.def.mapColor || '#e8c890']])) {
      ctx.lineWidth = w; ctx.strokeStyle = c;
      ctx.beginPath();
      this.mapPts.forEach((p, i) => { const [x, y] = P(p.x, p.z); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.closePath(); ctx.stroke();
    }
    const [lx, ly] = P(this.race.track.samples[0].x, this.race.track.samples[0].z);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.rect(lx - 3 * s, ly - 9 * s, 6 * s, 18 * s); ctx.fill(); ctx.stroke();
    for (const o of [...this.race.racers].sort((a) => (a.who === 'ai' ? -1 : 1))) {
      const [x, y] = P(o.t.x, o.t.z), rad = (o === r || (!r && o.who !== 'ai') ? 11 : 8) * s;
      ctx.fillStyle = o.color; ctx.lineWidth = 3.5 * s; ctx.strokeStyle = INK;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }

  dispose() { this.canvas.remove?.(); }
}