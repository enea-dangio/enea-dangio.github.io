// What is behind the page: a field of small grey signs. It belongs to the page and scrolls with it, it lights up where the mouse goes,
// and now and then one of its signs turns into another. In the field there are also the knot, made of letters, that can be taken and
// moved, and the pictures: getting closer to a picture the signs become smaller and smaller, until they are as small as its characters.
(async () => {
"use strict";
const { COUNT, FULLSCREEN, ready, program, texture, target, bind, letters, shapeTexture } = Characters;
const canvas = document.querySelector(".backdrop"), home = document.querySelector(".knot"), root = document.documentElement;
const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
if (!gl) return; // the page stays black and readable

const RAMP = " .:=+*inoeEaAgD@";   // the knot, from dark to light: the denser ones are the letters of the name
const SIGNS = "{}()<>;=+-*/&|"; // the field
const FAR = 4.2, MAX_QUIET = 24, MAX_PICTURES = 6, SIDE = 640;
const BLOCK = 4, FINEST = 8;       // the page is divided in blocks of 4x4 signs: closer to a picture a block holds 5x5, 6x6, 7x7, then 8x8
const STEPS = [0, 34, 78, 132];       // how far from the picture, in pixels, each of those sizes begins
const LEVELS = 64, UPRIGHT = "|[]{}()Il1!ij/\\_`',\"T7LJ"; // in a flat area these would draw stripes
const codes = s => [...s].map(c => c.charCodeAt(0) - 32);

const SOLID = `#version 300 es
precision highp float;
layout(location = 0) in vec3 p; layout(location = 1) in vec3 n;
uniform mat3 turn; uniform vec3 shift; uniform vec4 place; out vec3 N, W;
void main() {
  W = shift + turn * p; N = turn * n;
  float z = ${FAR} - W.z;
  gl_Position = vec4(W.xy * place.zw * ${FAR} + place.xy * z, z * (z - ${FAR}) * .2, z);
}`;
const LIGHT = `#version 300 es
precision highp float;
in vec3 N, W; out vec4 color;
void main() {
  vec3 V = normalize(vec3(0, 0, ${FAR}) - W), n = normalize(N); if (dot(n, V) < 0.) n = -n;
  vec3 L = normalize(vec3(-2.5, 2.2, 3.1) - W);
  float key = max(dot(n, L), 0.), wrap = .5 + .5 * dot(n, L), sky = .5 + .5 * dot(n, normalize(vec3(-.5, .3, .4)));
  float rim = pow(1. - max(dot(n, V), 0.), 3.) * (.25 + .75 * sky), shine = pow(max(dot(n, normalize(L + V)), 0.), 26.);
  color = vec4(min(.05 + .66 * key + .13 * wrap * wrap + .07 * sky + .42 * shine + .26 * rim, 1.), 0, 0, 1);
}`;
// Where a point falls in a picture. --mirrored in the style sheet turns the picture around, never its letters.
const SPOT = `uniform highp sampler2DArray pictures; uniform vec4 place[${MAX_PICTURES}], part[${MAX_PICTURES}];
vec3 spot(vec2 px, int i) { vec2 q = (px - place[i].xy) / place[i].zw; return vec3(vec2(mix(q.x, 1. - q.x, part[i].z), q.y) * part[i].xy, i); }`;
const HASH = `float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`;
// The warmth left by the mouse: one pixel per sign, it fades by itself. When the canvas moves along the page it moves the other way.
const WARM = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D before; uniform vec2 cell; uniform vec4 stroke; uniform float fade, radius; uniform int jump; out vec4 result;
void main() {
  vec2 px = (floor(gl_FragCoord.xy) + .5) * cell, a = px - stroke.xy, d = stroke.zw - stroke.xy;
  float r = length(a - d * clamp(dot(a, d) / max(dot(d, d), 1e-3), 0., 1.)) / radius;
  ivec2 c = ivec2(gl_FragCoord.xy) + ivec2(0, jump); float old = c.y < 0 || c.y >= textureSize(before, 0).y ? 0. : texelFetch(before, c, 0).r;
  result = vec4(max(old * fade - .002, exp(-r * r * 2.2)), 0, 0, 1);
}`;
// One pixel per sign. On the knot the light chooses the letter, on its outline the shape does (alpha 1).
// Elsewhere, how much the knot darkens the field around it (green) and how much the mouse lights it (blue).
const CELLS = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D scene, shapes, warm; uniform vec2 grid, cell;
uniform float ramp[${RAMP.length}]; uniform vec4 quiet[${MAX_QUIET}]; uniform int quiets; out vec4 result;
float solid(vec2 c) { return texture(scene, vec2(c.x / grid.x, 1. - c.y / grid.y)).a; }
void main() {
  vec2 c = floor(gl_FragCoord.xy), m = c + .5; float a[8], full = 0., tone = 0.;
  for (int i = 0; i < 8; i++) {
    vec2 at = (c + vec2((float(i & 1) + .5) / 2., (float(i >> 1) + .5) / 4.)) / grid, s = texture(scene, vec2(at.x, 1. - at.y)).ra;
    a[i] = s.x; tone += s.x; full += s.y;
  }
  if (full < .25) {
    float free = 1., near = 0.; // behind the text the field stays as it is, but the mouse lights it less, so it can always be read
    for (int i = 0; i < quiets; i++) free = min(free, smoothstep(0., 40., length(max(max(quiet[i].xy - m * cell, m * cell - quiet[i].zw), 0.))));
    for (int i = 0; i < 8; i++) { float w = float(i) * .7854; vec2 d = vec2(cos(w), sin(w) * .55); near += solid(m + d * 1.8) * .7 + solid(m + d * 4.) * .5; }
    result = vec4(0, max(1. - near * .22, 0.), texelFetch(warm, ivec2(c), 0).r * mix(.3, 1., free), 0); return;
  }
  int glyph = 0;
  if (full > 7.2) glyph = int(ramp[int(clamp(tone / full * ${RAMP.length}., 0., ${RAMP.length - 1}.))] + .5);
  else {
    tone /= full; float best = 1e9, top = .35 + .65 * tone, k = top / max(tone, .05);
    vec4 up = min(vec4(a[0], a[1], a[2], a[3]) * k, top), down = min(vec4(a[4], a[5], a[6], a[7]) * k, top);
    for (int g = 1; g < ${COUNT}; g++) {
      vec4 x = up - texelFetch(shapes, ivec2(g, 0), 0), y = down - texelFetch(shapes, ivec2(g, 1), 0);
      float d = dot(x, x) + dot(y, y); if (d < best) { best = d; glyph = g; }
    }
  }
  result = vec4(float(glyph) / 255., 0, 0, 1);
}`;
// The characters of the pictures, one pixel each: on an edge the one with that shape, elsewhere any plain one of that density (red),
// which picture (green), whether it is lighter than the sign that would be there (blue), how much the place belongs to the picture (alpha).
const FINE = `#version 300 es
precision highp float; precision highp sampler2D; precision highp usampler2D;
uniform sampler2D shapes; uniform usampler2D similar; uniform vec2 cell, first; uniform int count; out vec4 result;
${SPOT}
${HASH}
void main() {
  vec2 c = floor(gl_FragCoord.xy), id = c + first; int i = -1; vec4 s; result = vec4(0);
  for (int k = 0; k < count; k++) {
    vec2 q = ((c + .5) * cell - place[k].xy) / place[k].zw; if (q != clamp(q, 0., 1.)) continue;
    s = textureLod(pictures, spot((c + .5) * cell, k), max(part[k].w - 1., 0.)); if (s.a > .02) i = k;
  }
  if (i < 0) return;
  float a[8], tone = 0., dense = 0., edge = 0.;
  for (int k = 0; k < 8; k++) {
    float t = textureLod(pictures, spot((c + vec2((float(k & 1) + .5) / 2., (float(k >> 1) + .5) / 4.)) * cell, i), max(part[i].w - 2.2, 0.)).r;
    tone += t / 8.; a[k] = min(1.15 * pow(t, .6), 1.); dense += a[k] / 8.;
  }
  for (int k = 0; k < 8; k++) edge += (a[k] - dense) * (a[k] - dense);
  edge = clamp((edge - .02) / .2, 0., 1.);
  int glyph = 0;
  if (edge < .35 && tone > .06) glyph = int(texelFetch(similar, ivec2(int(hash(id) * 8.), int(dense * ${LEVELS - 1}. + .5)), 0).r);
  else if (tone > .012) {
    float best = 1e9, chance = (.4 + 2.2 * max(dense - .6, 0.)) * dense * (1. - edge * .9);
    for (int g = 0; g < ${COUNT}; g++) {
      vec4 x = vec4(a[0], a[1], a[2], a[3]) - texelFetch(shapes, ivec2(g, 0), 0), y = vec4(a[4], a[5], a[6], a[7]) - texelFetch(shapes, ivec2(g, 1), 0);
      float d = dot(x, x) + dot(y, y) + texelFetch(shapes, ivec2(g, 2), 0).r * .4 * (1. - edge) + hash(id + float(g) * vec2(17., 59.)) * chance;
      if (d < best) { best = d; glyph = g; }
    }
  }
  float own = clamp(s.a, 0., 1.), light = .62 * pow(tone, .56) * smoothstep(0., .5, own);
  result = vec4(float(glyph) / 255., float(i + 1) / 255., light >= .2 * (1. - own) ? 1. : 0., own);
}`;
// The characters on screen. Those of a picture take, stroke by stroke, the grey it has in that very spot; after a click, its colour.
const DRAW = `#version 300 es
precision highp float; precision highp sampler2D; precision highp usampler2D;
uniform sampler2D cells, fine, glyphs; uniform usampler2D sizes; uniform highp sampler2DArray colours;
uniform vec2 size; uniform float height, dpr, time, first; uniform vec3 rows[${FINEST - BLOCK + 1}]; uniform float signs[${SIGNS.length}], soft[${MAX_PICTURES}], under[${MAX_PICTURES}]; uniform vec4 wave[${MAX_PICTURES}]; out vec4 color;
${SPOT}
${HASH}
float ink(int glyph, int n, vec2 t) { vec3 r = rows[n - ${BLOCK}]; return t.x >= r.x || t.y >= r.y ? 0. : texelFetch(glyphs, ivec2(float(glyph) * r.x + t.x, r.z + t.y), 0).r; }
void main() {
  vec2 p = vec2(floor(gl_FragCoord.x), height - 1. - floor(gl_FragCoord.y)), block = size * ${BLOCK}., b = floor(p / block), q = p - b * block;
  vec4 d = texelFetch(cells, ivec2(p / size), 0);
  if (d.a > .5) { color = vec4(vec3(ink(int(d.r * 255. + .5), ${BLOCK}, p - floor(p / size) * size) * .9), 1); return; }
  int n = int(texelFetch(sizes, ivec2(b.x, b.y + first), 0).r); float k = float(n);
  vec2 c = floor(q * k / block + 1e-3), t = q - ceil(c * block / k - 1e-3), id = vec2(b.x, b.y + first) * k + c + (k - ${BLOCK}.) * vec2(37., 71.);
  // every sign has its own time: after some minutes it fades, and comes back as another one
  float life = mix(240., 700., hash(id + 7.)), age = time / life + hash(id + 11.), turn = floor(age), s = (age - turn) * life;
  float level = (.2 * (.72 + .56 * hash(id + 31.)) * mix(.22, 1., smoothstep(0., 1.7, min(s, life - s))) + .34 * d.b) * d.g;
  float sign = ink(int(signs[int(hash(id + turn * vec2(3.7, 9.1)) * ${SIGNS.length}.)] + .5), n, t);
  vec4 f = n < ${FINEST} ? vec4(0) : texelFetch(fine, ivec2(b * k + c), 0); int i = int(f.g * 255. + .5) - 1;
  if (i < 0) { color = vec4(vec3(sign * level), 1); return; }
  vec3 at = spot((p + .5) / dpr, i); float mark = ink(int(f.r * 255. + .5), n, t), fade = smoothstep(0., .5, f.a);
  float light = pow(textureLod(pictures, at, max(part[i].w - 3.6 + soft[i], 0.)).r, .56);
  color = vec4(vec3(f.b > .5 ? pow(mark, 1.8) * (.62 * light * (1. + .45 * d.b) + .10 * d.b) * fade : sign * level * (1. - f.a)), 1);
  if (wave[i].z != 0.) { // the colour spreads from where the picture was clicked, or goes away from there
    float r = distance((p + .5) / dpr, wave[i].xy), m = smoothstep(wave[i].z - 60., wave[i].z, r); if (wave[i].w > 0.) m = 1. - m;
    color.rgb = mix(color.rgb, texture(colours, at).rgb * (under[i] + (1. - under[i]) * mark), m * fade);
  }
}`;

await ready;
const solid = program(gl, SOLID, LIGHT), heat = program(gl, FULLSCREEN, WARM), choose = program(gl, FULLSCREEN, CELLS), split = program(gl, FULLSCREEN, FINE), draw = program(gl, FULLSCREEN, DRAW);
const { points, normals, index, J } = Knot.shape(), motion = Knot.motion(J);
const mesh = gl.createVertexArray(), empty = gl.createVertexArray();
gl.bindVertexArray(mesh);
[points, normals].forEach((data, k) => {
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 0, 0);
});
gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);

// ---------- pictures ----------
const known = typeof Pictures === "undefined" ? {} : Pictures; // without its picture a box stays empty, but the rest is drawn
const boxes = [...document.querySelectorAll("[data-picture]")].filter(b => known[b.dataset.picture]).slice(0, MAX_PICTURES); // they say which picture and where
const kinds = boxes.map(b => known[b.dataset.picture]), waves = boxes.map(b => ({ on: b.getAttribute("aria-pressed") === "true", x: .5, y: .5, start: -1e9 }));
let album = null, colours = null, turned = [], spots = [];
const open = async src => { const image = new Image(); image.src = src; await image.decode(); return image; };
function stack(images) { // a pile of images in one texture
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 8, gl.RGBA8, SIDE, SIDE, images.length);
  images.forEach((image, i) => image && gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, image.naturalWidth, image.naturalHeight, 1, gl.RGBA, gl.UNSIGNED_BYTE, image));
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.CLAMP_TO_EDGE);
  return t;
}
if (boxes.length) Promise.all([Promise.all(kinds.map(k => open(k.src))), Promise.all(kinds.map(k => k.colour ? open(k.colour) : null))]).then(([greys, tints]) => {
  // where each picture is not empty, in fractions of its box: from there the size of the signs around it is decided
  spots = greys.map(image => {
    const small = document.createElement("canvas"), w = small.width = 32, h = small.height = Math.round(32 * image.naturalHeight / image.naturalWidth), pen = small.getContext("2d");
    pen.drawImage(image, 0, 0, w, h); const a = pen.getImageData(0, 0, w, h).data, list = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[(y * w + x) * 4 + 3] > 70) list.push([(x + .5) / w, (y + .5) / h]);
    return list;
  });
  album = stack(greys); colours = stack(tints); scale(); stale = true; wake();
});
function placed(u) { // tells a shader where the pictures are
  gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D_ARRAY, album); gl.uniform1i(u.pictures, 7);
  if (!boxes.length) return;
  const all = boxes.map(b => b.getBoundingClientRect()), y = down();
  gl.uniform4fv(u.place, all.flatMap(r => [r.left, r.top + y, r.width || 1, r.height || 1]));
  gl.uniform4fv(u.part, all.flatMap((r, i) => [kinds[i].w / SIDE, kinds[i].h / SIDE, turned[i], Math.log2(kinds[i].w / (r.width || 1) * Math.sqrt(grid.cw * grid.ch))]));
}
// How many signs each block of the page holds: more and more towards the pictures.
let sizes = null;
function scale() {
  const w = grid.cw * BLOCK, h = grid.ch * BLOCK, cols = Math.ceil(grid.w / w), rows = Math.ceil(document.body.offsetHeight / h) + 1, data = new Uint8Array(cols * rows).fill(BLOCK), far = STEPS[STEPS.length - 1] + 20;
  spots.forEach((list, i) => {
    const r = boxes[i].getBoundingClientRect(), left = r.left, top = r.top + scrollY, px = r.width / 64;
    const dots = list.map(([x, y]) => [left + (turned[i] ? 1 - x : x) * r.width, top + y * r.height]);
    for (let y = Math.max(0, Math.floor((top - far) / h)); y < Math.min(rows, (top + r.height + far) / h); y++) for (let x = Math.max(0, Math.floor((left - far) / w)); x < Math.min(cols, (left + r.width + far) / w); x++) {
      let near = 1e9;
      for (const [a, b] of dots) { const dx = Math.max(x * w - a, a - (x + 1) * w, 0), dy = Math.max(y * h - b, b - (y + 1) * h, 0), d = dx * dx + dy * dy; if (d < near) near = d; }
      const d = Math.sqrt(near) - px, more = STEPS.findIndex(s => d <= s); if (more >= 0) data[y * cols + x] = Math.max(data[y * cols + x], FINEST - more);
    }
  });
  if (sizes) gl.deleteTexture(sizes); sizes = texture(gl, cols, rows, gl.R8UI, gl.RED_INTEGER, gl.UNSIGNED_BYTE, data);
}

// ---------- sizes ----------
let sw = 0, sh, set, shapes, smallShapes, similar, grid, scene, cells, fine, warm, spare, top = 0, jump = 0; // top: where the canvas starts in the page
const down = () => scrollY - top; // from the window to the canvas
function measure() {
  const dpr = window.devicePixelRatio || 1, w = root.clientWidth, h = canvas.clientHeight || window.innerHeight;
  if (grid && grid.w === w && grid.h === h && grid.dpr === dpr) return;
  const size = Math.max(6, 2 * Math.round((w <= 760 ? 3 : 4) * dpr)); // even, because the pictures divide it in two
  if (size !== sw) {
    sw = size; sh = 2 * Math.round(sw * .9375); if (set) gl.deleteTexture(set.glyphs);
    set = letters(gl, Array.from({ length: FINEST - BLOCK + 1 }, (_, i) => [Math.floor(sw * BLOCK / (BLOCK + i)), Math.floor(sh * BLOCK / (BLOCK + i))])); shapes = shapeTexture(gl, set.shapes[0]);
    const small = set.shapes[FINEST - BLOCK], upright = g => UPRIGHT.includes(String.fromCharCode(32 + g)) ? 1 : 0, table = new Uint8Array(LEVELS * 8), density = small.map(s => s.reduce((a, b) => a + b) / 8);
    for (let l = 0; l < LEVELS; l++) { // for every density, the eight plain characters closest to it
      const off = g => Math.abs(density[g] - l / (LEVELS - 1)) + .5 * upright(g);
      table.set([...density.keys()].slice(1).sort((a, b) => off(a) - off(b)).slice(0, 8), l * 8);
    }
    smallShapes = shapeTexture(gl, small, upright); similar = texture(gl, 8, LEVELS, gl.R8UI, gl.RED_INTEGER, gl.UNSIGNED_BYTE, table);
  }
  turned = boxes.map(b => +getComputedStyle(b).getPropertyValue("--mirrored") || 0);
  const cols = Math.max(1, Math.ceil(w * dpr / sw)), rows = Math.max(1, Math.ceil(h * dpr / sh));
  canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
  for (const t of [scene, cells, fine, warm, spare]) t?.free();
  scene = target(gl, cols * 4, rows * 8, { depth: true, filter: gl.LINEAR });
  cells = target(gl, cols, rows); fine = target(gl, cols * 2, rows * 2); warm = target(gl, cols, rows); spare = target(gl, cols, rows);
  for (const t of [warm, spare]) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
  grid = { cols, rows, w, h, dpr, cw: sw / dpr, ch: sh / dpr, W: cols * sw / dpr, H: rows * sh / dpr }; top = -1; follow();
}
// The canvas is a little taller than the window and scrolls with the page. Only when the window gets close to its end
// it moves on, by whole blocks, and draws that part of the page: what was already in sight stays where it was.
function follow() {
  const h = grid.ch * BLOCK, spare = (grid.h - innerHeight) / 2, y = down();
  if (top >= 0 && y > spare * .4 && y + innerHeight < grid.h - spare * .4) return;
  const next = Math.max(0, Math.round((scrollY - spare) / h) * h); if (next === top) return;
  jump += top < 0 ? 0 : Math.round((next - top) / grid.ch); top = next; canvas.style.transform = `translateY(${top}px)`; stale = true;
}
// Where the knot lives: the empty .knot box of the page says it. The whole knot fits in it, whichever way it is turned.
function nest() {
  const r = home.getBoundingClientRect(), reach = Knot.REACH / Math.sqrt(1 - (Knot.REACH / FAR) ** 2);
  return { x: r.left + r.width / 2, y: r.top + down() + r.height / 2, one: Math.min(r.width, r.height) / 2 / reach * .98, seen: r.bottom > 0 && r.top < innerHeight };
}

// ---------- mouse and finger ----------
const mouse = { x: -1e4, y: -1e4, fromX: null, fromY: null, moved: -1e4 };
function pick(x, y, tolerance) { // the point of the surface under the mouse, the closest to the eye
  const n = nest(); let best = null, front = -9;
  for (let i = 0; i < points.length; i += 6) {
    const p = [points[i], points[i + 1], points[i + 2]], w = motion.place(p); if (w[2] <= front) continue;
    const k = FAR * n.one / (FAR - w[2]); if (Math.hypot(n.x + w[0] * k - x, n.y - w[1] * k - y - down()) < tolerance) { best = p; front = w[2]; }
  }
  return best;
}
let waiting = null; // on a touch screen, a point that will be held only if the finger goes sideways: up and down, the page scrolls
function hold(point, target, id) {
  waiting = null; root.classList.add("holding"); try { target.setPointerCapture(id); } catch {}
  motion.hold(point, z => { const n = nest(), k = (FAR - z) / (FAR * n.one); return [(mouse.x - n.x) * k, (n.y - mouse.y - down()) * k]; });
}
function release() { waiting = null; if (motion.held) { motion.release(); root.classList.remove("holding"); } wake(); }
const busy = e => e.target.closest?.("a, button, .intro, main");
addEventListener("pointermove", e => {
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.moved = performance.now(); mouse.fromX ??= mouse.x; mouse.fromY ??= mouse.y + down() + top;
  if (waiting) hold(waiting, e.target, e.pointerId);
  if (!motion.held && e.pointerType === "mouse") root.classList.toggle("over-knot", !busy(e) && !!pick(mouse.x, mouse.y, 12));
  wake();
}, { passive: true });
addEventListener("pointerdown", e => {
  if (e.button !== 0 || busy(e)) return;
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.moved = performance.now();
  const point = pick(mouse.x, mouse.y, e.pointerType === "mouse" ? 12 : 22); if (!point) return;
  if (e.pointerType === "mouse") { e.preventDefault(); hold(point, e.target, e.pointerId); } else waiting = point;
  wake();
});
for (const kind of ["pointerup", "pointercancel"]) addEventListener(kind, e => {
  if (e.pointerType !== "mouse") mouse.fromX = mouse.fromY = null;
  release();
});
addEventListener("blur", release);
document.addEventListener("pointerleave", () => { mouse.fromX = mouse.fromY = null; mouse.x = mouse.y = -1e4; });

// A click gives a picture its colours, another one takes them away. The page says which pictures already have them (aria-pressed).
const SPREAD = 900;
boxes.forEach((b, i) => kinds[i].colour && b.addEventListener("click", e => {
  const v = waves[i], now = performance.now(), r = b.getBoundingClientRect(), keys = e.detail === 0; if (now - v.start < SPREAD) return;
  v.on = !v.on; v.x = keys ? .5 : (e.clientX - r.left) / r.width; v.y = keys ? .5 : (e.clientY - r.top) / r.height; v.start = still.matches ? -1e9 : now;
  b.setAttribute("aria-pressed", v.on); stale = true; wake();
}));

// ---------- drawing ----------
function paint(passed, now) {
  const n = nest(), y = down(), rects = [...document.querySelectorAll("[data-quiet]")].map(e => e.getBoundingClientRect()).filter(r => r.bottom + y > -50 && r.top + y < grid.h + 50).slice(0, MAX_QUIET);
  gl.bindFramebuffer(gl.FRAMEBUFFER, scene.f); gl.viewport(0, 0, scene.w, scene.h); gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  if (n.seen || !motion.settled) {
    gl.useProgram(solid.p); gl.uniformMatrix3fv(solid.u.turn, false, motion.matrix()); gl.uniform3fv(solid.u.shift, motion.centre);
    gl.uniform4f(solid.u.place, n.x / grid.W * 2 - 1, 1 - n.y / grid.H * 2, 2 * n.one / grid.W, 2 * n.one / grid.H);
    gl.bindVertexArray(mesh); gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_INT, 0);
  }
  gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(empty);

  const inside = mouse.fromX !== null, my = mouse.y + scrollY; // the trail of the mouse is kept in the page: scrolling leaves one too
  gl.bindFramebuffer(gl.FRAMEBUFFER, spare.f); gl.viewport(0, 0, spare.w, spare.h); gl.useProgram(heat.p);
  bind(gl, 0, warm.t, heat.u.before); gl.uniform2f(heat.u.cell, grid.cw, grid.ch); gl.uniform1i(heat.u.jump, jump); jump = 0;
  if (inside) gl.uniform4f(heat.u.stroke, mouse.fromX, mouse.fromY - top, mouse.x, my - top); else gl.uniform4f(heat.u.stroke, -1e4, -1e4, -1e4, -1e4);
  gl.uniform1f(heat.u.fade, Math.exp(-passed / .55)); gl.uniform1f(heat.u.radius, grid.w <= 760 ? 90 : 150);
  gl.drawArrays(gl.TRIANGLES, 0, 3); [warm, spare] = [spare, warm];
  if (inside) { mouse.fromX = mouse.x; mouse.fromY = my; }

  gl.bindFramebuffer(gl.FRAMEBUFFER, cells.f); gl.viewport(0, 0, cells.w, cells.h); gl.useProgram(choose.p);
  bind(gl, 0, scene.t, choose.u.scene); bind(gl, 1, shapes, choose.u.shapes); bind(gl, 2, warm.t, choose.u.warm);
  gl.uniform2f(choose.u.grid, grid.cols, grid.rows); gl.uniform2f(choose.u.cell, grid.cw, grid.ch); gl.uniform1fv(choose.u.ramp, codes(RAMP));
  gl.uniform1i(choose.u.quiets, rects.length); if (rects.length) gl.uniform4fv(choose.u.quiet, rects.flatMap(r => [r.left, r.top + y, r.right, r.bottom + y]));
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  const first = Math.round(top / grid.ch); // the row of signs of the page the canvas starts from
  if (stale) { // the characters of the pictures stay the same until the canvas moves
    gl.bindFramebuffer(gl.FRAMEBUFFER, fine.f); gl.viewport(0, 0, fine.w, fine.h); gl.useProgram(split.p); placed(split.u);
    bind(gl, 0, smallShapes, split.u.shapes); bind(gl, 1, similar, split.u.similar);
    gl.uniform1i(split.u.count, album ? boxes.length : 0); gl.uniform2f(split.u.first, 0, first * 2); gl.uniform2f(split.u.cell, grid.cw / 2, grid.ch / 2); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(draw.p); placed(draw.u);
  bind(gl, 0, cells.t, draw.u.cells); bind(gl, 1, set.glyphs, draw.u.glyphs); bind(gl, 2, fine.t, draw.u.fine); bind(gl, 3, sizes, draw.u.sizes);
  gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D_ARRAY, colours); gl.uniform1i(draw.u.colours, 6);
  gl.uniform1fv(draw.u.signs, codes(SIGNS)); gl.uniform3fv(draw.u.rows, set.rows); gl.uniform1f(draw.u.time, clock); gl.uniform1f(draw.u.first, first / BLOCK); gl.uniform1f(draw.u.dpr, grid.dpr);
  if (boxes.length) {
    gl.uniform1fv(draw.u.soft, kinds.map(k => k.soft || 0)); gl.uniform1fv(draw.u.under, kinds.map(k => k.under || .40)); // under: how much colour there is between the characters
    gl.uniform4fv(draw.u.wave, waves.flatMap((v, i) => {
      const t = Math.min((now - v.start) / SPREAD, 1); if (!v.on && t >= 1) return [0, 0, 0, 0];
      const r = boxes[i].getBoundingClientRect(); return [r.left + v.x * r.width, r.top + y + v.y * r.height, (1 - (1 - t) ** 2) * (Math.hypot(r.width, r.height) + 60) + .01, v.on ? 1 : -1];
    }));
  }
  gl.uniform2f(draw.u.size, sw, sh); gl.uniform1f(draw.u.height, canvas.height); gl.drawArrays(gl.TRIANGLES, 0, 3);
}

// Fast while someone touches it, 30 frames a second when the knot moves alone, 13 when only some signs are changing.
// With reduced motion the signs stay as they are, and when nothing moves nothing is drawn.
const STEP = 1 / 240, still = matchMedia("(prefers-reduced-motion: reduce)");
let running = false, last = 0, passed = 0, owed = 0, clock = 0;
let stale = true; // something changed place: draw again, without touching the time of the knot
for (let i = 0; i < 6 / STEP; i++) motion.step(STEP); // start from a pose where the knot is clear
function frame(now) {
  if (document.hidden) { running = false; return; }
  follow(); passed += Math.max(0, Math.min((now - last) / 1000, .1)); last = now;
  const moving = motion.held || !motion.settled || (nest().seen && !still.matches), touched = now - mouse.moved, colouring = waves.some(v => now - v.start < SPREAD + 50);
  if (stale || passed > (motion.held || touched < 700 || colouring || motion.speed > 2 ? 1 / 70 : moving || touched < 3500 ? 1 / 32 : 1 / 13)) {
    if (!still.matches) clock += passed;
    if (moving) for (owed += passed; owed >= STEP; owed -= STEP) motion.step(STEP, !still.matches);
    paint(passed, now); passed = 0; stale = false;
    if (!moving && !colouring && still.matches && touched > 3500) { running = false; return; }
  }
  requestAnimationFrame(frame);
}
function wake() { if (!running && !document.hidden) { running = true; last = performance.now(); passed = owed = 0; requestAnimationFrame(frame); } }
measure(); scale(); // at once: in a tab opened in the background the first frame comes before the first resize notice
new ResizeObserver(() => { measure(); scale(); stale = true; wake(); }).observe(document.body);
new ResizeObserver(() => { measure(); scale(); stale = true; wake(); }).observe(canvas);
addEventListener("scroll", () => { wake(); }, { passive: true });

document.addEventListener("visibilitychange", wake); still.addEventListener("change", () => { stale = true; wake(); });
})();
