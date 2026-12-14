// 90s-style password: the progress fits in a short code to type on another computer (or with the Pi's pad).
// Layout (bits): level 4 · bear 2 · difficulty 2 · lives 2 · checkpoint 3 · backpack 1 · weapons 9 · checksum 5
// = 28 bits, 6 characters (XXX-XXX). The sweets are not in it: a password gives every weapon the bear owns
// half of its maximum (or its start amount, if more), like a level start.
// The tables below are a copy of data/ (tests/consistency.test.js keeps them in step): adding to them changes
// every password (scripts/level-passwords.mjs prints the level codes again).
import { AMMO, WEAPONS } from '../../data/weapons.js';

const ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ23456789'; // no vowels (no accidental words), no 0/O/1/I
const BASE = ALPHABET.length;
const LENGTH = 6;
const SUM_BITS = 5;
const BEARS = ['orsa', 'piccolo', 'grande'];
const START = ['zampata', 'fionda', 'sparaconfetti']; // always owned
const WEAPON_BITS = ['liquirizia', 'gelatina', 'zucchero', 'balestra', 'fizz', 'bfg', 'sputacarpa', 'sparapalloni', 'lanciatorte'];

// the top bits of a multiplicative hash: a typo anywhere in the code changes them
const checksum = n => Math.imul(n, 0x9e3779b1) >>> (32 - SUM_BITS);

// The payload as one number, field after field (the same order for writing and reading).
function pack(fields) {
  let n = 0;
  for (const [value, bits] of fields) n = n * 2 ** bits + Math.max(0, Math.min(2 ** bits - 1, value));
  return n;
}

/** @returns {Array<[number, number]>} [value, bits] */
const fieldsOf = s => [
  [s.level, 4], [BEARS.indexOf(s.bear), 2], [s.difficulty ?? 1, 2], [s.lives, 2], [s.checkpoint + 1, 3], // -1 = level start
  [s.backpack ? 1 : 0, 1], [WEAPON_BITS.reduce((m, w, i) => m | (s.weapons.includes(w) ? 1 << i : 0), 0), WEAPON_BITS.length],
];

/** The sweets a password gives: half the maximum for the weapons owned (at least the start amount). */
export function passwordAmmo(weapons) {
  return Object.fromEntries(Object.entries(AMMO).map(([k, a]) => {
    const owned = Object.entries(WEAPONS).some(([id, w]) => w.ammo === k && weapons.includes(id));
    return [k, owned ? Math.max(a.start, a.max / 2) : a.start];
  }));
}

export function encodePassword(save) {
  const payload = pack(fieldsOf(save));
  let n = payload * 2 ** SUM_BITS + checksum(payload);
  let out = '';
  for (; n > 0; n = Math.floor(n / BASE)) out = ALPHABET[n % BASE] + out;
  return out.padStart(LENGTH, ALPHABET[0]).replace(/^(.{3})/, '$1-');
}

export function decodePassword(code) {
  const clean = String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length !== LENGTH) return null;
  let n = 0;
  for (const ch of clean) {
    const d = ALPHABET.indexOf(ch);
    if (d < 0) return null;
    n = n * BASE + d;
  }
  const sum = n % 2 ** SUM_BITS;
  const payload = Math.floor(n / 2 ** SUM_BITS);
  if (checksum(payload) !== sum) return null;
  let rest = payload;
  const pop = bits => { const v = rest % 2 ** bits; rest = Math.floor(rest / 2 ** bits); return v; };
  const wbits = pop(WEAPON_BITS.length);
  const backpack = pop(1);
  const cp = pop(3) - 1;
  const lives = pop(2);
  const difficulty = pop(2);
  const bear = BEARS[pop(2)];
  const level = pop(4);
  if (rest !== 0 || !bear || lives < 1) return null;
  const weapons = [...START, ...WEAPON_BITS.filter((_, i) => wbits & (1 << i))];
  return { level, bear, difficulty, lives, checkpoint: cp, backpack: !!backpack, weapons, ammo: passwordAmmo(weapons) };
}
