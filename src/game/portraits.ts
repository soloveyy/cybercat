export type Who = 'halina' | 'hacker' | 'smok' | 'boris' | 'nowak' | 'zofia';
type G = CanvasRenderingContext2D;

const poly = (g: G, pts: number[][]) => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
};
const disc = (g: G, x: number, y: number, rx: number, ry = rx, rot = 0) => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
};
/** Заливка с неоновым контровым светом: розовый слева, голубой справа. */
function lit(g: G, base: string, k = 0.55) {
  g.fillStyle = base;
  g.fill();
  g.save();
  g.clip();
  const l = g.createLinearGradient(0, 0, 320, 0);
  l.addColorStop(0, `rgba(255,40,200,${k})`);
  l.addColorStop(0.3, 'rgba(255,40,200,0)');
  l.addColorStop(0.7, 'rgba(0,220,255,0)');
  l.addColorStop(1, `rgba(0,220,255,${k})`);
  g.fillStyle = l;
  g.fillRect(0, 0, 320, 320);
  g.restore();
}
const shoulders = (g: G, c: string, w = 130, top = 240) => {
  g.beginPath();
  g.moveTo(160 - w, 330);
  g.bezierCurveTo(160 - w, top + 14, 160 - w * 0.55, top, 160 - 34, top - 12);
  g.lineTo(160 + 34, top - 12);
  g.bezierCurveTo(160 + w * 0.55, top, 160 + w, top + 14, 160 + w, 330);
  lit(g, c);
};
const glow = (g: G, c: string, b: number, f: () => void) => {
  g.save();
  g.shadowColor = c;
  g.shadowBlur = b;
  f();
  g.restore();
};

const DRAW: Record<Who, (g: G, t: number, talk: number) => void> = {
  halina(g, t, talk) {
    shoulders(g, '#5b2f52');
    for (let k = 0; k < 7; k++) disc(g, 70 + k * 30, 262 + Math.abs(k - 3) * 9, 17), lit(g, k % 2 ? '#c2477e' : '#7d3a86');
    disc(g, 160, 62, 38, 32), lit(g, '#cfc7d8');
    disc(g, 160, 138, 78, 82), lit(g, '#cfc7d8');
    disc(g, 160, 154, 60, 70), lit(g, '#d9a184');
    g.beginPath();
    g.moveTo(98, 140);
    g.bezierCurveTo(108, 88, 150, 92, 162, 104);
    g.bezierCurveTo(176, 90, 214, 90, 222, 140);
    g.bezierCurveTo(206, 112, 178, 112, 160, 120);
    g.bezierCurveTo(140, 110, 112, 114, 98, 140);
    lit(g, '#e6dfee');
    for (const s of [-1, 1]) {
      disc(g, 160 + s * 28, 156, 23), (g.fillStyle = '#0c2230'), g.fill();
      glow(g, '#00e5ff', 14, () => {
        g.strokeStyle = '#38ecff';
        g.lineWidth = 5;
        g.stroke();
      });
      g.fillStyle = '#9ff6ff';
      const blink = Math.sin(t * 0.9) > 0.985 ? 1 : 7;
      disc(g, 160 + s * 28, 157, 7, blink), g.fill();
    }
    g.fillStyle = '#8a3a3e';
    disc(g, 160, 199, 15, 3 + talk * 8), g.fill();
  },
  hacker(g, t, talk) {
    shoulders(g, '#14251e', 138);
    g.beginPath();
    g.moveTo(66, 268);
    g.bezierCurveTo(48, 120, 98, 34, 160, 32);
    g.bezierCurveTo(222, 34, 272, 120, 254, 268);
    g.closePath();
    lit(g, '#1d3a2e');
    disc(g, 160, 158, 66, 80), (g.fillStyle = '#040807'), g.fill();
    glow(g, '#19ffb2', 10, () => {
      for (let y = 0; y < 13; y++)
        for (let x = 0; x < 11; x++) {
          const h = Math.abs(Math.sin(x * 12.9 + y * 78.2 + Math.floor(t * 5) * 3.1) * 43758) % 1, d = Math.hypot((x - 5) / 5.4, (y - 6) / 6.4);
          const eye = y > 3 && y < 6 && (x === 2 || x === 3 || x === 7 || x === 8), mouth = y === 9 && x > 2 && x < 8 && h < 0.35 + talk;
          if (d > 0.98 || (!eye && !mouth && h > 0.16)) continue;
          g.fillStyle = eye || mouth ? '#b9ffe6' : 'rgba(25,255,178,.4)';
          g.fillRect(104 + x * 10.4, 88 + y * 10.8, 8, 8);
        }
    });
  },
  smok(g, t, talk) {
    shoulders(g, '#263b1d', 136);
    for (let k = 0; k < 5; k++) poly(g, [[118 + k * 21, 76 - Math.abs(k - 2) * -7], [128 + k * 21, 30 + Math.abs(k - 2) * 12], [138 + k * 21, 76 + Math.abs(k - 2) * 7]]), lit(g, '#d8682a');
    disc(g, 160, 128, 74, 66), lit(g, '#4d8a35');
    disc(g, 160, 182, 62, 44), lit(g, '#6aa845');
    for (const s of [-1, 1]) {
      disc(g, 160 + s * 22, 170, 7, 5), (g.fillStyle = '#1b2f12'), g.fill();
      disc(g, 160 + s * 34, 116, 17, 15), (g.fillStyle = '#ffd34a'), g.fill();
      disc(g, 160 + s * 34, 116, 4, 13), (g.fillStyle = '#14200d'), g.fill();
    }
    glow(g, '#ffb52e', 14, () => {
      disc(g, 194, 116, 26);
      g.strokeStyle = '#ffc95c';
      g.lineWidth = 5;
      g.stroke();
    });
    g.strokeStyle = '#ffc95c';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(212, 134);
    g.quadraticCurveTo(232, 200, 214, 252);
    g.stroke();
    g.fillStyle = '#23380f';
    disc(g, 160, 202, 34, 3 + talk * 9), g.fill();
    if (talk > 0.3) glow(g, '#ff6b1a', 18, () => (disc(g, 160, 204, 18 + Math.sin(t * 30) * 4, talk * 7), (g.fillStyle = '#ffae3a'), g.fill()));
  },
  boris(g, _t, talk) {
    shoulders(g, '#23262e', 142);
    for (const s of [-1, 1]) poly(g, [[160 + s * 86, 128], [160 + s * 74, 34], [160 + s * 22, 78]]), lit(g, '#565c69'), poly(g, [[160 + s * 72, 104], [160 + s * 66, 56], [160 + s * 38, 80]]), lit(g, '#8c5468', 0.3);
    disc(g, 160, 150, 92, 78), lit(g, '#747b8a');
    g.fillStyle = '#3c414d';
    for (const x of [-24, 0, 24]) g.fillRect(155 + x, 74, 10, 32 - Math.abs(x) * 0.4);
    disc(g, 124, 146, 15, 11), (g.fillStyle = '#ffc93a'), g.fill();
    disc(g, 124, 146, 5, 11), (g.fillStyle = '#101014'), g.fill();
    g.strokeStyle = '#101014';
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(98, 126);
    g.lineTo(146, 136);
    g.stroke();
    g.fillStyle = '#101014';
    poly(g, [[172, 126], [224, 132], [218, 164], [180, 162]]), g.fill();
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(80, 118);
    g.lineTo(236, 140);
    g.stroke();
    g.strokeStyle = '#d98e9a';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(206, 104);
    g.lineTo(192, 190);
    g.stroke();
    disc(g, 160, 174, 10, 7), (g.fillStyle = '#c65c74'), g.fill();
    disc(g, 160, 200, 20, 3 + talk * 9), (g.fillStyle = '#22252c'), g.fill();
  },
  nowak(g, t, talk) {
    shoulders(g, '#4a3f33', 140);
    poly(g, [[104, 250], [160, 312], [216, 250], [186, 226], [134, 226]]), lit(g, '#2c2a33');
    disc(g, 160, 152, 60, 74), lit(g, '#c58c6d');
    disc(g, 160, 100, 104, 18), lit(g, '#3a322b');
    g.beginPath();
    g.moveTo(98, 98);
    g.bezierCurveTo(100, 24, 220, 24, 222, 98);
    lit(g, '#4d4238');
    g.fillStyle = '#ff6b1a';
    g.fillRect(100, 84, 121, 9);
    g.fillStyle = '#17120f';
    for (const s of [-1, 1]) {
      disc(g, 160 + s * 25, 144, 7, Math.sin(t * 0.7) > 0.98 ? 1 : 6), g.fill();
      g.fillRect(160 + s * 25 - 17, 126 + (s > 0 ? 3 : 0), 34, 6);
    }
    g.beginPath();
    g.moveTo(112, 192);
    g.quadraticCurveTo(136, 166, 160, 180);
    g.quadraticCurveTo(184, 166, 208, 192);
    g.quadraticCurveTo(182, 194, 160, 190);
    g.quadraticCurveTo(138, 194, 112, 192);
    lit(g, '#6b4a33');
    disc(g, 160, 202, 15, 2 + talk * 8), (g.fillStyle = '#5c2320'), g.fill();
  },
  zofia(g, t, talk) {
    shoulders(g, '#e2e4ea', 128);
    disc(g, 160, 136, 78, 92), lit(g, '#1a1b22');
    disc(g, 160, 150, 60, 78), lit(g, '#f0f1f5', 0.75);
    g.fillStyle = '#20222b';
    for (const s of [-1, 1]) disc(g, 160 + s * 25, 142, 13, 4), g.fill();
    glow(g, '#ff3a24', 18, () => {
      g.strokeStyle = '#ff3a24';
      g.lineWidth = 5;
      g.beginPath();
      for (let x = -46; x <= 46; x += 4) g[x > -46 ? 'lineTo' : 'moveTo'](160 + x, 188 + Math.sin(x * 0.4 + t * 22) * talk * 13 * (1 - Math.abs(x) / 50));
      g.stroke();
      g.beginPath();
      g.moveTo(160, 76);
      g.lineTo(160, 118);
      g.stroke();
    });
  },
};

export function drawPortrait(c: HTMLCanvasElement, who: Who, t: number, talk: number) {
  const g = c.getContext('2d')!;
  g.setTransform(c.width / 320, 0, 0, c.height / 320, 0, 0);
  const b = g.createLinearGradient(0, 0, 320, 320);
  b.addColorStop(0, '#43104c');
  b.addColorStop(1, '#063b50');
  g.fillStyle = b;
  g.fillRect(0, 0, 320, 320);
  g.save();
  g.translate(0, Math.sin(t * 1.8) * 2.5);
  DRAW[who](g, t, talk);
  g.restore();
  g.fillStyle = 'rgba(0,0,0,.16)';
  for (let y = (t * 26) % 6; y < 320; y += 6) g.fillRect(0, y, 320, 2);
}
