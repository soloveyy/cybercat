import * as THREE from 'three';
import { HEX, col } from '../config';
import { clamp, cutout, loadImage, noiseTexture } from '../core/util';
import { Physics } from '../physics/world';
import { Cat } from '../player/cat';
import { neonEnvironment } from '../player/materials';
import { Pcat } from '../player/pcat';
import { Particles, Trail } from '../render/fx';
import { shared } from '../render/glsl';
import type { Rail } from './rail';
import { Pipeline } from '../render/pipeline';
import { City } from '../world/city';
import { edgeKey } from '../world/map';
import { Landmarks } from '../world/landmarks';
import { People } from '../world/people';
import { buildAirTraffic, buildSky } from '../world/sky';
import { Traffic } from '../world/traffic';
import { Weather } from '../world/weather';

/** Буквы, которых нет в латинице: по ним браузер догружает нужные файлы шрифта ещё до первого кадра. */
const GLYPHS = 'AдżĄІіЇїЄєҐґ’\ue000';
export const touchy = matchMedia('(pointer: coarse)').matches;

/** Нео-Краков и кот на скутере для маленьких игр: тот же город, что в большой игре, но без её правил. */
export async function openCity(cars = 70) {
  await Promise.all([900, 800, 700, 600].map((w) => document.fonts.load(`${w} 40px "Tektur Variable"`, GLYPHS)));
  const [wink, ride, happy, pack] = await Promise.all(['wink', 'ride', 'happy', 'pack'].map(async (n) => cutout(await loadImage(`./img/${n}.webp`))));
  shared.tNoise.value = noiseTexture();
  const scene = new THREE.Scene(), fog = (scene.fog = new THREE.FogExp2(0x000000, 1)), camera = new THREE.PerspectiveCamera(50, 1, 0.12, 1500);
  camera.layers.enable(1);
  const pipe = new Pipeline(scene, camera);
  scene.environment = neonEnvironment(pipe.renderer);
  scene.environmentIntensity = 0.8;
  const city = new City(pipe.reflection, { wink, ride, happy, pack }), marks = new Landmarks();
  marks.build();
  const phys = await Physics.create(city.map, city.slabs, city.posts), traffic = new Traffic(city.map, phys, cars), people = new People(city.map, 90), fx = new Particles(), trail = new Trail();
  scene.add(buildSky(), city.group, marks.group, buildAirTraffic(), traffic.group, people.group, fx.mesh, trail.mesh);
  const key = new THREE.DirectionalLight(0xffd2a8, 1.5), rimA = new THREE.PointLight(0xffffff, 26, 14, 1.7), rimB = new THREE.PointLight(0xffffff, 26, 14, 1.7), hemi = new THREE.HemisphereLight(0x5a6fae, 0x3a1a2c, 0.75);
  scene.add(key, key.target, rimA, rimB, hemi);
  const weather = new Weather(fog, hemi);
  weather.begin(1);

  // rig стоит на дороге, tilt кренится вместе со скутером.
  const rig = new THREE.Group(), tilt = new THREE.Group(), pcat = new Pcat('ember'), cat = new Cat();
  tilt.add(pcat.group, cat.group);
  rig.add(tilt);
  scene.add(rig);
  if (touchy) pipe.quality = 'light';
  pipe.onSlow = () => pipe.quality === 'high' && (pipe.quality = 'light');

  const cA = new THREE.Color(), cB = new THREE.Color(), v = new THREE.Vector3(), r = new THREE.Vector3(), vel = new THREE.Vector3(), was = new THREE.Vector3();
  const g = { scene, camera, pipe, city, phys, traffic, people, fx, trail, weather, rig, tilt, pcat, cat, time: 0, /** С какой стороны ключевой свет: 1 — спереди кота, −1 — сзади. */ front: 1 };
  /** Поставить кота в точку и расселить вокруг улицу. */
  const place = (x: number, z: number, yaw: number) => {
    rig.position.set(x, 0, z);
    rig.rotation.y = yaw;
    was.copy(rig.position);
    traffic.reset(x, z);
    people.reset(rig.position);
    trail.reset(rig.position);
  };
  /** Всё живое вокруг кота. speed — м/с, boost — от 0 до 1. */
  const live = (dt: number, s: { speed: number; steer: number; boost: number; look?: number; air?: boolean; brake?: boolean }) => {
    g.time += dt;
    const p = rig.position, yaw = rig.rotation.y, sn = Math.sin(yaw), cs = Math.cos(yaw);
    shared.uTime.value = g.time;
    weather.update(dt, true);
    vel.subVectors(p, was).divideScalar(Math.max(dt, 1e-3));
    was.copy(p);
    traffic.update(dt, p, vel);
    phys.movePlayer(p, yaw, true);
    phys.step(dt);
    traffic.settle();
    people.update(dt, g.time, p, s.speed);
    marks.update(g.time);
    pcat.update(dt, { speed: s.speed, steer: s.steer, brake: !!s.brake, boost: s.boost });
    cat.update(dt, g.time, { steer: s.steer, speed: s.speed, boost: s.boost, air: !!s.air, look: s.look ?? 0 });
    // Брызги из-под заднего колеса и световой шлейф.
    if (s.speed > 6 && Math.random() < s.speed / 40) {
      const side = (Math.random() - 0.5) * 2;
      fx.emit(p.x - sn * 0.75, 0.08, p.z - cs * 0.75, vel.x * 0.35 - cs * side, 0.8 + Math.random(), vel.z * 0.35 + sn * side, 0.16, 0.19, 0.26, 0.5, 0.15, 5);
    }
    tilt.updateWorldMatrix(true, false);
    v.copy(pcat.tailLight).applyMatrix4(tilt.matrixWorld);
    trail.tint.copy(pcat.seamCol).multiplyScalar(2.2);
    trail.update(dt, v, r.set(-cs, 0, sn), clamp((s.speed - 6) / 26) + s.boost * 0.7, s.boost);
    fx.update(dt, pipe.renderer.domElement.height * 0.9);
    // Свет улицы едет вместе с котом.
    cA.copy(col(HEX.magenta)).lerp(col(HEX.ember), 0.5 + 0.5 * Math.sin(p.x * 0.019 - p.z * 0.037 + 1.4));
    cB.copy(col(HEX.cyan)).lerp(col('#4a5cff'), 0.5 + 0.5 * Math.sin(p.x * 0.031 + p.z * 0.023));
    rimA.color.copy(cA);
    rimB.color.copy(cB);
    rimA.position.set(p.x - cs * 2.6 - sn * 1.6, 2.5, p.z + sn * 2.6 - cs * 1.6);
    rimB.position.set(p.x + cs * 2.6 - sn * 1.2, 2, p.z - sn * 2.6 - cs * 1.2);
    key.position.set(p.x + sn * 3 * g.front, 5, p.z + cs * 3 * g.front);
    key.target.position.copy(p);
    const u = city.ground.material.uniforms, l = pipe.lens.uniforms;
    u.uPlayer.value.set(p.x, 0, p.z, 1);
    u.uHead.value.set(sn, cs);
    u.uBoost.value = s.boost;
    u.uGlow.value.copy(pcat.glowCol).multiplyScalar(1.05 / Math.max(pcat.glowCol.r, pcat.glowCol.g, pcat.glowCol.b, 0.2));
    l.uTime.value = g.time % 100;
    l.uBoost.value = s.boost * 0.6;
  };
  /** Зелёная улица: на пути кота машин нет, а на перекрёстках они ждут. */
  let path: Rail | null = null, known = new Set<string>();
  const signal = traffic.signal.bind(traffic);
  traffic.signal = (i, j, axis) => {
    const c = path?.crosses.find((q) => q.i === i && q.j === j), k = c && path!.streets.find(([a, b, x, z]) => a + x === i && b + z === j);
    return k ? ((k[2] ? 0 : 1) === axis ? 1 : 0) : signal(i, j, axis);
  };
  const escort = (rail: Rail, more: [number, number, number, number][] = []) => {
    path = rail;
    const list = [...rail.streets, ...more], now = new Set(list.map(([i, j, x, z]) => edgeKey(i, j, i + x, j + z))), closed = city.map.closed;
    closed.clear();
    for (const k of now) closed.add(k);
    for (const s of list) if (!known.has(edgeKey(s[0], s[1], s[0] + s[2], s[1] + s[3]))) traffic.vacate(...s);
    known = now;
  };
  return Object.assign(g, { place, live, escort });
}
export type Town = Awaited<ReturnType<typeof openCity>>;
