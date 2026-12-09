// The bear's trigger, one game step at a time. A weapon with `charge` (the B.F.G.) charges for that many seconds
// before the shot leaves, and once the charge has started it fires on its own, even if the trigger was only tapped
// (as in DOOM): a short press of the pad's B on the Raspberry Pi, or of SPACE, must never be lost. Switching weapon
// cancels the charge (src/game/combat.js `selectWeapon`).

/**
 * @param {number} charge seconds charged so far (0 = not charging)
 * @param {boolean} firing the trigger is held down in this step
 * @param {number} dt seconds of this step
 * @param {number} [chargeTime] the weapon's `charge` (0 or missing: it fires at once)
 * @returns {{ charge: number, start: boolean, fire: boolean }} the new charge, whether the charge starts in this step
 *   (the weapon's charging frames and sound) and whether the shot leaves in this step
 */
export function triggerStep(charge, firing, dt, chargeTime = 0) {
  if (!chargeTime) return { charge: 0, start: false, fire: firing };
  if (!firing && charge <= 0) return { charge: 0, start: false, fire: false };
  const start = charge <= 0, next = charge + dt;
  return next >= chargeTime ? { charge: 0, start, fire: true } : { charge: next, start, fire: false };
}
