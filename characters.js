// The font everything is made of, and a little WebGL.
const Characters = (() => {
"use strict";
// JetBrains Mono, only the 95 printable ASCII characters. Copyright 2020 The JetBrains Mono Project Authors
// (https://github.com/JetBrains/JetBrainsMono), SIL Open Font License 1.1: https://scripts.sil.org/OFL
const FONT = "data:font/woff;base64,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";
const COUNT = 95;
const ready = new FontFace("Characters", `url(${FONT})`).load().then(f => document.fonts.add(f));

const FULLSCREEN = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0, 1); }`;

function program(gl, vertex, fragment) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(p, s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  }
  gl.linkProgram(p);
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const name = gl.getActiveUniform(p, i).name.replace("[0]", "");
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

function texture(gl, w, h, internal, format, type, data, filter = gl.NEAREST) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  if (w) gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  else gl.texImage2D(gl.TEXTURE_2D, 0, internal, format, type, data);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  return t;
}

function target(gl, w, h, { depth = false, filter = gl.NEAREST } = {}) {
  const t = texture(gl, w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, filter), f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  let z = null;
  if (depth) {
    z = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, z);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z);
  }
  return { t, f, w, h, free() { gl.deleteFramebuffer(f); gl.deleteTexture(t); if (z) gl.deleteRenderbuffer(z); } };
}

function bind(gl, unit, t, where) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(where, unit); }

// Draws the characters at the sizes they will have on screen, one size under the other in the same sheet,
// and measures the shape of each one: how much ink falls in each of 2x4 areas.
function letters(gl, sizes) {
  const wide = COUNT * Math.max(...sizes.map(s => s[0])), high = sizes.reduce((a, s) => a + s[1], 0), ink = new Uint8Array(wide * high), rows = [], shapes = [];
  let top = 0;
  for (const [cw, ch] of sizes) {
    const sheet = document.createElement("canvas"); sheet.width = COUNT * cw; sheet.height = ch;
    const pen = sheet.getContext("2d", { willReadFrequently: true });
    pen.font = `${cw * 1.625}px Characters`; pen.fillStyle = "#fff";
    const m = pen.measureText("M"), base = (ch - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent;
    for (let g = 0; g < COUNT; g++) {
      pen.save(); pen.beginPath(); pen.rect(g * cw, 0, cw, ch); pen.clip();
      pen.fillText(String.fromCharCode(32 + g), g * cw + (cw - m.width) / 2, base); pen.restore();
    }
    const image = pen.getImageData(0, 0, sheet.width, ch).data;
    for (let y = 0; y < ch; y++) for (let x = 0; x < sheet.width; x++) ink[(top + y) * wide + x] = image[(y * sheet.width + x) * 4 + 3];
    const shape = Array.from({ length: COUNT }, (_, g) => Array.from({ length: 8 }, (_, k) => {
      let sum = 0;
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const dx = Math.abs(x + .5 - ((k & 1) + .5) * cw / 2) / (cw / 2), dy = Math.abs(y + .5 - ((k >> 1) + .5) * ch / 4) / (ch / 4);
        if (dx < 1 && dy < 1) sum += image[(y * sheet.width + g * cw + x) * 4 + 3] / 255 * (1 - dx) * (1 - dy);
      }
      return sum;
    }));
    const most = Math.max(...shape.flat()) * .82;
    for (const s of shape) for (let k = 0; k < 8; k++) s[k] = Math.min(1, s[k] / most);
    rows.push(cw, ch, top); shapes.push(shape); top += ch;
  }
  return { glyphs: texture(gl, wide, high, gl.R8, gl.RED, gl.UNSIGNED_BYTE, ink), rows, shapes };
}
// A row of texels per half of the shape, plus one free row for a value of each character.
function shapeTexture(gl, shape, extra = () => 0) {
  const data = new Float32Array(COUNT * 3 * 4);
  shape.forEach((s, g) => { s.forEach((v, k) => data[((k >> 2) * COUNT + g) * 4 + (k & 3)] = v); data[(2 * COUNT + g) * 4] = extra(g); });
  return texture(gl, COUNT, 3, gl.RGBA32F, gl.RGBA, gl.FLOAT, data);
}
return { COUNT, FULLSCREEN, ready, program, texture, target, bind, letters, shapeTexture };
})();
