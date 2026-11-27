// aircraft.js — the plane: state, the flight model, and how it is drawn.
// Arcade physics with real discipline: throttle buys speed, speed buys control,
// banking costs altitude, and below the stall the wing lets go.
'use strict';

function newPlane() {
  return {
    x: COURSE.START.x, y: COURSE.RUNWAY.elev + 1.6, z: COURSE.START.z,
    heading: COURSE.RUNWAY.heading, pitch: 0, roll: 0,
    speed: 0, vy: 0, throttle: 0,
    gearDown: true, fuel: CFG.FUEL_START, damage: 0,
    onGround: true, stopped: false, crashed: false, ditched: false,
    fieldLanding: false, propPhase: 0, touchdown: null, bounceT: 0,
  };
}

// input: { pitch: -1..1 (positive = pull up), roll: -1..1 (positive = bank right),
//          throttle: -1..1 (rate), }
function stepPlane(p, input, dt) {
  if (p.crashed) return;
  p.touchdown = null;

  // Throttle lever.
  p.throttle = clamp(p.throttle + input.throttle * dt * 0.9, 0, 1);
  if (p.throttle > 0.08) p.stopped = false; // power on: the brake is off
  const thrust = p.fuel > 0 ? p.throttle * CFG.MAX_THRUST_ACCEL : 0;

  // Control authority grows with airspeed: sluggish when slow, crisp when fast.
  const authority = p.onGround ? 0.45 : clamp(p.speed / 34, 0.2, 1);

  // Roll and pitch ease toward the stick's demand.
  const targetRoll = input.roll * CFG.MAX_BANK;
  const targetPitch = input.pitch * CFG.MAX_PITCH;
  p.roll += clamp(targetRoll - p.roll, -CFG.ROLL_RATE * dt, CFG.ROLL_RATE * dt) * (0.4 + authority);
  if (!p.onGround) {
    p.pitch += clamp(targetPitch - p.pitch, -CFG.PITCH_RATE * dt, CFG.PITCH_RATE * dt) * (0.35 + authority);
  } else {
    // On the roll the nose only lifts past rotate speed.
    const want = p.speed > CFG.ROTATE_SPEED ? targetPitch : 0;
    p.pitch += clamp(want - p.pitch, -CFG.PITCH_RATE * dt, CFG.PITCH_RATE * dt);
  }

  // Turning: bank is what turns an aeroplane.
  const turnAuthority = clamp(p.speed / 42, 0, 1.25);
  p.heading += Math.sin(p.roll) * 0.62 * turnAuthority * dt * (p.onGround ? 0.25 : 1);
  if (p.onGround) p.heading += input.roll * dt * clamp(p.speed * 0.02, 0, 0.6);

  // Speed along the flight path.
  const drag = CFG.DRAG_K * p.speed * p.speed + (p.onGround ? 0.55 : 0) + (p.onGround && p.throttle < 0.05 ? 2.2 : 0) + (p.gearDown && !p.onGround ? 0.35 : 0);
  const gravityAlong = 9.8 * Math.sin(p.pitch) * 0.55;
  p.speed = Math.max(0, p.speed + (thrust - drag - gravityAlong) * dt);
  if (p.stopped) p.speed = 0;

  // Vertical motion: pitch, minus what the bank and the stall take away.
  let vy = p.speed * Math.sin(p.pitch);
  if (!p.onGround) {
    vy -= (1 - Math.cos(p.roll)) * CFG.BANK_SINK;
    if (p.speed < CFG.STALL_SPEED) {
      vy -= (CFG.STALL_SPEED - p.speed) * 0.5;
      p.pitch += (-0.28 - p.pitch) * dt * 1.4; // the nose drops through the stall
    }
    // Ground effect cushions the last few metres of a flare.
    const agl = p.y - WORLD.terrainHeight(p.x, p.z);
    if (agl < CFG.GROUND_EFFECT && vy < 0) vy *= 0.86 + 0.14 * (agl / CFG.GROUND_EFFECT);
  }
  p.vy = vy;

  // Advance.
  const fwdX = Math.sin(p.heading) * Math.cos(p.pitch);
  const fwdZ = -Math.cos(p.heading) * Math.cos(p.pitch);
  p.x += fwdX * p.speed * dt;
  p.z += fwdZ * p.speed * dt;
  if (!p.onGround || p.pitch > 0.02) p.y += vy * dt;

  // Fuel: full throttle drinks; a gentle cruise sips.
  p.fuel = Math.max(0, p.fuel - (CFG.FUEL_BURN_BASE + CFG.FUEL_BURN_THROTTLE * p.throttle * p.throttle) * dt);
  p.propPhase += dt * (4 + p.throttle * 46) * (p.speed * 0.02 + 0.4);

  meetGround(p);
}

function meetGround(p) {
  const groundH = WORLD.terrainHeight(p.x, p.z);
  const floorY = groundH + 1.6;
  if (p.y > floorY + 0.05) {
    // A rolling plane whose ground falls away stays glued to it, and so does
    // a bounced landing: only a deliberate rotation — nose well up, at or
    // past rotate speed — counts as leaving the ground.
    if (p.onGround && p.speed < CFG.ROTATE_SPEED + 8 && p.pitch < 0.16) p.y = floorY;
    else { p.onGround = false; return; }
  }

  const wasAirborne = !p.onGround;
  p.y = floorY;
  if (wasAirborne) {
    const sink = -p.vy;
    const water = groundH < 0.6;
    const rwy = WORLD.onRunway(p.x, p.z);
    p.touchdown = { sink, water, runway: rwy };
    if (water) { p.ditched = true; p.crashed = true; }
    else if (rwy && p.gearDown) {
      if (sink > 6.5) { p.crashed = true; }
      else if (sink > 4) p.damage += CFG.DMG_HARD;
      else if (sink > 2) p.damage += CFG.DMG_FIRM;
      if (sink > 3.2) p.bounceT = 0.35;
    } else if (rwy && !p.gearDown) {
      p.damage += 45; // belly landing: sparks, a long slide, a bent prop
      if (sink > 5) p.crashed = true;
    } else {
      if (sink > 3.5 || p.speed > 40) p.crashed = true;
      else { p.damage += CFG.DMG_ROUGH_FIELD; p.fieldLanding = true; }
    }
    if (p.damage >= 100) p.crashed = true;
  }
  p.onGround = true;
  p.vy = 0;
  if (p.onGround && p.speed < 0.4 && p.throttle < 0.05) p.stopped = true;
  if (p.speed > 1) p.stopped = false;
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

// ---- Drawing: a built-looking prop plane in chase view ----------------------
// view.project(x, y, z) is provided by renderer.js.
function drawPlane(ctx, p, view, t) {
  const fwd = planeForward(p), right = planeRight(p), up = planeUp(p);
  const P = (lx, ly, lz) => view.project(
    p.x + right.x * lx + up.x * ly + fwd.x * lz,
    p.y + right.y * lx + up.y * ly + fwd.y * lz,
    p.z + right.z * lx + up.z * ly + fwd.z * lz);

  // Ground shadow: a soft ellipse on the surface below.
  const gh = WORLD.terrainHeight(p.x, p.z);
  const sh = view.project(p.x, gh + 0.3, p.z);
  if (sh) {
    const hgt = clamp(1 - (p.y - gh) / 190, 0.12, 0.5);
    ctx.fillStyle = `rgba(10,20,20,${hgt * 0.5})`;
    ctx.beginPath(); ctx.ellipse(sh.sx, sh.sy, 5.6 * sh.s, 1.7 * sh.s, 0, 0, Math.PI * 2); ctx.fill();
  }

  const nose = P(0, 0.15, 4.4), tail = P(0, 0.35, -3.8);
  const wingL = P(-4.9, 0.1, 0.4), wingR = P(4.9, 0.1, 0.4);
  const wingLc = P(-0.4, 0.1, 0.9), wingRc = P(0.4, 0.1, 0.9);
  const tailL = P(-1.9, 0.4, -3.7), tailR = P(1.9, 0.4, -3.7);
  const finTop = P(0, 1.7, -3.6), belly = P(0, -0.75, 0.6);
  if (!nose || !tail || !wingL || !wingR) return;

  poly(ctx, [wingL, wingLc, wingRc, wingR], '#d8542e');           // main wing, warm red
  poly(ctx, [wingL, wingLc, P(-0.4, -0.2, -0.7), P(-4.9, -0.25, -0.1)], '#b23f20');
  poly(ctx, [tailL, tailR, P(0.3, 0.4, -3.2), P(-0.3, 0.4, -3.2)], '#d8542e'); // tailplane
  poly(ctx, [tail, finTop, P(0, 0.5, -2.9)], '#e8e4da');          // fin
  poly(ctx, [nose, wingRc, tail, wingLc], '#f2ede1');             // fuselage top
  poly(ctx, [nose, belly, tail], '#c9c2b2');                      // fuselage side shade
  poly(ctx, [P(-0.55, 0.62, 1.5), P(0.55, 0.62, 1.5), P(0.5, 0.6, 0.1), P(-0.5, 0.6, 0.1)], '#7fc4de'); // canopy
  const glint = P(0.2, 0.68, 1.1);
  if (glint) { ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(glint.sx, glint.sy, Math.max(1, 0.14 * glint.s), 0, 7); ctx.fill(); }

  // Gear legs and wheels when down.
  if (p.gearDown) {
    for (const s of [-1, 1]) {
      const hip = P(s * 0.85, -0.6, 0.7), wheel = P(s * 1.05, -1.6, 0.7);
      if (hip && wheel) {
        ctx.strokeStyle = '#2b2f36'; ctx.lineWidth = Math.max(1.1, 0.13 * wheel.s);
        ctx.beginPath(); ctx.moveTo(hip.sx, hip.sy); ctx.lineTo(wheel.sx, wheel.sy); ctx.stroke();
        ctx.fillStyle = '#17191d'; ctx.beginPath(); ctx.arc(wheel.sx, wheel.sy, Math.max(1.3, 0.34 * wheel.s), 0, 7); ctx.fill();
      }
    }
  }

  // Propeller: a blurred disc and two blade streaks at the nose.
  const pc = P(0, 0.15, 4.7);
  if (pc) {
    ctx.fillStyle = 'rgba(230,230,220,0.20)';
    ctx.beginPath(); ctx.ellipse(pc.sx, pc.sy, 0.3 * pc.s, 2.3 * pc.s, p.roll * 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(40,40,44,0.55)'; ctx.lineWidth = Math.max(1, 0.1 * pc.s);
    const a = p.propPhase;
    ctx.beginPath();
    ctx.moveTo(pc.sx + Math.cos(a) * 2.2 * pc.s, pc.sy + Math.sin(a) * 2.2 * pc.s);
    ctx.lineTo(pc.sx - Math.cos(a) * 2.2 * pc.s, pc.sy - Math.sin(a) * 2.2 * pc.s);
    ctx.stroke();
    ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(pc.sx, pc.sy, Math.max(1.3, 0.3 * pc.s), 0, 7); ctx.fill();
  }

  // Nav lights: red port, green starboard.
  dot(ctx, wingL, '#ff4d4d'); dot(ctx, wingR, '#4dff7a');
  // Damage smoke once the airframe is hurting.
  if (p.damage > 45 && !p.crashed) {
    const s = P(0, 0.5, -1);
    if (s) {
      ctx.fillStyle = 'rgba(50,50,55,0.35)';
      for (let i = 0; i < 4; i++) {
        const w = ((t * 30 + i * 17) % 60);
        ctx.beginPath(); ctx.arc(s.sx - w * 0.7, s.sy - w * 0.35, (0.4 + w * 0.025) * s.s, 0, 7); ctx.fill();
      }
    }
  }
}

function dot(ctx, pt, colour) {
  if (!pt) return;
  ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(pt.sx, pt.sy, Math.max(1.1, 0.16 * pt.s), 0, 7); ctx.fill();
}

function poly(ctx, pts, fill) {
  if (pts.some(q => !q)) return;
  ctx.fillStyle = fill; ctx.beginPath();
  ctx.moveTo(pts[0].sx, pts[0].sy);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
  ctx.closePath(); ctx.fill();
}

function planeForward(p) {
  const cp = Math.cos(p.pitch);
  return { x: Math.sin(p.heading) * cp, y: Math.sin(p.pitch), z: -Math.cos(p.heading) * cp };
}
function planeRight(p) {
  const f = planeForward(p);
  // Un-rolled right: perpendicular to forward, level with the world.
  let r = { x: -f.z, y: 0, z: f.x };
  const len = Math.hypot(r.x, r.z) || 1;
  r = { x: r.x / len, y: 0, z: r.z / len };
  const upBase = {
    x: r.y * f.z - r.z * f.y,
    y: r.z * f.x - r.x * f.z,
    z: r.x * f.y - r.y * f.x,
  };
  // Bank: positive roll drops the right wing.
  const cr = Math.cos(p.roll), sr = Math.sin(p.roll);
  return {
    x: r.x * cr - upBase.x * sr,
    y: r.y * cr - upBase.y * sr,
    z: r.z * cr - upBase.z * sr,
  };
}
function planeUp(p) {
  const f = planeForward(p);
  let r = { x: -f.z, y: 0, z: f.x };
  const len = Math.hypot(r.x, r.z) || 1;
  r = { x: r.x / len, y: 0, z: r.z / len };
  const upBase = {
    x: r.y * f.z - r.z * f.y,
    y: r.z * f.x - r.x * f.z,
    z: r.x * f.y - r.y * f.x,
  };
  const cr = Math.cos(p.roll), sr = Math.sin(p.roll);
  return {
    x: r.x * sr + upBase.x * cr,
    y: r.y * sr + upBase.y * cr,
    z: r.z * sr + upBase.z * cr,
  };
}
