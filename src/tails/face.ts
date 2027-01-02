import type { Def } from '../player/stray';

/** Мордочка кота для нижнего ряда: те же цвета шерсти и глаз, что у модели. */
export function drawFace(c: HTMLCanvasElement, d: Pick<Def, 'a' | 'b' | 'eye'>, asleep: boolean) {
  const g = c.getContext('2d')!, s = c.width / 100;
  g.setTransform(s, 0, 0, s, 0, 0);
  g.clearRect(0, 0, 100, 100);
  const poly = (p: number[][], f: string) => {
    g.fillStyle = f;
    g.beginPath();
    p.forEach(([x, y]) => g.lineTo(x, y));
    g.fill();
  };
  const oval = (x: number, y: number, rx: number, ry: number, f: string) => {
    g.fillStyle = f;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, 7);
    g.fill();
  };
  for (const m of [1, -1]) {
    const x = (v: number) => 50 + v * m;
    poly([[x(10), 30], [x(36), 6], [x(40), 50]], d.a);
    poly([[x(20), 28], [x(33), 15], [x(35), 38]], '#e8839a');
  }
  oval(50, 56, 40, 34, d.a);
  // Полосы на лбу и щеках.
  for (const [x, h] of [[0, 20], [-12, 15], [12, 15]]) poly([[50 + x - 3.4, 23 + Math.abs(x) * 0.15], [50 + x + 3.4, 23 + Math.abs(x) * 0.15], [50 + x * 0.8, 23 + h]], d.b);
  for (const m of [1, -1]) for (const y of [56, 65]) poly([[50 + m * 40, y - 3], [50 + m * 40, y + 3], [50 + m * 27, y + 1]], d.b);
  g.globalAlpha = 0.62;
  oval(50, 74, 21, 13, '#fff4e6');
  g.globalAlpha = 1;
  for (const x of [32, 68]) {
    if (asleep) {
      g.strokeStyle = '#0b0e13';
      g.lineWidth = 4;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(x, 50, 8, 0.25, Math.PI - 0.25);
      g.stroke();
      continue;
    }
    oval(x, 53, 10.5, 11, '#0b0e13');
    oval(x, 53, 8.6, 9.2, d.eye);
    oval(x, 53, 3.4, 8, '#0b0e13');
    oval(x + 3, 48.5, 2.4, 2.6, '#fff');
  }
  poly([[45, 66], [55, 66], [50, 72]], '#e8839a');
  g.strokeStyle = '#0b0e13';
  g.lineWidth = 2.2;
  g.beginPath();
  g.arc(44.5, 74, 5.5, 0, Math.PI);
  g.arc(55.5, 74, 5.5, 0, Math.PI);
  g.stroke();
}
