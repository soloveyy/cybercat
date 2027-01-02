import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { canvas } from '../core/util';
import { Reflection } from './reflection';

export type Quality = 'high' | 'light';

/** Рендер, отражения, свечение, скоростное размытие и автоподстройка разрешения. */
export class Pipeline {
  readonly renderer: THREE.WebGLRenderer;
  readonly reflection = new Reflection();
  readonly lens: ShaderPass;
  readonly bloom: UnrealBloomPass;
  private composer: EffectComposer;
  private ratio: number;
  private maxRatio: number;
  private acc = 0;
  private frames = 0;
  private light = false;
  private tick = 0;
  private fixed: [number, number] | null = null;
  /** Разрешение уже на нижнем пределе, а кадры всё равно долгие. */
  onSlow: () => void = () => {};

  constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.info.autoReset = false;
    document.getElementById('stage')!.append(this.renderer.domElement);
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.34, 0.6, 1.0);
    this.composer.addPass(this.bloom);
    this.lens = new ShaderPass({
      defines: { TAPS: 8 },
      uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uSpeed: { value: 0 }, uBoost: { value: 0 }, uHit: { value: 0 }, uAspect: { value: 1 }, uFilter: { value: 0 }, uNight: { value: 0 }, uScan: { value: 9 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime,uSpeed,uBoost,uHit,uAspect,uFilter,uNight,uScan;
        float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        /** Подъём теней без молочной дымки: чёрное остаётся чёрным. */
        float safeg(float l){ float g = max(pow(max(l,1e-5), .70)*1.22 - .018, 0.0); return g/(1.0 + g*.32); }
        void main(){
          vec2 uv = vUv;
          uv.x += uHit*(h(vec2(floor(uv.y*38.0), floor(uTime*30.0)))-.5)*.05*step(.6,h(vec2(floor(uv.y*14.0),floor(uTime*24.0))));
          vec2 c = uv - vec2(.5,.52); float r = dot(c*vec2(uAspect*.62,1.0), c*vec2(uAspect*.62,1.0));
          float amt = (uSpeed*.055 + uBoost*.10)*smoothstep(.03,.42,r);
          float ca = .0012 + r*.006 + uBoost*.006*r + uHit*.012;
          vec3 s = vec3(0.0); float j = h(vUv*913.0 + fract(uTime))*.9;
          for (int i=0;i<TAPS;i++){ float k = (float(i)+j)/float(TAPS); vec2 q = uv - c*amt*k; s += vec3(texture2D(tDiffuse, q + c*ca).r, texture2D(tDiffuse, q).g, texture2D(tDiffuse, q - c*ca).b); }
          s /= float(TAPS);
          float l = dot(s, vec3(.2126,.7152,.0722));
          s = mix(vec3(l), s, 1.22);
          s += vec3(-.001,.0010,.0030)*(1.0-smoothstep(0.0,.12,l));
          s *= mix(1.0, .42, smoothstep(.10,.62,r));
          s *= 1.0 + (h(vUv*1400.0+fract(uTime*7.0))-.5)*.10;
          // Ночное зрение: волна расходится от центра, тени вытягиваются, неон остаётся цветным.
          if (uNight > .002) {
            float e = length(c*vec2(uAspect,1.0)), w = uNight*smoothstep(uScan, uScan-.10, e);
            l = dot(s, vec3(.2126,.7152,.0722));
            float g = safeg(l), warm = smoothstep(.22,.62,(s.r - max(s.g*.92, s.b))/max(s.r,.02));
            vec3 nv = mix(vec3(.0,.16,.13), vec3(.10,.98,.46), smoothstep(.02,.42,g))*g + vec3(.6,.45,.55)*max(g-.72,0.0);
            s = mix(s, mix(nv*(.94+.06*sin(vUv.y*820.0)), s*1.12, warm*.92), .93*w);
            s += vec3(.10,1.0,.52)*uNight*smoothstep(.05,.0,abs(e-uScan))*.55;
          }
          // Фильтры фоторежима.
          l = dot(s, vec3(.2126,.7152,.0722));
          if (uFilter > .5) {
            if (uFilter < 1.5) s = mix(vec3(l), s, 1.45)*mix(vec3(1.18,.82,1.25), vec3(.82,1.12,1.28), smoothstep(.15,.85,vUv.x));
            else if (uFilter < 2.5) { float k = smoothstep(.25,.62,(s.r - max(s.g*.95, s.b))/max(s.r,.015)); s = mix(vec3(l)*1.2, s*1.1, k); s = max(s*1.12 - .012, 0.0); }
            else if (uFilter < 3.5) { float g = clamp(l/(l+.6)*1.45, 0.0, 1.0); s = mix(mix(vec3(.012,.0,.05), vec3(.72,.06,.5), smoothstep(.06,.62,g)), mix(vec3(.15,.75,1.1), vec3(1.5,1.35,1.6), smoothstep(.75,1.0,g)), smoothstep(.42,.85,g)); }
            else if (uFilter < 4.5) { s = mix(vec3(l), s, .72)*vec3(1.2,1.0,.74) + vec3(.016,.009,.012); s *= 1.0 + (h(vUv*777.0)-.5)*.34; }
            else { float e = length(c*vec2(uAspect,1.0)); s = vec3(l)*vec3(.12,1.15,.92)*(.78+.22*sin(vUv.y*900.0)) + vec3(1.2,.36,.03)*(smoothstep(.004,.0,abs(e-.36)) + smoothstep(.0025,.0,abs(e-.41))*step(.3,fract(atan(c.y,c.x*uAspect)*6.0))); }
          }
          gl_FragColor = vec4(max(s,0.0),1.0);
        }`,
    });
    this.composer.addPass(this.lens);
    this.composer.addPass(new OutputPass());
    this.maxRatio = Math.min(window.devicePixelRatio, 1.6);
    this.ratio = this.maxRatio;
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  get quality(): Quality {
    return this.light ? 'light' : 'high';
  }
  /** Лёгкая графика для телефонов и слабых видеокарт: меньше точек, отражение через кадр. */
  set quality(q: Quality) {
    this.light = q === 'light';
    for (const t of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      t.samples = this.light ? 2 : 4;
      t.dispose();
    }
    const m = this.lens.material;
    m.defines.TAPS = this.light ? 5 : 8;
    m.needsUpdate = true;
    this.ratio = this.maxRatio = Math.min(window.devicePixelRatio, this.light ? 1.25 : 1.6);
    this.acc = this.frames = 0;
    this.resize();
  }

  /** Кадр заданного размера вместо размера окна: на экране он стоит по центру. Нужен для записи ролика. */
  get frame() {
    return this.fixed;
  }
  set frame(f: [number, number] | null) {
    this.fixed = f;
    this.acc = this.frames = 0;
    this.resize();
  }
  resize() {
    const f = this.fixed, w = f ? f[0] : Math.max(2, innerWidth), h = f ? f[1] : Math.max(2, innerHeight), ratio = f ? 1 : this.ratio, css = this.renderer.domElement.style;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    if (f) {
      const k = Math.min(innerWidth / w, innerHeight / h);
      css.width = `${w * k}px`;
      css.height = `${h * k}px`;
    }
    css.margin = f ? 'auto' : '';
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    const k = ratio * (this.light ? 0.34 : 0.5);
    this.reflection.setSize(w * k, h * k);
    this.lens.uniforms.uAspect.value = w / h;
  }

  render(dt: number) {
    this.renderer.info.reset();
    if (!this.light || this.tick++ % 2 === 0) this.reflection.render(this.renderer, this.scene, this.camera);
    this.composer.render(dt);
  }

  /** Снимок экрана: на один кадр поднимаем разрешение. */
  capture(scale: number) {
    const prev = this.ratio, el = this.renderer.domElement;
    this.ratio = Math.max(1, Math.min(scale, 4096 / Math.max(innerWidth, innerHeight)));
    this.resize();
    this.render(0);
    const [c, g] = canvas(el.width, el.height);
    g.drawImage(el, 0, 0);
    this.ratio = prev;
    this.resize();
    this.render(0);
    return c;
  }

  /** Держим плавность: если кадры долгие, понижаем разрешение, если есть запас — возвращаем. */
  adapt(dt: number) {
    if (dt > 0.2 || document.hidden || this.fixed) return;
    this.acc += dt;
    if (++this.frames < 50) return;
    const avg = this.acc / this.frames;
    this.acc = this.frames = 0;
    const prev = this.ratio;
    if (avg > 1 / 48) {
      if (this.ratio <= 0.72) this.onSlow();
      this.ratio = Math.max(0.7, this.ratio * 0.86);
      this.maxRatio = Math.max(0.7, prev * 0.95); // выше этого уже не поднимаемся, чтобы не дёргаться туда-сюда
    }
    else if (avg < 1 / 57 && this.ratio < this.maxRatio) this.ratio = Math.min(this.maxRatio, this.ratio * 1.06);
    if (Math.abs(prev - this.ratio) > 0.01) this.resize();
  }
}
