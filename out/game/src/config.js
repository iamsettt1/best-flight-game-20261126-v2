// config.js — every constant Dawn Circuit flies by: world, physics, course, colours.
'use strict';

const CFG = {
  // Canvas / view
  VIEW_W: 1024,
  VIEW_H: 768,
  FOV: 1.05,               // horizontal-ish field of view factor for projection

  // Physics (arcade, tuned so throttle and turn discipline matter)
  MAX_THRUST_ACCEL: 8.6,   // m/s^2 at full throttle
  DRAG_K: 0.0033,          // quadratic drag; top speed ~51 m/s at full throttle
  STALL_SPEED: 26,         // m/s — below this the wing stops holding the nose up
  ROTATE_SPEED: 30,        // m/s — autopilot pulls up here on the roll
  MAX_BANK: 1.05,          // rad (~60 deg)
  MAX_PITCH: 0.5,          // rad
  PITCH_RATE: 0.9,         // rad/s at full authority
  ROLL_RATE: 2.2,          // rad/s at full authority
  BANK_SINK: 5.5,          // extra sink at 60 deg bank: turns cost altitude
  GROUND_EFFECT: 3.5,      // metres above the surface where the flare cushions

  // Fuel & damage
  FUEL_START: 100,
  FUEL_BURN_BASE: 0.10,    // per second, engine idling along
  FUEL_BURN_THROTTLE: 0.30,// extra per second at full throttle
  DMG_ROUGH_FIELD: 35,     // off-runway gentle arrival
  DMG_FIRM: 10,            // runway sink 2..4 m/s
  DMG_HARD: 30,            // runway sink 4..6 m/s

  // Round
  ROUND_SECONDS: 240,
  RING_SCORE: 100,
  RING_RADIUS: 26,         // metres, the torus the pilot must thread
  RING_PASS_DIST: 34,      // centre distance that counts as threading it

  // Dawn palette — one style everywhere: peach sky, teal sea, warm sun.
  SKY_TOP: '#2e4a7a',
  SKY_MID: '#7fa8c9',
  SKY_LOW: '#f7c98b',
  SUN_CORE: '#fff3c4',
  SUN_GLOW: '#ffb35c',
  SEA: '#1d6f77',
  SEA_DEEP: '#155e66',
  SAND: '#e8d8a0',
  GRASS: '#5da85e',
  GRASS_DRY: '#8fae56',
  ROCK: '#8d8378',
  SNOW: '#f4f6f8',
  RUNWAY: '#3c4148',
  RUNWAY_LINE: '#f5f2e6',
  RING_NEXT: '#ffd94d',
  RING_LATER: '#bfe3ff',
  RING_DONE: '#57e389',
  PANEL: '#141a24',
  PANEL_EDGE: '#3a4658',
  LAMP_GREEN: '#57e389',
  LAMP_AMBER: '#ffb35c',
  LAMP_RED: '#ff5a4d',
  HUD_TEXT: '#eaf2ff',
};

const COURSE = {
  // Runway: along +X (east), centre at origin, on the main island plateau.
  RUNWAY: { x0: -320, x1: 320, halfWidth: 16, elev: 10, heading: Math.PI / 2 },
  START: { x: -270, z: 0 },
  // Approach fix west of the field, aligned with the runway centreline.
  APPROACH_FIX: { x: -1500, y: 64, z: 0 },
  TOUCHDOWN: { x0: -260, x1: 160 },
};
