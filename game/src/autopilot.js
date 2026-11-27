// autopilot.js — the bot pilot. It flies the whole sortie hands-off: takeoff,
// the ring circuit, the approach and the landing. It engages on load and
// whenever the player has been idle for three seconds, so the game always
// plays a complete round by itself.
'use strict';

const AUTOPILOT = {
  // Returns { input, gearDown } for this frame.
  fly(p, st) {
    const input = { pitch: 0, roll: 0, throttle: 0 };
    let gearDown = p.gearDown;

    if (st.phase === 'takeoff') {
      gearDown = true;
      if (p.onGround) {
        input.throttle = 1;
        input.pitch = p.speed > CFG.ROTATE_SPEED ? 0.6 : 0;
        input.roll = clamp(-p.z * 0.01, -0.3, 0.3); // hold the centreline
      } else {
        const r = WORLD.RINGS[0];
        steerTo(p, input, r.x, 84, r.z, 48);
      }
    } else if (st.phase === 'circuit') {
      const r = WORLD.RINGS[Math.min(st.ringsHit, WORLD.RINGS.length - 1)];
      gearDown = p.y < 130;
      steerTo(p, input, r.x, r.y, r.z, 52);
    } else if (st.phase === 'approach') {
      gearDown = true;
      const fix = COURSE.APPROACH_FIX;
      const dFix = Math.hypot(fix.x - p.x, fix.z - p.z);
      if (dFix < 200) st.apFinal = true; // latched: no flipping back to the fix
      if (!st.apFinal) {
        steerTo(p, input, fix.x, fix.y, fix.z, 45);
      } else {
        // Final: steer down the centreline to a point far along the runway,
        // with the height set by the glide slope to the touchdown zone — the
        // target never falls behind the plane, so it cannot chase its tail.
        const tdx = -120;
        const slopeY = COURSE.RUNWAY.elev + 1.6 + Math.max(0, tdx - p.x) * 0.075;
        const hdgDiff = Math.abs(wrapAngle(COURSE.RUNWAY.heading - p.heading));
        const linedUp = hdgDiff < 0.35 && Math.abs(p.z) < 70;
        // Laterally, aim at the centreline 300 m ahead: a near target pulls
        // the plane onto the line far harder than a distant one does.
        steerTo(p, input, p.x + 300, slopeY, 0, p.onGround ? 0 : 30);
        // Altitude is flown as a glide-slope error, not by chasing the point:
        // pitch answers how far above or below the slope we are. Ground
        // effect alone cushions the last metres — a flare bias here would
        // hold the plane in a hover just above the runway and float it long.
        const targetY = linedUp ? slopeY : Math.max(slopeY, 52);
        input.pitch = clamp((targetY - p.y) * 0.09, -0.8, 0.8);
        if (p.onGround) { input.throttle = -1; input.pitch = 0; input.roll = clamp(-p.z * 0.05, -0.6, 0.6); }
        if (!p.onGround && p.x > 260 && p.y > COURSE.RUNWAY.elev + 25) st.apFinal = false; // truly airborne past the field: go around
      }
    } else {
      input.throttle = -1;
    }
    return { input, gearDown };
  },
};

// Steer toward a point: bank toward the bearing, pitch toward the altitude,
// throttle toward the target speed.
function steerTo(p, input, tx, ty, tz, speedTarget) {
  const dx = tx - p.x, dz = tz - p.z;
  const desired = Math.atan2(dx, -dz);
  const diff = wrapAngle(desired - p.heading);
  input.roll = clamp(diff * 1.15, -1, 1);
  const hDist = Math.hypot(dx, dz);
  const desiredPitch = clamp(Math.atan2(ty - p.y, Math.max(hDist, 30)), -0.34, 0.34);
  input.pitch = clamp((desiredPitch - p.pitch) * 2.4, -1, 1);
  input.throttle = clamp((speedTarget - p.speed) * 0.10, -1, 1);
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
