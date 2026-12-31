import * as THREE from 'three';

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const damp = (a: number, b: number, l: number, dt: number) => lerp(a, b, 1 - Math.exp(-l * dt));
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Расстояние со знаком до ближайшей оси дороги. */
export const toAxis = (v: number, pitch: number) => v - Math.round(v / pitch) * pitch;

/** Бесшовный шум: R и G — облачный, B — мелкий, A — белый. */
export function noiseTexture(size = 256) {
  const r = rng(77);
  const layer = (cells: number) => {
    const g = Array.from({ length: cells * cells }, () => r());
    return (x: number, y: number) => {
      const fx = (x / size) * cells, fy = (y / size) * cells;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const s = (t: number) => t * t * (3 - 2 * t);
      const tx = s(fx - x0), ty = s(fy - y0);
      const at = (i: number, j: number) => g[((j + cells) % cells) * cells + ((i + cells) % cells)];
      return lerp(lerp(at(x0, y0), at(x0 + 1, y0), tx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), tx), ty);
    };
  };
  const fbm = (base: number) => {
    const ls = [layer(base), layer(base * 2), layer(base * 4), layer(base * 8)];
    return (x: number, y: number) => ls.reduce((s, l, i) => s + l(x, y) * 0.5 ** (i + 1), 0) / 0.9375;
  };
  const a = fbm(4), b = fbm(5), c = layer(64);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      data[i] = a(x, y) * 255;
      data[i + 1] = b(x, y) * 255;
      data[i + 2] = c(x, y) * 255;
      data[i + 3] = r() * 255;
    }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })!] as const;
}
export function canvasTexture(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error('could not load image ' + src));
    i.src = src;
  });

/** Вырезает персонажа с ровного серого фона: заливка от краёв картинки. */
export function cutout(img: HTMLImageElement) {
  const w = img.width, h = img.height;
  const [c, g] = canvas(w, h);
  g.drawImage(img, 0, 0);
  const id = g.getImageData(0, 0, w, h);
  const d = id.data;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const isBg = (p: number) => {
    const r = d[p * 4], gr = d[p * 4 + 1], b = d[p * 4 + 2];
    const mx = Math.max(r, gr, b), mn = Math.min(r, gr, b);
    return mx - mn < 16 && mx > 66;
  };
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = y * w + x;
    if (seen[p] || !isBg(p)) return;
    seen[p] = 1;
    stack.push(p);
  };
  for (let i = 0; i < w; i++) push(i, 0), push(i, h - 1);
  for (let i = 0; i < h; i++) push(0, i), push(w - 1, i);
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w, y = (p / w) | 0;
    push(x + 1, y), push(x - 1, y), push(x, y + 1), push(x, y - 1);
  }
  for (let p = 0; p < w * h; p++) {
    if (seen[p]) d[p * 4 + 3] = 0;
    else {
      const x = p % w;
      const n = (x > 0 ? seen[p - 1] : 0) + (x < w - 1 ? seen[p + 1] : 0) + (seen[p - w] || 0) + (seen[p + w] || 0);
      if (n) d[p * 4 + 3] = 255 - n * 70;
    }
  }
  g.putImageData(id, 0, 0);
  return c;
}
