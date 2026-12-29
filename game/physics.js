// Curling physics core — pure, testable, no DOM. Units: metres, seconds.
(function (root) {
  'use strict';
  var SHEET = { width: 4.75, length: 45.72, houseY: 38.4, houseR: 1.83, stoneR: 0.145, hackY: 2.0 };
  var FRICTION = 0.055;      // m/s^2 baseline ice friction (tuned for game feel)
  var CURL = 0.008;          // lateral accel per unit spin at low speed
  var RESTITUTION = 0.92;

  function makeStone(x, y, team) { return { x: x, y: y, vx: 0, vy: 0, spin: 0, team: team, moving: false, out: false }; }

  function launch(stone, angleDeg, power, spin) {
    var a = angleDeg * Math.PI / 180;
    var speed = 0.9 + power * 1.9; // power 0..1 -> 0.9..2.8 m/s; draw ~0.57
    stone.vx = Math.sin(a) * speed;
    stone.vy = Math.cos(a) * speed;
    stone.spin = Math.max(-1, Math.min(1, spin));
    stone.moving = true; stone.out = false;
    return stone;
  }

  // sweep: 0..1 reduces friction while stone is moving
  function step(stones, dt, sweep) {
    var fric = FRICTION * (1 - 0.45 * Math.max(0, Math.min(1, sweep || 0)));
    stones.forEach(function (s) {
      if (!s.moving || s.out) return;
      var sp = Math.hypot(s.vx, s.vy);
      if (sp <= 0.001) { s.vx = s.vy = 0; s.moving = false; return; }
      // curl grows as stone slows (real curling behaviour)
      var curlAccel = CURL * s.spin * Math.max(0, 1 - sp / 2.2);
      var px = s.vy / sp, py = -s.vx / sp; // perpendicular
      s.vx += px * curlAccel * dt;
      s.vy += py * curlAccel * dt;
      var dec = fric * dt;
      var nsp = Math.max(0, sp - dec);
      if (nsp === 0) { s.vx = s.vy = 0; s.moving = false; }
      else { s.vx *= nsp / sp; s.vy *= nsp / sp; }
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (Math.abs(s.x) > SHEET.width / 2 + SHEET.stoneR || s.y > SHEET.length || s.y < 0) {
        s.out = true; s.moving = false; s.vx = s.vy = 0;
      }
    });
    // collisions: equal-mass elastic with restitution
    for (var i = 0; i < stones.length; i++) for (var j = i + 1; j < stones.length; j++) {
      var a = stones[i], b = stones[j];
      if (a.out || b.out) continue;
      var dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = SHEET.stoneR * 2;
      if (d > 0 && d < min) {
        var nx = dx / d, ny = dy / d, overlap = (min - d) / 2;
        a.x -= nx * overlap; a.y -= ny * overlap; b.x += nx * overlap; b.y += ny * overlap;
        var rvn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rvn < 0) {
          var imp = -(1 + RESTITUTION) * rvn / 2;
          a.vx -= imp * nx; a.vy -= imp * ny; b.vx += imp * nx; b.vy += imp * ny;
          a.moving = Math.hypot(a.vx, a.vy) > 0.001;
          b.moving = Math.hypot(b.vx, b.vy) > 0.001;
          b.spin = a.spin * 0.4;
        }
      }
    }
    return stones.some(function (s) { return s.moving; });
  }

  function simulate(stones, sweepFn, maxT) {
    var dt = 1 / 240, t = 0;
    while (t < (maxT || 60)) { if (!step(stones, dt, sweepFn ? sweepFn(t) : 0)) break; t += dt; }
    return t;
  }

  // Score an end: only stones in house count; closest team scores one per stone
  // closer than opponent's best.
  function scoreEnd(stones) {
    var inHouse = stones.filter(function (s) {
      return !s.out && Math.hypot(s.x, s.y - SHEET.houseY) <= SHEET.houseR + SHEET.stoneR;
    }).map(function (s) { return { team: s.team, d: Math.hypot(s.x, s.y - SHEET.houseY) }; })
      .sort(function (a, b) { return a.d - b.d; });
    if (!inHouse.length) return { team: null, points: 0 };
    var winner = inHouse[0].team, pts = 0;
    for (var i = 0; i < inHouse.length; i++) {
      if (inHouse[i].team === winner) pts++; else break;
    }
    return { team: winner, points: pts };
  }

  var api = { SHEET: SHEET, makeStone: makeStone, launch: launch, step: step, simulate: simulate, scoreEnd: scoreEnd };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CurlingPhysics = api;
})(typeof window !== 'undefined' ? window : globalThis);
