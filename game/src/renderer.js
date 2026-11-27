// renderer.js — the dawn world on canvas: sky, sea, island terrain, the runway,
// the glowing ring course and the landmarks, all in one perspective view.
'use strict';

const VIEW = {
  cam: { x: 0, y: 0, z: 0 }, right: { x: 1, y: 0, z: 0 },
  up: { x: 0, y: 1, z: 0 }, fwd: { x: 0, y: 0, z: -1 }, focal: 520,

  setFromPlane(p) {
    const f = planeForward(p), u = planeUp(p);
    this.cam = {
      x: p.x - f.x * 15 + u.x * 5.2,
      y: p.y - f.y * 15 + u.y * 5.2,
      z: p.z - f.z * 15 + u.z * 5.2,
    };
    let l = norm({
      x: p.x + f.x * 90 - this.cam.x,
      y: p.y + f.y * 90 - this.cam.y,
      z: p.z + f.z * 90 - this.cam.z,
    });
    let r0 = norm({ x: -l.z, y: 0, z: l.x });
    if (!isFinite(r0.x) || (r0.x === 0 && r0.z === 0)) r0 = { x: 1, y: 0, z: 0 };
    const u0 = cross(r0, l);
    const rho = p.roll * 0.5; // the camera banks with the plane, but only halfway
    const cr = Math.cos(rho), sr = Math.sin(rho);
    this.right = { x: r0.x * cr - u0.x * sr, y: r0.y * cr - u0.y * sr, z: r0.z * cr - u0.z * sr };
    this.up = { x: r0.x * sr + u0.x * cr, y: r0.y * sr + u0.y * cr, z: r0.z * sr + u0.z * cr };
    this.fwd = l;
  },

  project(x, y, z) {
    const dx = x - this.cam.x, dy = y - this.cam.y, dz = z - this.cam.z;
    const cz = dx * this.fwd.x + dy * this.fwd.y + dz * this.fwd.z;
    if (cz < 1.2) return null;
    const cx = dx * this.right.x + dy * this.right.y + dz * this.right.z;
    const cy = dx * this.up.x + dy * this.up.y + dz * this.up.z;
    return {
      sx: CFG.VIEW_W / 2 + (cx * this.focal) / cz,
      sy: CFG.VIEW_H * 0.52 - (cy * this.focal) / cz,
      s: this.focal / cz, depth: cz,
    };
  },
};

function norm(v) {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}
function cross(a, b) {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

function drawScene(ctx, p, st, t) {
  VIEW.setFromPlane(p);
  drawSky(ctx);
  drawSun(ctx);
  drawSeaBand(ctx);
  drawTerrain(ctx, p);
  drawRunway(ctx);
  drawRings(ctx, st, t);
  drawLandmarks(ctx, t);
  drawClouds(ctx);
  drawPlane(ctx, p, VIEW, t);
}

function drawSky(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, CFG.VIEW_H);
  g.addColorStop(0, CFG.SKY_TOP);
  g.addColorStop(0.45, CFG.SKY_MID);
  g.addColorStop(0.62, CFG.SKY_LOW);
  g.addColorStop(0.75, CFG.SEA_DEEP);
  g.addColorStop(1, CFG.SEA_DEEP);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CFG.VIEW_W, CFG.VIEW_H);
}

function drawSun(ctx) {
  const dir = norm({ x: 0.62, y: 0.16, z: -0.42 });
  const sp = VIEW.project(VIEW.cam.x + dir.x * 4200, VIEW.cam.y + dir.y * 4200, VIEW.cam.z + dir.z * 4200);
  if (!sp) return;
  const r = 190;
  const g = ctx.createRadialGradient(sp.sx, sp.sy, 8, sp.sx, sp.sy, r);
  g.addColorStop(0, CFG.SUN_CORE);
  g.addColorStop(0.25, CFG.SUN_GLOW);
  g.addColorStop(1, 'rgba(255,179,92,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(sp.sx, sp.sy, r, 0, 7); ctx.fill();
}

function drawSeaBand(ctx) {
  const far = VIEW.project(VIEW.cam.x + VIEW.fwd.x * 6000, 0, VIEW.cam.z + VIEW.fwd.z * 6000);
  if (!far) return;
  ctx.fillStyle = CFG.SEA_DEEP;
  ctx.fillRect(0, far.sy, CFG.VIEW_W, CFG.VIEW_H - far.sy);
}

const GRID_N = 44, GRID_STEP = 95;
function drawTerrain(ctx, p) {
  const cx0 = Math.round(p.x / GRID_STEP) * GRID_STEP;
  const cz0 = Math.round(p.z / GRID_STEP) * GRID_STEP;
  const half = (GRID_N / 2) * GRID_STEP;
  const quads = [];
  for (let i = 0; i < GRID_N; i++) {
    for (let j = 0; j < GRID_N; j++) {
      const x = cx0 - half + i * GRID_STEP, z = cz0 - half + j * GRID_STEP;
      const h00 = WORLD.terrainHeight(x, z), h10 = WORLD.terrainHeight(x + GRID_STEP, z);
      const h01 = WORLD.terrainHeight(x, z + GRID_STEP), h11 = WORLD.terrainHeight(x + GRID_STEP, z + GRID_STEP);
      const hav = (h00 + h10 + h01 + h11) / 4;
      const dx = x + GRID_STEP / 2 - VIEW.cam.x, dz = z + GRID_STEP / 2 - VIEW.cam.z;
      const depth = dx * VIEW.fwd.x + dz * VIEW.fwd.z;
      if (depth < -GRID_STEP) continue;
      quads.push({ x, z, h00, h10, h01, h11, hav, depth });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) {
    const a = VIEW.project(q.x, q.h00, q.z), b = VIEW.project(q.x + GRID_STEP, q.h10, q.z);
    const c = VIEW.project(q.x + GRID_STEP, q.h11, q.z + GRID_STEP), d = VIEW.project(q.x, q.h01, q.z + GRID_STEP);
    if (!a || !b || !c || !d) continue;
    if (Math.max(a.sx, b.sx, c.sx, d.sx) < -40 || Math.min(a.sx, b.sx, c.sx, d.sx) > CFG.VIEW_W + 40) continue;
    if (Math.max(a.sy, b.sy, c.sy, d.sy) < -40 || Math.min(a.sy, b.sy, c.sy, d.sy) > CFG.VIEW_H + 40) continue;
    // One light: higher east faces catch the dawn, kept gentle so the
    // facets read as soft low-poly ground rather than a wireframe.
    const shade = clamp(0.90 + (q.h10 - q.h00) * 0.006 + (q.hav > 1 ? 0.04 : 0), 0.78, 1.08);
    ctx.fillStyle = shadeColour(WORLD.groundColour(q.hav, q.x, q.z), shade);
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.lineTo(c.sx, c.sy); ctx.lineTo(d.sx, d.sy);
    ctx.closePath(); ctx.fill();
  }
}

function shadeColour(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
  const b = clamp(Math.round((n & 255) * f), 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawRunway(ctx) {
  const R = COURSE.RUNWAY, y = R.elev + 0.25;
  // Drawn in slices along its length, so the part behind the camera
  // never vetoes the part ahead.
  const SLICES = 12, len = (R.x1 - R.x0) / SLICES;
  ctx.fillStyle = CFG.RUNWAY;
  for (let i = 0; i < SLICES; i++) {
    const xa = R.x0 + i * len;
    quad(ctx, xa, y, -R.halfWidth, xa + len + 0.5, y, R.halfWidth);
  }
  // Centreline dashes and threshold bars.
  ctx.fillStyle = CFG.RUNWAY_LINE;
  for (let x = R.x0 + 26; x < R.x1 - 20; x += 46) {
    quad(ctx, x, y, -0.9, x + 20, y, 0.9);
  }
  for (const bx of [R.x0 + 8, R.x1 - 14]) for (let z = -12; z <= 12; z += 6) quad(ctx, bx, y, z, bx + 5, y, z + 3);
  // Edge lights.
  ctx.fillStyle = '#ffca7a';
  for (let x = R.x0; x <= R.x1; x += 64) for (const z of [-R.halfWidth - 2, R.halfWidth + 2]) {
    const lp = VIEW.project(x, y + 0.4, z);
    if (lp) { ctx.beginPath(); ctx.arc(lp.sx, lp.sy, Math.max(1, 0.35 * lp.s), 0, 7); ctx.fill(); }
  }
}

function quad(ctx, x0, y0, z0, x1, y1, z1) {
  const a = VIEW.project(x0, y0, z0), b = VIEW.project(x1, y0, z0);
  const c = VIEW.project(x1, y1, z1), d = VIEW.project(x0, y1, z1);
  if (!a || !b || !c || !d) return;
  ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.lineTo(c.sx, c.sy); ctx.lineTo(d.sx, d.sy);
  ctx.closePath(); ctx.fill();
}

function drawRings(ctx, st, t) {
  const rings = WORLD.RINGS;
  for (let i = rings.length - 1; i >= 0; i--) {
    const ring = rings[i];
    const state = i < st.ringsHit ? 'done' : i === st.ringsHit ? 'next' : 'later';
    const prev = i === 0 ? { x: COURSE.RUNWAY.x1, y: 60, z: 0 } : rings[i - 1];
    const next = i === rings.length - 1 ? COURSE.APPROACH_FIX : rings[i + 1];
    const tan = norm({ x: next.x - prev.x, y: next.y - prev.y, z: next.z - prev.z });
    const u = norm(cross(tan, { x: 0, y: 1, z: 0 }));
    const v = cross(u, tan);
    const pulse = state === 'next' ? 1 + Math.sin(t * 5) * 0.05 : 1;
    const pts = [];
    let ok = true;
    for (let k = 0; k <= 30; k++) {
      const a = (k / 30) * Math.PI * 2;
      const px = ring.x + (u.x * Math.cos(a) + v.x * Math.sin(a)) * CFG.RING_RADIUS * pulse;
      const py = ring.y + (u.y * Math.cos(a) + v.y * Math.sin(a)) * CFG.RING_RADIUS * pulse;
      const pz = ring.z + (u.z * Math.cos(a) + v.z * Math.sin(a)) * CFG.RING_RADIUS * pulse;
      const sp = VIEW.project(px, py, pz);
      if (!sp) { ok = false; break; }
      pts.push(sp);
    }
    if (!ok || pts.length < 8) continue;
    ctx.strokeStyle = state === 'done' ? CFG.RING_DONE : state === 'next' ? CFG.RING_NEXT : CFG.RING_LATER;
    ctx.globalAlpha = state === 'later' ? 0.5 : 0.95;
    ctx.lineWidth = Math.max(1.6, 0.5 * pts[0].s);
    ctx.shadowBlur = state === 'next' ? 16 : 0;
    ctx.shadowColor = CFG.RING_NEXT;
    ctx.beginPath();
    ctx.moveTo(pts[0].sx, pts[0].sy);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].sx, pts[k].sy);
    ctx.stroke();
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  }
}

function drawLandmarks(ctx, t) {
  for (const lm of WORLD.LANDMARKS) {
    const base = WORLD.terrainHeight(lm.x, lm.z);
    if (lm.kind === 'lighthouse') {
      for (let s = 0; s < 5; s++) {
        const y0 = base + s * 5.4;
        const w0 = 3.4 - s * 0.35;
        bandBox(ctx, lm.x, y0, lm.z, w0, 5.4, s % 2 ? '#e8e4da' : '#d23c2a');
      }
      const lamp = VIEW.project(lm.x, base + 29, lm.z);
      if (lamp) {
        ctx.fillStyle = '#ffe9a3';
        ctx.shadowBlur = 18; ctx.shadowColor = '#ffd94d';
        ctx.beginPath(); ctx.arc(lamp.sx, lamp.sy, Math.max(1.4, 0.55 * lamp.s), 0, 7); ctx.fill();
        ctx.shadowBlur = 0;
      }
    } else if (lm.kind === 'windmill') {
      const top = VIEW.project(lm.x, base + 15, lm.z);
      const bot = VIEW.project(lm.x, base, lm.z);
      if (top && bot) {
        ctx.strokeStyle = '#e8e4da'; ctx.lineWidth = Math.max(1.1, 0.32 * top.s);
        ctx.beginPath(); ctx.moveTo(bot.sx, bot.sy); ctx.lineTo(top.sx, top.sy); ctx.stroke();
        for (let b = 0; b < 3; b++) {
          const a = t * 1.7 + lm.phase + (b * Math.PI * 2) / 3;
          ctx.beginPath(); ctx.moveTo(top.sx, top.sy);
          ctx.lineTo(top.sx + Math.cos(a) * 7 * top.s, top.sy + Math.sin(a) * 7 * top.s); ctx.stroke();
        }
      }
    } else if (lm.kind === 'smoke') {
      const topY = base + 4;
      for (let i = 0; i < 5; i++) {
        const rise = ((t * 9 + i * 21) % 95);
        const sp = VIEW.project(lm.x + rise * 0.5, topY + rise, lm.z + rise * 0.2);
        if (sp) {
          ctx.fillStyle = `rgba(235,235,240,${0.30 - rise * 0.0028})`;
          ctx.beginPath(); ctx.arc(sp.sx, sp.sy, (1 + rise * 0.06) * sp.s, 0, 7); ctx.fill();
        }
      }
    }
  }
}

function bandBox(ctx, x, y, z, w, h, colour) {
  ctx.fillStyle = colour;
  quad(ctx, x - w, y, z - w, x + w, y + h, z - w);
  quad(ctx, x - w, y, z + w, x + w, y + h, z + w);
  quad(ctx, x - w, y, z - w, x - w, y + h, z + w);
  quad(ctx, x + w, y, z - w, x + w, y + h, z + w);
}

function drawClouds(ctx) {
  ctx.fillStyle = 'rgba(255,244,230,0.55)';
  for (const c of WORLD.CLOUDS) {
    const sp = VIEW.project(c.x, c.y, c.z);
    if (!sp || sp.depth > 5200) continue;
    const w = c.s * sp.s;
    if (w < 6) continue;
    for (const [ox, oy, ow] of [[0, 0, 1], [-0.5, 0.14, 0.62], [0.52, 0.12, 0.7]]) {
      ctx.beginPath();
      ctx.ellipse(sp.sx + ox * w, sp.sy + oy * w * 0.4, w * ow, w * 0.30, 0, 0, 7);
      ctx.fill();
    }
  }
}
