// instruments.js — everything the pilot reads: compass strip, the ALT/SPD/HDG
// trio, a lit instrument panel with needle lag, warning lamps, the mission
// banner and the results card.
'use strict';

const NEEDLES = { spd: 0, alt: 0, vsi: 0 };

function drawInstruments(ctx, p, st, t) {
  NEEDLES.spd += (p.speed - NEEDLES.spd) * 0.12;
  NEEDLES.alt += (p.y - NEEDLES.alt) * 0.12;
  NEEDLES.vsi += (p.vy - NEEDLES.vsi) * 0.10;

  drawCompass(ctx, p);
  drawReadoutTrio(ctx, p);
  drawMissionBanner(ctx, p, st);
  drawScoreBox(ctx, st);
  drawPanel(ctx, p, st, t);
  drawWarnings(ctx, p, st, t);
  if (st.phase === 'done') drawResultsCard(ctx, st);
}

function drawCompass(ctx, p) {
  const cx = CFG.VIEW_W / 2, y = 14, w = 340;
  ctx.fillStyle = 'rgba(10,14,22,0.62)';
  roundRect(ctx, cx - w / 2, y, w, 34, 7); ctx.fill();
  const hdg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - w / 2, y, w, 34); ctx.clip();
  ctx.fillStyle = CFG.HUD_TEXT; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
  for (let d = -50; d <= 50; d += 5) {
    const deg = Math.round((hdg + d) / 5) * 5;
    const x = cx + ((deg - hdg) / 50) * (w / 2);
    const norm = ((deg % 360) + 360) % 360;
    ctx.fillRect(x, y + 24, 1.4, norm % 30 === 0 ? 8 : 5);
    if (norm % 30 === 0) {
      const label = norm === 0 ? 'N' : norm === 90 ? 'E' : norm === 180 ? 'S' : norm === 270 ? 'W' : String(norm / 10).padStart(2, '0');
      ctx.fillText(label, x, y + 20);
    }
  }
  ctx.restore();
  ctx.fillStyle = CFG.RING_NEXT;
  ctx.beginPath(); ctx.moveTo(cx - 6, y + 34); ctx.lineTo(cx + 6, y + 34); ctx.lineTo(cx, y + 42); ctx.closePath(); ctx.fill();
}

function drawReadoutTrio(ctx, p) {
  const hdg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
  const txt = `ALT ${Math.max(0, Math.round(p.y - 10))} m    SPD ${Math.round(p.speed * 3.6)} km/h    HDG ${String(Math.round(hdg)).padStart(3, '0')}°`;
  ctx.font = '600 19px system-ui'; ctx.textAlign = 'center';
  const w = ctx.measureText(txt).width + 34;
  ctx.fillStyle = 'rgba(10,14,22,0.62)';
  roundRect(ctx, CFG.VIEW_W / 2 - w / 2, 58, w, 30, 7); ctx.fill();
  ctx.fillStyle = CFG.HUD_TEXT;
  ctx.fillText(txt, CFG.VIEW_W / 2, 80);
}

function drawMissionBanner(ctx, p, st) {
  ctx.fillStyle = 'rgba(10,14,22,0.62)';
  roundRect(ctx, 16, 14, 252, 64, 8); ctx.fill();
  ctx.textAlign = 'left'; ctx.fillStyle = CFG.HUD_TEXT;
  ctx.font = '700 15px system-ui';
  ctx.fillText(st.phaseTitle, 28, 38);
  ctx.font = '12.5px system-ui'; ctx.fillStyle = '#bcd2ee';
  ctx.fillText(st.objective, 28, 58);
  if (st.nav) {
    // Direction arrow toward the current target, relative to the nose.
    const ax = 226, ay = 46;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(st.nav.bearingOff);
    ctx.fillStyle = CFG.RING_NEXT;
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 3); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#bcd2ee'; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(st.nav.dist)} m`, ax, 70);
  }
}

function drawScoreBox(ctx, st) {
  ctx.fillStyle = 'rgba(10,14,22,0.62)';
  roundRect(ctx, CFG.VIEW_W - 196, 14, 180, 64, 8); ctx.fill();
  ctx.textAlign = 'right'; ctx.fillStyle = CFG.HUD_TEXT;
  ctx.font = '700 16px system-ui';
  ctx.fillText(`SCORE ${st.score}`, CFG.VIEW_W - 28, 39);
  ctx.font = '12.5px system-ui'; ctx.fillStyle = '#bcd2ee';
  const mm = Math.floor(Math.max(0, st.timeLeft) / 60), ss = Math.floor(Math.max(0, st.timeLeft) % 60);
  ctx.fillText(`RINGS ${st.ringsHit}/8   ⏱ ${mm}:${String(ss).padStart(2, '0')}`, CFG.VIEW_W - 28, 60);
}

function drawPanel(ctx, p, st, t) {
  const y = CFG.VIEW_H - 128, h = 128;
  ctx.fillStyle = CFG.PANEL;
  ctx.fillRect(0, y, CFG.VIEW_W, h);
  ctx.fillStyle = CFG.PANEL_EDGE;
  ctx.fillRect(0, y, CFG.VIEW_W, 3);
  // faint glass glare across the panel
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(255,255,255,0.07)'); g.addColorStop(0.4, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, y, CFG.VIEW_W, h);

  drawAttitude(ctx, 86, y + 64, 46, p);
  drawDial(ctx, 196, y + 58, 40, NEEDLES.spd / 80, 'SPD', `${Math.round(p.speed * 3.6)}`, 'km/h');
  drawDial(ctx, 306, y + 58, 40, clamp(NEEDLES.alt / 320, 0, 1), 'ALT', `${Math.max(0, Math.round(p.y - 10))}`, 'm');
  drawVsi(ctx, 372, y + 18, NEEDLES.vsi);
  drawBar(ctx, 452, y + 30, 210, 'THROTTLE', p.throttle, '#7fc4de');
  drawBar(ctx, 452, y + 62, 210, 'FUEL', p.fuel / 100, p.fuel < 25 ? CFG.LAMP_RED : '#57e389');
  drawBar(ctx, 452, y + 94, 210, 'AIRFRAME', 1 - p.damage / 100, p.damage > 60 ? CFG.LAMP_RED : '#ffb35c');
  drawLamps(ctx, 716, y + 26, p, st, t);
  drawFlapText(ctx, 716, y + 92, p);
}

function drawAttitude(ctx, cx, cy, r, p) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-p.roll);
  const pitchPx = clamp(p.pitch, -0.5, 0.5) * r * 1.1;
  ctx.fillStyle = '#3f7fbf'; ctx.fillRect(-r * 1.5, -r * 1.5 + pitchPx, r * 3, r * 1.5);
  ctx.fillStyle = '#8a6a42'; ctx.fillRect(-r * 1.5, pitchPx, r * 3, r * 1.5);
  ctx.fillStyle = '#fff'; ctx.fillRect(-r * 1.5, pitchPx - 1, r * 3, 2);
  ctx.restore();
  ctx.strokeStyle = '#dfe7f2'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = CFG.RING_NEXT; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 20, cy); ctx.lineTo(cx - 6, cy); ctx.lineTo(cx, cy + 5); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx + 20, cy);
  ctx.stroke();
  label(ctx, cx, cy + r + 14, 'ATTITUDE');
}

function drawDial(ctx, cx, cy, r, frac, name, value, unit) {
  ctx.fillStyle = '#0b0f16';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#46536a'; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = '#aebdd2'; ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 5), cy + Math.sin(a) * (r - 5));
    ctx.lineTo(cx + Math.cos(a) * (r - 10), cy + Math.sin(a) * (r - 10));
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12)); ctx.stroke();
  ctx.fillStyle = CFG.HUD_TEXT; ctx.font = '700 14px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(value, cx, cy + r * 0.52);
  ctx.font = '9.5px system-ui'; ctx.fillStyle = '#8fa3bd';
  ctx.fillText(unit, cx, cy + r * 0.74);
  label(ctx, cx, cy + r + 14, name);
}

function drawVsi(ctx, x, y, vsi) {
  ctx.fillStyle = '#0b0f16'; roundRect(ctx, x, y, 26, 92, 5); ctx.fill();
  ctx.strokeStyle = '#46536a'; ctx.strokeRect(x, y, 26, 92);
  const mid = y + 46, px = clamp(vsi, -10, 10) / 10 * 40;
  ctx.fillStyle = vsi >= 0 ? '#57e389' : '#ff8a5c';
  ctx.fillRect(x + 4, Math.min(mid, mid - px), 18, Math.max(2, Math.abs(px)));
  ctx.fillStyle = '#fff'; ctx.fillRect(x + 2, mid - 1, 22, 2);
  label(ctx, x + 13, y + 106, 'VSI');
}

function drawBar(ctx, x, y, w, name, frac, colour) {
  ctx.fillStyle = '#8fa3bd'; ctx.font = '10.5px system-ui'; ctx.textAlign = 'left';
  ctx.fillText(name, x, y - 4);
  ctx.fillStyle = '#0b0f16'; roundRect(ctx, x, y, w, 13, 4); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) { roundRect(ctx, x, y, w * clamp(frac, 0, 1), 13, 4); ctx.fill(); }
  ctx.fillStyle = CFG.HUD_TEXT; ctx.font = '700 11.5px system-ui'; ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(frac * 100)}%`, x + w + 38, y + 11);
}

function drawLamps(ctx, x, y, p, st, t) {
  const lamps = [
    { txt: 'GEAR', on: true, colour: p.gearDown ? CFG.LAMP_GREEN : CFG.LAMP_RED },
    { txt: 'STALL', on: !p.onGround && p.speed < CFG.STALL_SPEED, colour: CFG.LAMP_RED, blink: true },
    { txt: 'FUEL', on: p.fuel < 25, colour: p.fuel < 10 ? CFG.LAMP_RED : CFG.LAMP_AMBER },
    { txt: 'AUTO', on: st.autopilot, colour: '#7fc4de' },
  ];
  lamps.forEach((L, i) => {
    const lx = x + (i % 2) * 108, ly = y + Math.floor(i / 2) * 34;
    const lit = L.on && (!L.blink || Math.sin(t * 9) > -0.2);
    ctx.fillStyle = lit ? L.colour : '#232a36';
    roundRect(ctx, lx, ly, 96, 26, 5); ctx.fill();
    ctx.fillStyle = lit ? '#10141f' : '#5a6a80';
    ctx.font = '700 12px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(L.txt, lx + 48, ly + 17);
  });
}

function drawFlapText(ctx, x, y, p) {
  ctx.fillStyle = '#8fa3bd'; ctx.font = '11px system-ui'; ctx.textAlign = 'left';
  ctx.fillText(p.onGround ? 'ON THE GROUND' : p.gearDown ? 'GEAR DOWN · THREE GREEN' : 'GEAR UP · CLEAN', x, y);
}

function drawWarnings(ctx, p, st, t) {
  let warn = null;
  if (!p.onGround && p.speed < CFG.STALL_SPEED && p.speed > 4) warn = 'STALL';
  else if (st.phase === 'approach' && !p.gearDown && p.y < 90) warn = 'GEAR UP — LOWER THE GEAR';
  else if (p.fuel <= 0) warn = 'FUEL EXHAUSTED — GLIDE';
  if (!warn || Math.sin(t * 8) < -0.35) return;
  ctx.font = '800 30px system-ui'; ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5a4d';
  ctx.fillText(warn, CFG.VIEW_W / 2, 140);
}

function drawResultsCard(ctx, st) {
  ctx.fillStyle = 'rgba(8,11,18,0.72)';
  ctx.fillRect(0, 0, CFG.VIEW_W, CFG.VIEW_H);
  ctx.fillStyle = '#141a24';
  roundRect(ctx, CFG.VIEW_W / 2 - 250, 190, 500, 300, 14); ctx.fill();
  ctx.strokeStyle = CFG.PANEL_EDGE; ctx.lineWidth = 2;
  roundRect(ctx, CFG.VIEW_W / 2 - 250, 190, 500, 300, 14); ctx.stroke();
  ctx.textAlign = 'center'; ctx.fillStyle = CFG.RING_NEXT;
  ctx.font = '800 30px system-ui';
  ctx.fillText(st.resultTitle, CFG.VIEW_W / 2, 248);
  ctx.fillStyle = CFG.HUD_TEXT; ctx.font = '16px system-ui';
  st.resultLines.forEach((line, i) => ctx.fillText(line, CFG.VIEW_W / 2, 292 + i * 27));
  ctx.fillStyle = '#8fa3bd'; ctx.font = '12.5px system-ui';
  ctx.fillText('Next sortie rolling shortly…', CFG.VIEW_W / 2, 462);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function label(ctx, cx, y, txt) {
  ctx.fillStyle = '#8fa3bd'; ctx.font = '9.5px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(txt, cx, y);
}
