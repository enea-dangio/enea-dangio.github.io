// The knot: its shape and the way it moves. Only maths here, nothing is drawn.
// It turns as a real solid with no gravity, around its middle axis. That axis is unstable, so now and then
// it turns over by itself. It can be held by one point: the hand pulls that point, and the rest follows.
const Knot = (() => {
"use strict";
const REACH = 1.40;                 // distance of the farthest point from the centre
const SPEED = .65;                  // normal rotation, in radians per second
const MASS = 1.5, GRIP = 2400, FIRM = 64; // how heavy it is, and how firmly the hand holds it

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], times = (a, k) => a.map(x => x * k);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], size = a => Math.hypot(...a);
const unit = a => times(a, 1 / (size(a) || 1));

// ---------- shape: a tube around a trefoil, a little longer than it is wide ----------
function tube(around, along, radius) {
  const curve = t => [1.22 * (Math.sin(t) + 2 * Math.sin(2 * t)), .94 * (Math.cos(t) - 2 * Math.cos(2 * t)), -1.05 * Math.sin(3 * t)];
  const p = [], n = [], index = [], h = 1e-3;
  for (let j = 0; j <= along; j++) {
    const t = j / along * 2 * Math.PI, c = curve(t), a = curve(t + h), b = curve(t - h), d = unit(add(a, b, -1));
    const k = add(add(a, b), c, -2), u = unit(add(k, d, -dot(k, d))), v = cross(d, u);
    for (let i = 0; i <= around; i++) {
      const w = i / around * 2 * Math.PI, out = add(times(u, Math.cos(w)), v, Math.sin(w));
      p.push(add(c, out, radius)); n.push(out);
      if (i < around && j < along) { const q = j * (around + 1) + i, r = q + around + 1; index.push(q, r, q + 1, q + 1, r, r + 1); }
    }
  }
  return { p, n, index };
}
// Centre, principal axes and moments of inertia, measured on the surface.
function balance({ p, n, index }) {
  let area = 0, centre = [0, 0, 0];
  const parts = [];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [p[index[t]], p[index[t + 1]], p[index[t + 2]]], w = size(cross(add(b, a, -1), add(c, a, -1))) / 2;
    const g = times(add(add(a, b), c), 1 / 3);
    parts.push([w, g]); area += w; centre = add(centre, g, w);
  }
  centre = times(centre, 1 / area);
  const I = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], E = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (const [w, g] of parts) {
    const r = add(g, centre, -1), rr = dot(r, r);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) I[i][j] += w / area * ((i === j ? rr : 0) - r[i] * r[j]);
  }
  for (let sweep = 0; sweep < 40; sweep++) for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) { // Jacobi
    if (Math.abs(I[a][b]) < 1e-12) continue;
    const h = .5 * Math.atan2(2 * I[a][b], I[b][b] - I[a][a]), c = Math.cos(h), s = Math.sin(h);
    for (const M of [I, E]) for (let k = 0; k < 3; k++) { const x = M[k][a], y = M[k][b]; M[k][a] = c * x - s * y; M[k][b] = s * x + c * y; }
    for (let k = 0; k < 3; k++) { const x = I[a][k], y = I[b][k]; I[a][k] = c * x - s * y; I[b][k] = s * x + c * y; }
  }
  const order = [0, 1, 2].sort((a, b) => I[a][a] - I[b][b]), axes = order.map(o => [E[0][o], E[1][o], E[2][o]]);
  if (dot(cross(axes[0], axes[1]), axes[2]) < 0) axes[2] = times(axes[2], -1);
  const scale = REACH / Math.max(...p.map(q => size(add(q, centre, -1))));
  return {
    points: new Float32Array(p.flatMap(q => axes.map(a => dot(add(q, centre, -1), a) * scale))),
    normals: new Float32Array(n.flatMap(q => axes.map(a => dot(q, a)))),
    index: new Uint32Array(index), J: order.map(o => I[o][o] * scale * scale * MASS),
  };
}

// ---------- motion ----------
function motion(J) {
  let q = [.2, .1, .1, .97], L = [0, 0, 0];        // orientation, angular momentum
  let centre = [0, 0, 0], drift = [0, 0, 0];       // distance from its place, and its velocity
  let held = null, calm = 1, time = 0;             // calm: 0 just released, 1 back to normal
  const turn = (v, s = 1) => { const a = [q[0] * s, q[1] * s, q[2] * s], t = times(cross(a, v), 2); return add(add(v, t, q[3]), cross(a, t)); };
  const spin = () => { const l = turn(L, -1); return l.map((x, i) => x / J[i]); }; // angular velocity, seen from the knot
  const steady = J[1] * SPEED;

  q = times(q, 1 / Math.hypot(...q)); L = turn([.03 * J[0] * SPEED, steady, .05 * J[2] * SPEED]);
  const upright = unit(L);

  // Without this, after being moved it could go on spinning around a stable axis, always the same.
  // A small extra rotation brings it back, little by little, to where it turns over by itself.
  function guide(w, h) {
    const l = unit(turn(L, -1)), speed = size(w); if (speed < 1e-6) return [0, 0, 0];
    const now = (l[0] ** 2 / J[0] + l[1] ** 2 / J[1] + l[2] ** 2 / J[2]) * J[1];
    const wanted = 1 + .10 * Math.sin(time * .31 + 1.3 * Math.sin(time * .105)); // never quite the same
    const slope = add(w, l, -dot(w, l)), d = times(slope, -Math.max(-.5, Math.min(.5, (now - wanted) * 2.2)) * calm / speed);
    return cross(d, l);
  }
  function recover(h, alive) {
    calm = Math.min(1, calm + h / 11);
    const l = size(L);
    if (!alive) L = times(L, 1 - 6 * h);
    else if (l > steady) L = times(L, 1 - (1 - steady / l) * h / 2.8);                     // too fast: it slows down
    else L = add(L, l > 1e-4 ? unit(L) : upright, (steady - l) * .9 * calm * calm * h); // still: it starts again, very slowly
    const s = size(L); if (alive && s > 1e-5) L = times(unit(add(times(L, 1 / s), upright, .30 * calm * h)), s);
    drift = add(add(drift, centre, -1.5 * h), drift, -2.4 * h);                       // and it goes back to its place
  }
  function pull(h) {
    const r = turn(held.point), w = turn(spin()), at = add(centre, r), v = add(drift, cross(w, r)), to = held.where(at[2]);
    const F = [(to[0] - at[0]) * GRIP - v[0] * FIRM, (to[1] - at[1]) * GRIP - v[1] * FIRM, 0];
    drift = times(add(drift, F, h / MASS), 1 - 2 * h); L = times(add(L, cross(r, F), h), 1 - 2.6 * h);
    calm = 0;
  }
  return {
    // alive: false for who asked for less motion, then it only goes back to its place and stops
    step(h, alive = true) {
      if (held) pull(h); else recover(h, alive);
      const fastest = 13 * J[1], l = size(L); if (l > fastest) L = times(L, fastest / l);
      const move = w => { const [x, y, z, s] = q; return [s * w[0] + y * w[2] - z * w[1], s * w[1] + z * w[0] - x * w[2], s * w[2] + x * w[1] - y * w[0], -x * w[0] - y * w[1] - z * w[2]].map(k => k / 2); };
      let w = spin(); if (!held) w = add(w, guide(w, h));
      const start = q, half = move(w); q = q.map((x, i) => x + half[i] * h / 2);
      let m = spin(); if (!held) m = add(m, guide(m, h));
      const full = move(m); q = start.map((x, i) => x + full[i] * h); q = times(q, 1 / Math.hypot(...q));
      centre = add(centre, [drift[0], drift[1], 0], h); time += h;
    },
    hold(point, where) { held = { point, where }; },
    release() { held = null; },
    stop() { L = [0, 0, 0]; },
    place: p => add(centre, turn(p)),
    matrix: () => [turn([1, 0, 0]), turn([0, 1, 0]), turn([0, 0, 1])].flat(),
    get held() { return !!held; }, get centre() { return centre; }, get speed() { return size(spin()); }, get spin() { return spin(); },
    get settled() { return !held && size(centre) + size(drift) < .004; },
  };
}
return { REACH, SPEED, shape: () => balance(tube(22, 300, .5)), motion };
})();
