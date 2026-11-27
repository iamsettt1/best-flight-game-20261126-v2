// world.js — the island archipelago: heightfield, landmarks and the ring course.
// Terrain is a sum of smooth island bumps over a sea floor, with the home
// runway carved flat into the main island's plateau.
'use strict';

const WORLD = (() => {
  // Each island: centre (x,z), radius, peak height, sharpness of the cone.
  const ISLANDS = [
    { x: 0, z: 0, r: 1050, h: 26, name: 'home' },        // main island, runway plateau
    { x: 2650, z: -1450, r: 620, h: 185, name: 'volcano' }, // the volcano island
    { x: -1950, z: 1250, r: 480, h: 44, name: 'gull' },  // gull island, lighthouse point
    { x: 900, z: 1750, r: 380, h: 22, name: 'sandbar' }, // low southern islet
    { x: -900, z: -1900, r: 430, h: 58, name: 'north' }, // northern headland island
  ];

  const R = COURSE.RUNWAY;

  function bump(x, z, isl) {
    const dx = x - isl.x, dz = z - isl.z;
    const d2 = (dx * dx + dz * dz) / (isl.r * isl.r);
    if (d2 >= 4) return 0;
    const t = Math.exp(-d2 * 1.9);
    return isl.h * t;
  }

  // Raw terrain height in metres (sea level 0, sea floor below).
  function terrainHeight(x, z) {
    let h = -7;
    for (const isl of ISLANDS) h += bump(x, z, isl);
    // Carve the runway plateau: blend to a flat strip at runway elevation.
    const inX = smoothBand(x, R.x0 - 90, R.x0 + 30, R.x1 - 30, R.x1 + 90);
    const inZ = smoothBand(z, -R.halfWidth - 55, -R.halfWidth - 10, R.halfWidth + 10, R.halfWidth + 55);
    const w = inX * inZ;
    return h * (1 - w) + R.elev * w;
  }

  function smoothBand(v, a, b, c, d) {
    const up = clamp01((v - a) / (b - a));
    const dn = clamp01((d - v) / (d - c));
    return Math.min(up, dn);
  }

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  function onRunway(x, z) {
    return x >= R.x0 && x <= R.x1 && Math.abs(z) <= R.halfWidth;
  }

  // Colour of the ground at a height, in the dawn style.
  function groundColour(h, x, z) {
    if (h < 0.6) return CFG.SEA;
    if (h < 2.2) return CFG.SAND;
    if (h < 42) return ((x * 31 + z * 17) % 13 < 6) ? CFG.GRASS : CFG.GRASS_DRY;
    if (h < 120) return CFG.ROCK;
    return CFG.SNOW;
  }

  // The ring course: out over the bay, around the volcano, home again.
  const RINGS = [
    { x: 720, y: 78, z: 0 },
    { x: 1450, y: 112, z: -260 },
    { x: 2080, y: 150, z: -720 },
    { x: 2520, y: 205, z: -1300 },
    { x: 1980, y: 155, z: -1820 },
    { x: 1050, y: 122, z: -1560 },
    { x: 240, y: 96, z: -1120 },
    { x: -620, y: 82, z: -520 },
  ];

  const LANDMARKS = [
    { kind: 'lighthouse', x: -2280, z: 1080 },
    { kind: 'windmill', x: 520, z: -620, phase: 0.0 },
    { kind: 'windmill', x: 730, z: -430, phase: 2.1 },
    { kind: 'windmill', x: 330, z: -780, phase: 4.2 },
    { kind: 'smoke', x: 2650, z: -1450 },
  ];

  const CLOUDS = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + (i % 5) * 0.37;
    const rad = 1400 + (i % 7) * 420;
    CLOUDS.push({ x: Math.cos(a) * rad, y: 250 + (i % 4) * 36, z: Math.sin(a) * rad, s: 130 + (i % 5) * 46 });
  }

  return { ISLANDS, RINGS, LANDMARKS, CLOUDS, terrainHeight, groundColour, onRunway };
})();
