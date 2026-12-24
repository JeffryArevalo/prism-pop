// Renders GLSL scenes to images with the computer's graphics card, through Chrome.
//   import { rig } from './rig.mjs'; const r = await rig(); await r.render({...}); await r.close();
import fs from 'fs'; import os from 'os';
import { createRequire } from 'module';
const PW = process.env.PW_DIR || os.tmpdir() + '/claude/pp/';          // folder with node_modules/playwright-core
const { chromium } = createRequire(PW)('playwright-core');

const PAGE = `<!doctype html><body style="margin:0;background:#222"><script>
const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { antialias:false, preserveDrawingBuffer:true });
gl.getExtension('EXT_color_buffer_float');
const progs = {};
function prog(src) {
  if (progs[src]) return progs[src];
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\\nvoid main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0,1); }'));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, src)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return progs[src] = p;
}
const fields = {};
function edt(f, w, h) {                    // exact distance transform (Felzenszwalb)
  const d = new Float64Array(Math.max(w, h)), v = new Int32Array(d.length), z = new Float64Array(d.length + 1);
  const one = (off, st, n) => { let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20; const g = i => f[off + i * st];
    for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = (g(q) + q * q - g(r) - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; }
    for (let q = 0, j = 0; q < n; q++) { while (z[j + 1] < q) j++; const r = v[j]; d[q] = g(r) + (q - r) * (q - r); } for (let q = 0; q < n; q++) f[off + q * st] = d[q]; };
  for (let x = 0; x < w; x++) one(x, w, h); for (let y = 0; y < h; y++) one(y * w, 1, w); return f;
}
function iron(a, w, h, r = 3) {             // three box blurs smooth away the pixel steps of the letters; straight slopes stay as they are
  const line = new Float32Array(Math.max(w, h)), one = (off, st, n) => { for (let i = 0; i < n; i++) line[i] = a[off + i * st]; let s = 0; for (let i = -r; i <= r; i++) s += line[Math.max(0, i)];
    for (let i = 0; i < n; i++) { a[off + i * st] = s / (2 * r + 1); s += line[Math.min(n - 1, i + r + 1)] - line[Math.max(0, i - r)]; } };
  for (let k = 0; k < 3; k++) { for (let y = 0; y < h; y++) one(y * w, 1, w); for (let x = 0; x < w; x++) one(x, w, h); }
}
// letters: [{ ch, x, y, size, rot, id }] in picture units (height = 2); the field stores distance and letter number
async function makeField(name, { font, letters, w, h, px = h / 2 }) {
  if (!window.logoFont) { window.logoFont = 1; const ff = new FontFace('Logo', 'url(data:font/ttf;base64,' + font + ')'); await ff.load(); document.fonts.add(ff); }
  const dist = new Float32Array(w * h).fill(1e3), id = new Float32Array(w * h), c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  for (const L of letters) {
    if (L.circle) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.hypot((x - w / 2) / px - L.x, (h / 2 - y) / px - L.y) - L.circle, k = y * w + x; if (d < dist[k]) { dist[k] = d; id[k] = L.id; } } continue; }
    c.clearRect(0, 0, w, h); c.save(); c.translate(w / 2 + L.x * px, h / 2 - L.y * px); c.rotate(-L.rot || 0); c.font = (L.size * px) + 'px Logo'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#fff';
    const m = c.measureText(L.ch); c.fillText(L.ch, 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); c.restore();
    const a = c.getImageData(0, 0, w, h).data, o = new Float64Array(w * h), i = new Float64Array(w * h);
    for (let k = 0; k < w * h; k++) { const v = a[k * 4 + 3] / 255; o[k] = v >= 1 ? 0 : v <= 0 ? 1e12 : Math.max(0, .5 - v) ** 2; i[k] = v <= 0 ? 0 : v >= 1 ? 1e12 : Math.max(0, v - .5) ** 2; }
    edt(o, w, h); edt(i, w, h);
    const f = new Float32Array(w * h); for (let k = 0; k < w * h; k++) f[k] = (Math.sqrt(o[k]) - Math.sqrt(i[k])) / px; iron(f, w, h);
    for (let k = 0; k < w * h; k++) if (f[k] < dist[k]) { dist[k] = f[k]; id[k] = L.id; }
  }
  const data = new Float32Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = (h - 1 - y) * w + x, t = (y * w + x) * 4; data[t] = dist[s]; data[t + 1] = id[s]; }
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, data);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  fields[name] = tex;
}
// Renders tile by tile and sample by sample, so no single draw call hogs the graphics card.
async function render({ src, w, h, spp = 16, tile = 128, uniforms = {}, type = 'image/png', quality = .9, alpha = true, field }) {
  const p = prog(src); gl.useProgram(p);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, tile, tile);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const U = n => gl.getUniformLocation(p, n), acc = new Float32Array(w * h * 4), buf = new Float32Array(tile * tile * 4);
  for (const k in uniforms) { const v = uniforms[k]; if (Array.isArray(v)) gl['uniform' + v.length + 'f'](U(k), ...v); else gl.uniform1f(U(k), v); }
  if (field) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fields[field]); gl.uniform1i(U('uTex'), 1); gl.activeTexture(gl.TEXTURE0); }
  gl.uniform2f(U('uRes'), w, h); gl.viewport(0, 0, tile, tile);
  const n = Math.round(Math.sqrt(spp));
  for (let ty = 0; ty < h; ty += tile) for (let tx = 0; tx < w; tx += tile) {
    gl.uniform2f(U('uOff'), tx, ty);
    for (let s = 0; s < n * n; s++) {
      gl.uniform2f(U('uJit'), ((s % n) + .5) / n - .5, ((s / n | 0) + .5) / n - .5); gl.uniform1f(U('uSeed'), s);
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, tile, tile, gl.RGBA, gl.FLOAT, buf);
      for (let y = 0; y < tile && ty + y < h; y++) for (let x = 0; x < tile && tx + x < w; x++) {
        const a = ((h - 1 - ty - y) * w + tx + x) * 4, b = (y * tile + x) * 4;
        acc[a] += buf[b]; acc[a+1] += buf[b+1]; acc[a+2] += buf[b+2]; acc[a+3] += buf[b+3];
      }
    }
    await new Promise(r => setTimeout(r));
  }
  gl.deleteFramebuffer(fb); gl.deleteTexture(tex);
  const out = new OffscreenCanvas(w, h), c = out.getContext('2d'), im = c.createImageData(w, h), N = n * n;
  for (let i = 0; i < w * h * 4; i += 4) {
    const a = alpha ? Math.min(1, acc[i+3] / N) : 1, d = alpha ? Math.max(1e-4, acc[i+3]) : N;
    // colours arrive linear and premultiplied; store as sRGB with a whisper of dither
    for (let k = 0; k < 3; k++) { let v = Math.max(0, acc[i+k] / d); v = v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1/2.4) - .055; im.data[i+k] = Math.min(255, v * 255 + Math.random() * .99); }
    im.data[i+3] = Math.round(a * 255);
  }
  c.putImageData(im, 0, 0);
  const b = await out.convertToBlob({ type, quality }), r = new FileReader();
  return new Promise(res => { r.onload = () => res(r.result.split(',')[1]); r.readAsDataURL(b); });
}
</script>`;

export async function rig() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=' + (process.env.ANGLE || 'd3d11'), '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  page.on('pageerror', e => console.error('PAGE', e.message));
  await page.setContent(PAGE);
  return {
    page,
    async render(o, file) {
      const b64 = await page.evaluate(o => render(o), o), buf = Buffer.from(b64, 'base64');
      if (file) fs.writeFileSync(file, buf);
      return buf;
    },
    // lays finished images out on a page and takes a picture, to judge them together
    async sheet(html, file, width = 1200, height = 900, dpr = 1) {
      const c = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr }), p = await c.newPage();
      await p.setContent(html); await p.waitForTimeout(250); await p.screenshot({ path: file }); await c.close();
    },
    close: () => browser.close(),
  };
}
export const uri = (buf, type = 'image/png') => `data:${type};base64,${buf.toString('base64')}`;
