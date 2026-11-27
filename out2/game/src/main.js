// main.js — Dawn Circuit: the game loop, input, phases, scoring and the round
// timer. A sortie is one round: takeoff, eight rings, one landing. The round
// always ends — on touchdown, on a crash, or when the clock runs out — and the
// next sortie rolls by itself. Match state is exposed on window.GAME_STATE.
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const keys = {};
let lastTouchT = -10;   // last moment the player touched the controls
let simT = 0;

const st = {
  phase: 'takeoff', phaseTitle: '', objective: '',
  ringsHit: 0, score: 0, timeLeft: CFG.ROUND_SECONDS,
  nav: null, autopilot: true, resultTitle: '', resultLines: [], endT: 0,
  landingGrade: '', landed: false,
};

let plane = newPlane();

function resetSortie() {
  plane = newPlane();
  st.phase = 'takeoff';
  st.apFinal = false;
  st.ringsHit = 0; st.score = 0; st.timeLeft = CFG.ROUND_SECONDS;
  st.endT = 0; st.landed = false; st.landingGrade = '';
  st.resultTitle = ''; st.resultLines = [];
}

addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  lastTouchT = simT;
  if (e.key.toLowerCase() === 'g' && !e.repeat) plane.gearDown = !plane.gearDown;
  if (e.key.toLowerCase() === 'r') resetSortie();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
addEventListener('mousedown', () => { lastTouchT = simT; });

function playerInput() {
  const input = { pitch: 0, roll: 0, throttle: 0 };
  if (keys['arrowup']) input.pitch += 1;    // climb
  if (keys['arrowdown']) input.pitch -= 1;  // descend
  if (keys['arrowleft'] || keys['a']) input.roll -= 1;
  if (keys['arrowright'] || keys['d']) input.roll += 1;
  if (keys['w'] || keys['shift']) input.throttle += 1;
  if (keys['s'] || keys['control']) input.throttle -= 1;
  return input;
}

function currentTarget() {
  if (st.phase === 'takeoff') return WORLD.RINGS[0];
  if (st.phase === 'circuit') return WORLD.RINGS[Math.min(st.ringsHit, 7)];
  if (st.phase === 'approach') {
    const fix = COURSE.APPROACH_FIX;
    return (!st.apFinal && Math.hypot(fix.x - plane.x, fix.z - plane.z) > 200)
      ? fix : { x: -60, y: COURSE.RUNWAY.elev, z: 0 };
  }
  return null;
}

function updateNav() {
  const tgt = currentTarget();
  if (!tgt) { st.nav = null; return; }
  const dx = tgt.x - plane.x, dz = tgt.z - plane.z;
  const desired = Math.atan2(dx, -dz);
  st.nav = { bearingOff: wrapAngle(desired - plane.heading), dist: Math.hypot(dx, dz) };
}

function gradeTouchdown(td) {
  if (plane.ditched) return finishSortie('DITCHED IN THE BAY', 'The sea took the aeroplane.');
  if (plane.crashed) return finishSortie('CRASHED', 'The airframe came apart on arrival.');
  if (plane.fieldLanding) {
    st.score += 60;
    return finishSortie('PUT DOWN IN A FIELD', 'Off-runway, bent, but walked away.');
  }
  if (td && td.runway && !st.landingGrade) {
    const sink = td.sink;
    let grade, pts;
    if (sink < 1.2) { grade = 'GREASED IT'; pts = 300; }
    else if (sink < 2) { grade = 'SMOOTH'; pts = 240; }
    else if (sink < 3.2) { grade = 'FIRM'; pts = 170; }
    else if (sink < 4.5) { grade = 'HARD'; pts = 100; }
    else { grade = 'TEETH-RATTLING'; pts = 40; }
    const centre = Math.abs(plane.z) < 6 ? 50 : 0;
    st.landingGrade = grade;
    st.score += pts + centre + Math.round(Math.max(0, st.timeLeft));
    st.landed = true;
  } else if (td && td.runway) {
    st.landed = true; // a bounce after grading still counts as home
  }
}

function finishSortie(title, why) {
  if (st.phase === 'done') return;
  st.phase = 'done'; st.endT = 0;
  st.resultTitle = title;
  st.resultLines = [
    why,
    `Rings threaded: ${st.ringsHit} of 8`,
    st.landingGrade ? `Landing: ${st.landingGrade}` : '',
    `Airframe damage: ${Math.round(plane.damage)}% · Fuel left: ${Math.round(plane.fuel)}%`,
    `FINAL SCORE ${st.score}`,
  ].filter(Boolean);
}

function step(dt) {
  simT += dt;
  if (st.phase !== 'done') st.timeLeft -= dt;

  // Who is flying? The player, if they touched anything in the last 3 s.
  st.autopilot = (simT - lastTouchT) > 3 || st.phase === 'done';
  let input, gear = plane.gearDown;
  if (st.autopilot) {
    const ap = AUTOPILOT.fly(plane, st);
    input = ap.input; gear = ap.gearDown;
  } else {
    input = playerInput();
  }
  plane.gearDown = gear;

  // Physics in fixed substeps; watch every substep for the touchdown moment.
  let remaining = dt;
  while (remaining > 0) {
    const h = Math.min(remaining, 1 / 60);
    stepPlane(plane, input, h);
    remaining -= h;
    if (plane.touchdown) {
      const td = plane.touchdown;
      if (st.phase === 'approach' || plane.crashed || plane.fieldLanding) gradeTouchdown(td);
      else if (plane.crashed) gradeTouchdown(td);
    }
    if (plane.crashed && st.phase !== 'done') gradeTouchdown(null);
  }

  // Phase flow.
  if (st.phase === 'takeoff' && !plane.onGround && plane.y > COURSE.RUNWAY.elev + 26) st.phase = 'circuit';
  if (st.phase === 'circuit') {
    const r = WORLD.RINGS[st.ringsHit];
    if (r && Math.hypot(plane.x - r.x, plane.y - r.y, plane.z - r.z) < CFG.RING_PASS_DIST) {
      st.ringsHit++; st.score += CFG.RING_SCORE;
      if (st.ringsHit >= 8) st.phase = 'approach';
    }
  }
  if (st.phase === 'approach' && st.landed && plane.stopped) finishSortie('SORTIE COMPLETE', 'Home again, on the deck, in one piece.');
  if (st.phase !== 'done' && st.timeLeft <= 0) finishSortie('OUT OF TIME', 'The clock closed the sortie.');
  if (st.phase === 'done') { st.endT += dt; if (st.endT > 7) resetSortie(); }

  // Banner text.
  if (st.phase === 'takeoff') { st.phaseTitle = 'TAKEOFF'; st.objective = 'Full throttle — rotate at 30 m/s'; }
  else if (st.phase === 'circuit') { st.phaseTitle = 'RING CIRCUIT'; st.objective = `Thread the gold ring — ${st.ringsHit} of 8 done`; }
  else if (st.phase === 'approach') { st.phaseTitle = 'FINAL APPROACH'; st.objective = 'Gear down, aim at the numbers, flare gently'; }
  else { st.phaseTitle = 'SORTIE OVER'; st.objective = ''; }
  updateNav();

  window.GAME_STATE = {
    game: 'dawn-circuit', phase: st.phase,
    speedKmh: Math.round(plane.speed * 3.6),
    altitudeM: Math.max(0, Math.round(plane.y - COURSE.RUNWAY.elev)),
    headingDeg: Math.round(((plane.heading * 180 / Math.PI) % 360 + 360) % 360),
    ringsHit: st.ringsHit, fuelPct: Math.round(plane.fuel),
    damagePct: Math.round(plane.damage), score: st.score,
    roundEndsInS: Math.max(0, Math.round(st.timeLeft)),
    autopilot: st.autopilot, onGround: plane.onGround, crashed: plane.crashed,
  };
}

let lastNow = performance.now();
function frame(now) {
  let dt = Math.min((now - lastNow) / 1000, 0.05);
  lastNow = now;
  step(dt);
  drawScene(ctx, plane, st, simT);
  drawInstruments(ctx, plane, st, simT);
  requestAnimationFrame(frame);
}

// Screenshot/dev aid: ?t=<seconds> fast-forwards the sortie to that moment
// (the autopilot flies it, exactly as it would in real time) before the
// first frame is drawn.
const startT = parseFloat(new URLSearchParams(location.search).get('t') || '0');
if (startT > 0) {
  const h = 1 / 60;
  const n = Math.floor(startT / h);
  for (let i = 0; i < n; i++) step(h);
  lastNow = performance.now();
}
requestAnimationFrame(frame);
