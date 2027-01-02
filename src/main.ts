import './style.css';
import * as THREE from 'three';
import { ADULT, HEX, PITCH, col } from './config';
import { Sound } from './core/audio';
import { Input } from './core/input';
import { Touch } from './core/touch';
import { GLYPHS, LANGS, T, diff, num, secs, speak, coins } from './i18n';
import { clamp, cutout, damp, loadImage, noiseTexture, toAxis } from './core/util';
import type { Game } from './game/ctx';
import { CargoWatch } from './game/cargo';
import { Crew } from './game/crew';
import { Daily } from './game/daily';
import { Clients } from './game/clients';
import { Doorstep } from './game/doorstep';
import { Drones } from './game/drones';
import { Ending } from './game/ending';
import { Finale, TERRACE } from './game/finale';
import { Garage } from './game/garage';
import { Trials } from './game/trials';
import { nameOf } from './player/looks';
import { Sync } from './game/sync';
import { Jams } from './game/jams';
import { StreetTalk } from './game/street';
import { Guards } from './game/guards';
import { Ghost } from './game/ghost';
import { Hud } from './game/hud';
import { LESSON_START, Lesson } from './game/lesson';
import { Radio, radioName } from './game/radio';
import { Photo } from './game/photo';
import { Replay, type Shot } from './game/replay';
import { Rivals } from './game/rivals';
import { type Offer, Orders, type Result } from './game/orders';
import { SETTINGS, persist, save } from './game/save';
import { STRAYS, Strays } from './game/strays';
import { Story } from './game/story';
import { Vision } from './game/vision';
import { Props } from './physics/props';
import { Physics, Tumble } from './physics/world';
import { Cat } from './player/cat';
import { neonEnvironment } from './player/materials';
import { Pcat } from './player/pcat';
import { Tricks } from './player/tricks';
import { Vehicle } from './player/vehicle';
import { ChaseCamera } from './render/chase';
import { Particles, Trail } from './render/fx';
import { shared } from './render/glsl';
import { deliver, share, shareable, stamped } from './core/deliver';
import { ON_ROAD } from './core/voice';
import { PORTAL, openPortal } from './portal';
import { Pipeline } from './render/pipeline';
import { Reel } from './render/reel';
import { City } from './world/city';
import { type ZoneId, zoneOf } from './world/district';
import { Landmarks } from './world/landmarks';
import { People } from './world/people';
import { buildAirTraffic, buildSky } from './world/sky';
import { Traffic } from './world/traffic';
import { Trams } from './world/trams';
import { Barges } from './world/barges';
import { Weather } from './world/weather';
import { lockZoom } from './core/zoom';

/** free — обычная смена, ghost — против своего рекорда, daily — общий заезд дня. */
type Mode = 'free' | 'ghost' | 'daily';
type State = 'ending' | 'menu' | 'settings' | 'garage' | 'daily' | 'talk' | 'photo' | 'replay' | 'play' | 'pause' | 'over';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const SHIFT = 60;

async function boot() {
  speak(save.lang);
  lockZoom();
  const opening = openPortal();
  await Promise.all([800, 700, 600].map((w) => document.fonts.load(`${w} 40px "Tektur Variable"`, GLYPHS)));
  const art = async (n: string) => cutout(await loadImage(`./img/${n}.webp`));
  const [wink, ride, happy, pack] = await Promise.all(['wink', 'ride', 'happy', 'pack'].map(art));
  shared.tNoise.value = noiseTexture();

  const scene = new THREE.Scene();
  const fog = (scene.fog = new THREE.FogExp2(0x000000, 1)); // через него погода попадает во встроенные материалы
  const camera = new THREE.PerspectiveCamera(62, 1, 0.12, 1500);
  camera.layers.enable(1);
  const pipe = new Pipeline(scene, camera);
  scene.environment = neonEnvironment(pipe.renderer);
  scene.environmentIntensity = 0.8;

  const city = new City(pipe.reflection, { wink, ride, happy, pack });
  const marks = new Landmarks();
  marks.build();
  const phys = await Physics.create(city.map, city.slabs, city.posts), props = new Props(phys, city.map);
  const traffic = new Traffic(city.map, phys), trams = new Trams(phys, traffic), barges = new Barges(), people = new People(city.map), fx = new Particles(), trail = new Trail(), orders = new Orders(city.map);
  scene.add(buildSky(), city.group, marks.group, buildAirTraffic(), traffic.group, trams.group, barges.group, people.group, fx.mesh, trail.mesh, orders.group, props.group);

  // Свет, который едет вместе с котом: ключевой, контровые цвета улицы.
  const key = new THREE.DirectionalLight(0xffd2a8, 1.5), rimA = new THREE.PointLight(0xffffff, 26, 14, 1.7), rimB = new THREE.PointLight(0xffffff, 26, 14, 1.7);
  scene.add(key, key.target, rimA, rimB);
  const hemi = new THREE.HemisphereLight(0x5a6fae, 0x3a1a2c, 0.75), weather = new Weather(fog, hemi);
  scene.add(hemi);

  const rig = new THREE.Group(), tilt = new THREE.Group(), pcat = new Pcat('ember', undefined, true), cat = new Cat();
  tilt.add(pcat.group, cat.group);
  rig.add(tilt);
  scene.add(rig);
  const tumble = new Tumble(phys, scene, cat.parts, cat.group, pcat.group);

  const input = new Input(), sound = new Sound(), hud = new Hud(city.map), chase = new ChaseCamera(camera, city.map, (x, y, z) => traffic.covers(x, y, z) || trams.covers(x, y, z));
  await hud.load();

  const portal = await opening, hush = { off: () => sound.hold(true), on: () => sound.hold(false) };

  let mode: Mode = 'free';
  let state: State = 'menu', time = 0, clock = SHIFT, cash = 0, shown = 0, hit = 0, boostK = 0, lastTick = 0;
  const stat = { drift: 0, near: 0, air: 0, top: 0, tricks: 0 };
  let nearChain = 0, nearT = 0, happyT = 0, grace = 0, fallYaw = 0;

  // Район: у каждого свои двойные очки. Название всплывает один раз за смену.
  let zone: ZoneId = 'old', zoneT = 0;
  const seen = new Set<ZoneId>();
  const perk = (z: ZoneId) => (zone === z ? 2 : 1);
  function district(dt: number) {
    const z = zoneOf(car.pos.x, car.pos.z);
    zoneT = z === zone ? 0 : zoneT + dt;
    if (zoneT < 0.7 && seen.size) return;
    zone = z;
    if (seen.has(z)) return;
    // Стартовый район не объявляем: там и так много текста.
    if (seen.size) hud.pop(T.zones[z].name, 'mid', z === 'podgorze' ? 'cyan' : z === 'old' ? 'magenta' : 'orange'), hud.hint(T.zones[z].perk);
    seen.add(z);
  }

  const tricks = new Tricks();
  const styleAdd = (n: number) => void (orders.current && (orders.style += n));
  const car = new Vehicle(city.map, {
    crash(p, x, y, z, vx, vz) {
      hit = Math.min(1, hit + p / 26);
      chase.kick(p / 24);
      fx.burst(Math.min(46, 8 + p * 1.8), x, y, z, 2 + p * 0.28, [6, 2.4, 0.5]);
      sound.play('crash', clamp(p / 18, 0.25, 1));
      if (state === 'play' && p > 6) guards.bother(clamp(p / 60, 0.1, 0.3));
      if (state === 'play' && !tumble.active && cargo.crash(p)) return;
      if (p > WIPE && state === 'play' && grace <= 0 && !tumble.active && !crew.save()) return fall(p, vx, vz);
      if (p > 9 && state === 'play') {
        hud.pop(T.ride.ouch, 'mid', 'red');
        hud.face('worried', 1.4);
        nearChain = 0;
      }
    },
    jump() {
      sound.play('jump');
      trials.jump();
    },
    land(air) {
      cargo.land(air);
      const tr = tricks.land();
      tr.pts *= perk('podgorze');
      trials.land(!tr.bad && !tumble.active);
      if (state === 'play' && tr.bad && !tumble.active && !lesson.on && !crew.has('sezam') && !crew.save()) return fall(12, car.vel.x, car.vel.z);
      if (state === 'play' && tr.last) {
        const { n, last } = tr;
        styleAdd(tr.pts);
        stat.tricks += tr.n;
        replay.mark('trick', () => (n > 1 ? T.ride.inOneJump(n) : T.tricks[last]), tr.pts * 1.5);
        cash += Math.round(tr.pts * 0.25);
        car.boost = Math.min(1, car.boost + 0.22 * tr.n);
        hud.pop(T.ride.landed(n, T.tricks[last], coins(tr.pts * 0.25)), 'big', 'orange');
        hud.face('happy', 1.8);
        sound.play('gate');
        if (tr.n > 1 || tr.pts > 90) radio.on('trick');
      }
      sound.play('land');
      chase.kick(clamp(air * 0.35, 0.05, 0.5));
      for (let i = 0; i < 18; i++) spray(1.6);
      if (air > 0.55 && !tr.n && state === 'play') {
        const pts = Math.round(air * 60) * perk('podgorze');
        stat.air = Math.max(stat.air, air);
        if (air > 0.9) replay.mark('air', () => T.ride.air(secs(air)), air * 45);
        styleAdd(pts);
        car.boost = Math.min(1, car.boost + air * 0.16);
        hud.pop(T.ride.air(secs(air)), 'mid', 'cyan');
        hud.face('happy', 1.6);
      }
    },
    driftEnd(pts, turbo) {
      if (state !== 'play') return;
      pts *= perk('kazimierz');
      trials.drift(pts);
      stat.drift += pts;
      styleAdd(pts);
      if (pts > 110) replay.mark('drift', () => `${T.ride.drift} +${num(pts)}`, pts * 0.45);
      if (pts > 160) radio.on('drift');
      if (turbo) sound.play('turbo'), chase.kick(0.12);
      hud.pop(`${pts > 160 ? T.ride.driftBest : pts > 70 ? T.ride.driftGood : T.ride.drift} +${num(pts)}`, pts > 70 ? 'mid' : 'small', 'orange');
    },
  });
  const eyeAt = new THREE.Vector3(-0.163, 0.002, 0.26);
  /** Общий контекст для игровых модулей. */
  const G: Game = {
    scene, camera, city, car, orders, traffic, phys, fx, sound, hud, input, chase,
    get time() { return time; }, set time(v) { time = v; },
    get clock() { return clock; }, set clock(v) { clock = v; },
    get cash() { return cash; }, set cash(v) { cash = v; },
    get fallen() { return tumble.active; },
    eye: (o) => cat.head.localToWorld(o.copy(eyeAt)),
    earn: (n) => void (cash += n),
    addTime: (s) => ((clock += s), hud.addTime(s)),
    style: styleAdd,
    hurt: (k) => cargo.hurt(k),
    fall,
  };
  const drones = new Drones(G), cargo = new CargoWatch(G), garage = new Garage(car, pcat, drones, cargo, sound);
  const rivals = new Rivals(G), guards = new Guards(G);
  const story = new Story(G), finale = new Finale(G, drones), ending = new Ending(G);
  const strays = new Strays(G), ghost = new Ghost(G), vision = new Vision(G), doorstep = new Doorstep(G), touch = new Touch(input);
  const lesson = new Lesson(G, doorstep), crew = new Crew(G, drones);
  garage.crew = crew;
  strays.crew = () => crew.ids;
  strays.onTame = (id) => crew.join(id);
  crew.onChange = () => {
    vision.guide = crew.has('ogorek');
    vision.keen = crew.has('mruczek');
    doorstep.soft = crew.has('kefir') ? 2 : 1;
    rivals.brawl = guards.brawl = crew.has('bigos');
    strays.seat();
    garage.apply();
  };
  const daily = new Daily(), radio = new Radio(G), clients = new Clients(G), plot = G.orders.decorate;
  // Сюжет заменяет одно из предложений, и только потом клиенты готовят голос.
  G.orders.decorate = (o) => (plot(o), clients.expect(o));
  doorstep.onSay = (o, m) => clients.say(o, m);
  // Улица живёт: ругань, трамваи, баржи, аварии.
  const talk = new StreetTalk(G), jams = new Jams(G), trials = new Trials(G);
  trials.onEnd = (t, medal, value, better, prizes) => {
    const pay = [0, 60, 150, 300][medal], sec = [0, 8, 12, 18][medal];
    hud.clear();
    if (!medal) hud.pop(t.id === 'huta' && value >= t.time - 0.1 ? T.trial.time : T.trial.noMedal, 'big', 'red');
    else {
      cash += pay;
      G.addTime(sec);
      hud.pop(T.medals[medal], 'big', 'orange');
      hud.pop(`${t.unit(value)}${better ? `, ${T.newBest}` : ''} · +${coins(pay)}`, 'mid', 'cyan');
      happyT = 2.4;
      replay.mark('trial', () => T.trial.clip(T.trials[t.id].name, medal), 60 + medal * 40);
      radio.on('trial');
    }
    for (const id of prizes) hud.pop(T.trial.prize(nameOf(id)), 'mid', 'magenta');
    if (prizes.length) hud.hint(T.trial.where);
    sound.play(medal ? 'deliver' : 'fail');
    hud.face(medal ? 'happy' : 'worried', 2.5);
  };
  traffic.yieldTo = trams.segs;
  talk.onSwear = () => radio.on('swear');
  people.onScare = (x, y, z) => {
    if (state !== 'play') return;
    talk.say('walk', x, y, z);
    guards.bother(0.07);
  };
  traffic.onHit = (x, z, h) => void (state === 'play' && Math.random() < 0.7 && talk.say('driver', x, h + 0.7, z));
  trams.onBell = (d) => {
    if (state !== 'play') return;
    sound.play('bell', clamp(1.2 - d / 40, 0.2, 1));
    if (d < 24) radio.on('tram');
  };
  trams.onAngry = (x, z) => void (state === 'play' && talk.say('tram', x, 3.8, z));
  barges.onHorn = () => void (state === 'play' && sound.play('horn', 0.8));
  jams.onStart = () => (radio.on('jam'), hud.pop(T.ride.jam, 'small', 'orange'));
  jams.onThrough = () => {
    styleAdd(50);
    car.boost = Math.min(1, car.boost + 0.3);
    hud.pop(T.ride.jamCat, 'mid', 'cyan');
    sound.play('gate');
  };
  scene.add(jams.group, trials.group, drones.group, rivals.group, guards.group, strays.group, ghost.group, vision.ring, doorstep.group, finale.group);
  pcat.group.add(strays.buddy);
  garage.cats = () => strays.names();
  const replay = new Replay(G, tumble, rig, tilt, [...[...rivals.list, ...guards.list].map((c) => c.r.group), ...drones.bodies, finale.boss.obj, ...trams.actors]);
  const photo = new Photo(G, pipe, () => (tumble.active ? tumble.pos : replay.shot.fallen && photoFrom === 'replay' ? tumble.seen : { x: car.pos.x, y: car.pos.y + 0.95, z: car.pos.z }));
  let photoFrom: State = 'play';
  story.onOpen = (o) => (state === 'play' || state === 'talk') && show(o ? 'talk' : 'play');
  story.onLevel = () => garage.apply();
  rivals.onFinish = (place, gang, t, rec) => {
    const prize = [gang.prize, 90, 0, 0][place - 1], bonus = [20, 10, 5, 0][place - 1];
    cash += prize;
    if (bonus) G.addTime(bonus);
    sound.play(place === 1 ? 'deliver' : place < 4 ? 'pickup' : 'fail');
    hud.pop(T.race.places[place - 1], 'big', place === 1 ? 'orange' : place < 4 ? 'cyan' : 'red');
    hud.pop(`${secs(t)}${rec ? `, ${T.newBest}` : ''}${prize ? ` · +${coins(prize)}` : ''}`, 'mid', 'cyan');
    hud.face(place < 3 ? 'happy' : 'worried', 2.5);
    if (place === 1) happyT = 2.4;
    sound.voice.say(gang.id, T.says.gangs[gang.id][place === 1 ? 'lost' : 'won'], 1.5, ON_ROAD);
    if (place === 1 || place > 3) radio.on(place === 1 ? 'race' : 'last', true);
    if (place < 3) replay.mark('race', () => (place === 1 ? T.race.beat(gang.name) : T.race.finish), place === 1 ? 150 : 60);
  };

  guards.onStart = () => radio.on('bikes', true);
  guards.onEnd = (how, fine) => {
    if (how === 'busted') {
      hud.pop(T.guards.busted, 'big', 'red');
      hud.pop(T.guards.fine(coins(fine)), 'mid', 'orange');
      replay.mark('busted', () => T.guards.busted, 60);
      sound.voice.say('guard', T.says.guard.busted, 1.5, ON_ROAD);
      return radio.on('busted', true);
    }
    const pay = how === 'down' ? 120 : 60;
    cash += pay;
    car.boost = Math.min(1, car.boost + 0.35);
    hud.pop(how === 'down' ? T.guards.wiped : T.guards.lost, 'big', 'cyan');
    hud.pop(`+${coins(pay)}`, 'mid', 'orange');
    hud.face('wink', 2);
    sound.play('gate');
    replay.mark('escape', () => (how === 'down' ? T.guards.wiped : T.guards.alleys), 110);
    if (how !== 'down') sound.voice.bark('guard', T.says.guard.lost);
    radio.on('clear', true);
  };

  finale.onStart = () => {
    rivals.abort();
    guards.reset();
    drones.reset();
    vision.reset();
    radio.on('boss');
  };
  finale.onLose = () => rivals.abort();
  finale.onWin = (t, first) => {
    const prize = first ? 1500 : 400;
    cash += prize;
    if (!save.owned.includes('dawn')) save.owned.push('dawn');
    save.races.overseer = Math.min(save.races.overseer ?? Infinity, Math.round(t * 10) / 10);
    persist();
    sound.play('deliver');
    radio.on('win');
    replay.mark('boss', () => T.finale.down, 400);
    replay.drop();
    finale.phase = 'won';
    // Кот приземлился на террасе замка: дальше фильм.
    tricks.reset();
    car.reset(TERRACE.x, TERRACE.z, Math.PI);
    car.pos.y = TERRACE.y;
    if (first) return ending.start('free', story.flags), show('ending');
    backToStreet();
    hud.pop(T.finale.downAgain, 'big', 'orange');
    hud.pop(`${secs(t)} · +${coins(prize)}`, 'mid', 'cyan');
  };
  /** Возвращаем кота на улицу после концовки. */
  function backToStreet() {
    finale.reset();
    hud.clear();
    hud.hint('');
    rivals.abort();
    car.reset(2.8, PITCH_START, Math.PI);
    traffic.reset(car.pos.x, car.pos.z);
    people.reset(car.pos);
    chase.snap(car);
    trail.reset(car.pos);
    orders.fresh(car.pos);
    replay.drop();
    clock = Math.max(clock, 45);
    show('play');
  }
  ending.onDone = () => {
    backToStreet();
    if (ending.kind === 'free') hud.pop(`+${coins(1500)}`, 'big', 'orange'), hud.pop(T.finale.dawn, 'mid', 'cyan');
  };

  /** Сильный удар: кот вылетает из седла, время на миг замедляется. */
  function fall(p: number, vx: number, vz: number, up = 0) {
    fallYaw = Math.atan2(vx, vz);
    tricks.reset();
    chase.aim(v.copy(car.pos).setY(car.pos.y + 1));
    chase.kick(0.9);
    tumble.start(v.set(vx, up, vz), p);
    replay.mark('fall', () => (up ? T.ride.special : p > 24 ? T.ride.wall : T.ride.lives), p * 5 + up * 16);
    phys.movePlayer(car.pos, car.heading, false);
    hit = 1;
    nearChain = 0;
    cargo.hurt(0.2);
    sound.play('glass');
    fx.burst(60, car.pos.x, car.pos.y + 0.8, car.pos.z, 9, [6, 2.2, 0.4], 0.05);
    fx.burst(30, car.pos.x, car.pos.y + 0.8, car.pos.z, 6, [0.6, 2.4, 3.4], 0.035);
    hud.face('worried', 3);
    radio.on('fall');
    const seer = people.closest(car.pos, 16);
    if (seer) setTimeout(() => state === 'play' && talk.say('fall', seer.x, seer.y, seer.z), 900);
    hud.pop(T.ride.thrown, 'big', 'red');
    if (orders.current) hud.pop(T.ride.parcel(Math.round(orders.intact * 100)), 'mid', 'orange');
  }
  /** Возвращаем кота на ближайшую полосу лицом к маршруту. */
  function getUp() {
    const p = tumble.pos;
    replay.drop();
    tumble.stop();
    let { x, z } = p;
    const ax = toAxis(x, PITCH), az = toAxis(z, PITCH), goal = orders.route[0] ?? [0, 0];
    let yaw = car.heading;
    if (Math.max(Math.abs(x), Math.abs(z)) > 72 || city.map.blocked(x, z, 0.5, 1.2)) {
      const alongZ = Math.abs(ax) < Math.abs(az);
      const dir = Math.sign(alongZ ? goal[1] - z : goal[0] - x) || 1;
      if (alongZ) (x = clamp(x - ax, -336, 336) - dir * 4.6), (yaw = dir > 0 ? 0 : Math.PI);
      else (z = clamp(z - az, -336, 336) + dir * 4.6), (yaw = (dir * Math.PI) / 2);
      // Не ставим кота внутрь машины или опоры.
      for (let k = 0; k < 12; k++) {
        if (![...traffic.cars, ...trams.segs].some((c) => Math.hypot(c.x - x, c.z - z) < c.hl + 2.2) && !city.map.blocked(x, z, 0.5, 1.2)) break;
        if (alongZ) z -= dir * 5;
        else x -= dir * 5;
      }
    }
    car.reset(x, z, yaw, car.boost);
    chase.snap(car);
    trail.reset(car.pos);
    grace = 2;
    hit = 1;
    fx.burst(50, x, 1, z, 5, [0.4, 4, 5], 0.05);
    sound.play('turbo');
  }
  weather.onChange = (k) => {
    if (state !== 'play') return;
    hud.pop(T.weather[k].news, 'small', 'cyan');
    if (k === 'storm' || k === 'fog') radio.on(k);
  };
  weather.onBolt = (delay) => {
    sound.play('thunder', delay);
    if (state === 'play' && !rivals.active && !trials.active && !finale.on) drones.zap();
  };
  traffic.onCrash = (p, x, y, z) => {
    const d = Math.hypot(x - car.pos.x, z - car.pos.z);
    if (d > 70) return;
    sound.play('crash', clamp((p / 16) * (1 - d / 80), 0.12, 0.9));
    fx.burst(Math.min(34, 6 + p * 2), x, y, z, 3 + p * 0.3, [6, 2.4, 0.5]);
    if (d < 14) chase.kick(clamp(p / 60, 0, 0.3));
  };
  traffic.onScrape = (x, y, z) => fx.burst(2, x, y, z, 4.5, [6, 2.6, 0.6], 0.032);
  traffic.onHonk = (c) => sound.play('honk', clamp(1.2 - Math.hypot(c.x - car.pos.x, c.z - car.pos.z) / 20, 0.2, 1));

  const v = new THREE.Vector3(), right = new THREE.Vector3();
  function spray(k: number) {
    const s = Math.sin(car.heading), c = Math.cos(car.heading), side = (Math.random() - 0.5) * 2;
    fx.emit(car.pos.x - s * 0.75, car.pos.y + 0.08, car.pos.z - c * 0.75, car.vel.x * 0.35 - c * side * 1.6 * k, (0.8 + Math.random() * 1.6) * k, car.vel.z * 0.35 + s * side * 1.6 * k, 0.16, 0.19, 0.26, 0.4 + Math.random() * 0.3, 0.1 + Math.random() * 0.12, 5);
  }

  function place(at: [number, number, number] = [2.8, PITCH_START, Math.PI]) {
    if (tumble.active) tumble.stop();
    grace = 0;
    tricks.reset();
    props.reset();
    drones.reset();
    hud.race(null);
    car.reset(...at);
    traffic.reset(car.pos.x, car.pos.z);
    people.reset(car.pos);
    chase.snap(car);
    trail.reset(car.pos);
    orders.reset(car.pos);
    story.reset();
    rivals.pace = mode === 'daily' ? 1 : { friend: 2.2, rival: 0.6 }[story.flags.boris] ?? 1;
    rivals.reset();
    guards.reset();
    jams.reset();
    trials.reset();
    talk.reset();
    strays.reset();
    vision.reset();
    doorstep.reset();
    finale.reset();
    traffic.share = 1;
    replay.reset();
  }
  let syncLook = () => {}, settingsFrom: 'menu' | 'pause' = 'menu';
  /** Смена стоит на паузе: сама пауза или настройки, открытые из неё. */
  const halted = () => state === 'pause' || (state === 'settings' && settingsFrom === 'pause');
  const show = (s: State) => {
    state = s;
    input.capture = s === 'ending' || s === 'play' || s === 'talk' || s === 'photo' || s === 'replay';
    $('menu').hidden = s !== 'menu';
    $('garage').hidden = s !== 'garage';
    $('daily').hidden = s !== 'daily';
    $('pause').hidden = s !== 'pause';
    $('settings').hidden = s !== 'settings';
    $('over').hidden = s !== 'over';
    $('photo').hidden = s !== 'photo';
    $('film').hidden = s !== 'replay';
    $('ending').hidden = s !== 'ending';
    $('touch').hidden = s !== 'play';
    $('quit').textContent = lesson.on ? T.start.skip : T.start.quit;
    // На паузе голос замирает на полуслове, после смены замолкает.
    if (s === 'play' || s === 'talk' || s === 'photo' || halted()) sound.voice.hold(s === 'photo' || halted());
    else sound.voice.stop();
    if (s === 'replay') doorstep.group.visible = false;
    if (s !== 'play') touch.release(), input.clear();
    if (s === 'menu' || s === 'garage') syncLook();
    orders.group.visible = s !== 'replay' && s !== 'photo';
    $('hud').classList.toggle('on', s === 'play');
    portal.playing(s === 'play' || s === 'talk');
    (document.activeElement as HTMLElement | null)?.blur();
  };
  const bestText = () => {
    const b = save.best;
    $('race-ghost').hidden = !ghost.best;
    $('best').textContent = [b ? T.over.best(coins(b)) : '', save.bank ? T.over.bank(coins(save.bank)) : ''].filter(Boolean).join(' · ');
  };
  function startShift(m: Mode = 'free', teach = m === 'free' && !save.taught && !save.best) {
    mode = m;
    sound.start();
    sound.play('ui');
    touch.immerse();
    clock = SHIFT;
    cash = shown = hit = nearChain = 0;
    seen.clear();
    zoneT = 0;
    Object.assign(stat, { drift: 0, near: 0, air: 0, top: 0, tricks: 0 });
    const day = m === 'daily' ? daily.now : null, foe = day ? (daily.foe?.run ?? null) : m === 'ghost' ? ghost.best : null;
    const seed = day?.seed ?? foe?.seed ?? (Date.now() % 1e6) + 1, n = day?.shift ?? foe?.shift ?? save.shifts++;
    // Заезд дня честный: у всех одинаковые скутер, погода и условия.
    garage.stock = story.off = strays.off = !!day;
    finale.off = teach || m !== 'free';
    jams.off = teach || m !== 'free';
    rivals.daily = day?.seed ?? 0;
    crew.off = guards.off = trials.off = teach || !!day;
    crew.reset();
    crew.apply();
    weather.begin(n, day?.seed);
    orders.seed(seed);
    lesson.stop();
    ghost.start(foe, seed, n);
    hud.quiet = radio.quiet = teach;
    radio.reset();
    ghost.skip = teach || !!day;
    hud.versus(null);
    place(teach ? LESSON_START : day?.start);
    if (teach) lesson.start();
    show('play');
    hud.face('wink', 2.5);
    if (teach) return hud.hint('');
    radio.on('start');
    hud.pop(day ? T.start.daily : foe ? T.start.ghost : T.start.free, 'big', foe ? 'cyan' : 'orange');
    hud.hint(day ? (daily.foe ? T.start.chase(daily.rival, coins(daily.foe.run.sum)) : T.start.same) : foe ? T.start.record(coins(foe.sum)) : save.taught || save.shifts > 2 ? '' : T.start.follow);
  }
  /** Урок окончен: часы пошли, вокруг обычные заказы. */
  lesson.onDone = () => {
    save.taught = true;
    persist();
    hud.quiet = radio.quiet = false;
    clock = SHIFT;
    orders.fresh(car.pos);
    hud.pop(T.start.hired, 'big', 'orange');
    hud.hint(T.start.clock);
  };
  /** Пауза во время урока предлагает пропустить его, а не закончить смену. */
  const quit = () => {
    if (!lesson.on) return endShift();
    save.taught = true;
    persist();
    startShift();
  };
  function endShift() {
    if (tumble.active) getUp();
    vision.reset();
    replay.drop();
    $('highlights').hidden = !replay.clips.length;
    show('over');
    sound.play('fail');
    const sum = Math.round(cash), rec = sum > save.best;
    worked = true;
    if (PORTAL) ($('double').hidden = !sum), ($('double').textContent = T.page.double);
    if (rec && sum) portal.cheer();
    if (rec) save.best = sum;
    save.bank += sum;
    const lead = ghost.delta;
    ghost.finish(sum);
    persist();
    const top = mode === 'daily' && daily.finish(ghost.record(sum));
    $('rank-cap').textContent = mode === 'daily' ? (top && daily.place ? T.over.place(daily.place, daily.riders) : T.over.daily(coins(daily.best))) : rec && sum ? T.over.record : T.over.done;
    $('again').textContent = mode === 'daily' ? T.over.again : T.over.another;
    $('over-daily').textContent = mode === 'daily' ? T.over.board : T.over.dailyRun;
    $('rank').textContent = T.over.ranks[sum >= 1800 ? 3 : sum >= 900 ? 2 : sum >= 350 ? 1 : 0];
    const rows: [string, string, string?][] = [[T.over.earned, coins(sum), 'sum'], [T.over.delivered, num(orders.done)], [T.over.drift, num(stat.drift)], [T.over.near, num(stat.near)], [T.over.tricks, num(stat.tricks)], [T.over.top, T.unit.kmh(num(stat.top * 3.6))], [T.over.strays, T.of(strays.count, STRAYS)]];
    if (ghost.racing) rows.splice(1, 0, [T.over.ghost, diff(lead)]);
    $('stats').replaceChildren(...rows.map(([a, b, k]) => {
      const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      if (k) d.className = k;
      dt.textContent = a;
      dd.textContent = b;
      d.append(dt, dd);
      return d;
    }));
    bestText();
  }
  const sync = new Sync();
  sync.idle = () => state === 'menu' || (state === 'settings' && settingsFrom === 'menu') || state === 'over' || state === 'garage' || state === 'daily';
  sync.onChange = () => {
    garage.apply();
    crew.apply();
    strays.seat();
    bestText();
    if (state === 'garage') garage.render();
  };
  syncLook = () => sync.look();
  void sync.start();
  /** Новая смена после прошлой: между ними портал может показать рекламу. Перед самой первой её нет. */
  let worked = false;
  const nextShift = async (m: Mode = 'free', teach?: boolean) => {
    if (portal.busy) return;
    if (worked) await portal.pause(hush);
    worked = false;
    startShift(m, teach);
  };
  /** Заработок смены ещё раз: награда за рекламу, один раз за смену. */
  const double = async () => {
    const sum = Math.round(cash);
    if (portal.busy || $('double').hidden) return;
    if (!(await portal.reward(hush))) return void ($('double').textContent = T.over.noAd);
    $('double').hidden = true;
    save.bank += sum;
    persist();
    sound.play('deliver');
    $('stats').querySelector('.sum dd')!.textContent = coins(sum * 2);
    bestText();
  };
  if (PORTAL) $('double').onclick = double;
  $('start').onclick = () => nextShift();
  $('again').onclick = () => (mode === 'daily' ? openDaily(true) : nextShift());
  $('race-ghost').onclick = () => nextShift('ghost');
  /** Экран заезда дня; go — сразу ехать ещё раз против нового соперника. */
  const openDaily = (go = false) => {
    if (go && !daily.stale) return void nextShift('daily');
    daily.open();
    show('daily');
  };
  $('to-daily').onclick = $('over-daily').onclick = () => openDaily();
  $('daily-go').onclick = () => nextShift('daily');
  $('daily-back').onclick = () => (bestText(), show('menu'));
  const openGarage = () => ((garage.stock = strays.off = crew.off = false), crew.apply(), garage.render(), garage.open(), show('garage'));
  for (const b of document.querySelectorAll<HTMLElement>('#g-tabs button')) b.onclick = () => (sound.play('ui'), garage.open(b.dataset.tab));
  $('to-garage').onclick = $('over-garage').onclick = openGarage;
  $('garage-back').onclick = () => (bestText(), show('menu'));
  $('resume').onclick = () => (sound.start(), touch.immerse(), show('play'));
  $('quit').onclick = quit;
  $('learn').onclick = () => nextShift('free', true);
  const openPhoto = () => {
    if (PORTAL) return;
    photoFrom = state === 'replay' ? 'replay' : 'play';
    show('photo');
    photo.open();
  };
  photo.onClose = () => (photo.close(), show(photoFrom));
  $('to-photo').onclick = openPhoto;
  $('highlights').onclick = () => {
    show('replay');
    replay.start();
    trail.reset(car.pos);
  };
  replay.onTitle = (t, i, n) => {
    $('film-title').textContent = t;
    $('film-n').textContent = n > 1 ? T.over.clipOf(i, n) : T.over.clip;
    trail.reset(car.pos);
  };
  // Ролик из повтора: момент играет ещё раз в вертикальном кадре, а потом его можно сохранить или отправить.
  const reel = new Reel(pipe, () => sound.stream);
  // Портал держит игру в чужой рамке: файлы оттуда сохраняются не везде, поэтому фото и ролики там убраны.
  const reels = Reel.can && !PORTAL;
  $('film-save').hidden = !reels;
  if (PORTAL) $('to-photo').hidden = document.querySelector<HTMLElement>('#film [data-key=KeyV]')!.hidden = true;
  let ready: File | null = null;
  const shootReel = async () => {
    replay.again();
    replay.tall = true;
    trail.reset(car.pos);
    $('film').classList.add('rec');
    const b = await reel.start($('film-title').textContent!, T.photo.sign);
    replay.tall = false;
    $('film').classList.remove('rec');
    if (!b || state !== 'replay') return;
    ready = new File([b], stamped(reel.ext), { type: b.type });
    $('reel-share').hidden = !shareable(ready);
    const v = $<HTMLVideoElement>('reel-video');
    v.src = URL.createObjectURL(b);
    $('reel').hidden = false;
    void v.play().catch(() => {});
  };
  const closeReel = () => {
    const v = $<HTMLVideoElement>('reel-video');
    $('reel').hidden = true;
    ready = null;
    if (!v.src) return;
    v.pause();
    URL.revokeObjectURL(v.src);
    v.removeAttribute('src');
    v.load();
  };
  $('reel-save').onclick = () => ready && void deliver(ready.name, ready);
  $('reel-share').onclick = () => ready && void share(ready);
  $('reel-close').onclick = () => (closeReel(), replay.again(), trail.reset(car.pos));
  const endReplay = () => {
    reel.abort();
    closeReel();
    replay.stop();
    trail.reset(car.pos);
    show('over');
  };
  // На телефоне фокус теряется и сам по себе (панели приложения), там хватает visibilitychange.
  addEventListener('blur', () => state === 'play' && !touch.on && show('pause'));
  // Телефон свернули или повернули вертикально: игра ждёт.
  const upright = matchMedia('(orientation: portrait) and (max-width: 600px)');
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'play') show('pause');
    if (document.hidden) reel.abort();
    if (state === 'talk') sound.voice.hold(document.hidden);
  });
  $('tall').onclick = () => document.body.classList.add('tall');
  upright.addEventListener('change', () => upright.matches && touch.on && state === 'play' && show('pause'));

  /** Настройки открываются из меню и из паузы и возвращают туда же. Смена в это время стоит. */
  const openSettings = () => {
    settingsFrom = state === 'pause' ? 'pause' : 'menu';
    adult(false);
    applySettings();
    show('settings');
  };
  /** Назад: сначала закрывается вопрос про возраст, потом сам экран. */
  const closeSettings = () => (PORTAL || $('set-adult').hidden ? show(settingsFrom) : adult(false));
  /** Вопрос перед матом вместо списка настроек. */
  const adult = (ask: boolean) => {
    if (PORTAL) return;
    const was = !$('set-adult').hidden;
    $('set-adult').hidden = !ask;
    $('set-list').hidden = ask;
    $('settings').scrollTop = 0;
    if (ask) $('adult-no').focus();
    else if (was) $('set-talk').querySelector<HTMLElement>('[aria-pressed=true]')?.focus();
  };
  const setTalk = (v: typeof save.talk) => {
    save.talk = v;
    persist();
    talk.hush();
    applySettings();
    adult(false);
  };
  /** Ряд кнопок одной настройки. */
  const choice = <K extends keyof typeof SETTINGS>(k: K, name: (v: (typeof save)[K]) => string, pick: (v: (typeof save)[K]) => void) => {
    const all = SETTINGS[k].map((v: (typeof save)[K]) => {
      const b = document.createElement('button');
      if (k === 'lang') b.lang = v;
      b.disabled = v === 'raw' && !ADULT;
      b.onclick = () => (sound.play('ui'), pick(v));
      return [v, b] as const;
    });
    $(`set-${k}`).replaceChildren(...all.map(([, b]) => b));
    return () => all.forEach(([v, b]) => ((b.textContent = name(v)), b.setAttribute('aria-pressed', String(save[k] === v))));
  };
  /** Новый язык сразу во всей игре. Смена на паузе и прогресс остаются как были. */
  const setLang = (l: typeof save.lang) => {
    save.lang = l;
    persist();
    speak(l);
    sound.voice.stop(); // недосказанное было на прежнем языке
    for (const m of [hud, lesson, radio, photo]) m.relabel();
    talk.hush();
    sync.draw();
    bestText();
    applyGfx();
  };
  const rows = [
    choice('lang', (v) => LANGS[v], setLang),
    choice('pad', (v) => T.set.pad[v], (v) => ((save.pad = v), persist(), applyPad())),
    choice('gfx', (v) => T.set.gfx[v], (v) => ((save.gfx = v), persist(), applyGfx())),
    choice('sound', (v) => T.set.sound[v], (v) => ((save.sound = v), persist(), applySound())),
    choice('radio', radioName, (v) => ((save.radio = v), persist(), applySettings())),
    ...(PORTAL ? [] : [choice('talk', (v) => T.set.talk[v], (v) => (v === 'raw' && save.talk !== 'raw' ? adult(true) : setTalk(v)))]),
  ];
  const applySettings = () => rows.forEach((f) => f());
  const applyPad = () => ((touch.pads = save.pad === 'buttons'), lesson.relabel(), applySettings());
  /** Портал выключил звук своей кнопкой: она главнее настройки в игре. */
  let gag = false;
  /** Музыка в меню. Браузер разрешает звук только после первого касания, поэтому пробуем сразу и ещё раз на каждом нажатии, пока не заиграет. */
  const WAKE = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;
  const wake = () => {
    sound.start();
    if (sound.awake) for (const n of WAKE) removeEventListener(n, wake, true);
  };
  /** Тихо не по воле игрока: показываем в меню кнопку, иначе тишину примут за поломку. */
  const offerMusic = () => ($('unmute').hidden = sound.awake || save.sound === 'off' || save.radio === 'off');
  for (const n of WAKE) addEventListener(n, wake, true);
  const applySound = () => ((sound.muted = save.sound === 'off' || gag), applySettings());
  $('to-settings').onclick = $('pause-settings').onclick = openSettings;
  $('settings-back').onclick = closeSettings;
  if (!PORTAL) $('adult-no').onclick = () => adult(false), $('adult-yes').onclick = () => setTalk('raw');

  /** Графика: сама, полная или лёгкая. */
  const applyGfx = (slow = false) => {
    const light = save.gfx === 'light' || (save.gfx === 'auto' && (touch.on || slow));
    if (pipe.quality !== (light ? 'light' : 'high')) pipe.quality = light ? 'light' : 'high';
    people.crowd(light ? 0.5 : 1);
    $('set-gfx-now').textContent = save.gfx === 'auto' ? T.set.now[pipe.quality] : '';
    applySettings();
  };
  pipe.onSlow = () => save.gfx === 'auto' && pipe.quality === 'high' && applyGfx(true);
  applyGfx();
  applySound();
  portal.quiet((on) => ((gag = on), applySound()));
  applyPad();
  touch.onChange = () => applyGfx();

  /** Упёрся в стену и газует на месте: скутер за это время не сдвинулся и на метр. */
  const jammed = { x: 0, z: 0, t: 0 };
  let back = false;
  function gears(dt: number, hold: boolean) {
    const j = jammed, was = j.t, v = car.forward;
    back = v < (back ? 3 : 0.8);
    if (hold || tumble.active || !car.grounded || Math.hypot(car.pos.x - j.x, car.pos.z - j.z) > 1) (j.x = car.pos.x), (j.z = car.pos.z), (j.t = 0);
    else if (input.throttle) j.t += dt;
    if (j.t > 0.9 && was <= 0.9) hud.hint(T.tips.back);
    touch.gear(back, j.t > 0.9);
  }
  function nearMiss(dt: number) {
    nearT -= dt;
    if (nearT <= 0) nearChain = 0;
    for (const c of traffic.near(car.pos, 7)) {
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = car.pos.x - c.x, dz = car.pos.z - c.z, f = Math.abs(dx * s + dz * k), l = Math.abs(dx * k - dz * s);
      const rel = Math.hypot(car.vel.x - c.vx, car.vel.z - c.vz);
      if (f < c.hl && l > c.hw + 0.55 && l < c.hw + 1.75 && rel > 9 && car.speed > 13 && time - c.passed > 3) {
        c.passed = time;
        nearT = 4;
        nearChain++;
        stat.near++;
        trials.miss();
        styleAdd(18 * nearChain * perk('old'));
        if (nearChain === 4) radio.on('near');
        if (nearChain > 2) {
          const n = nearChain;
          replay.mark('near', () => T.ride.nearRow(n), n * 24);
        }
        car.boost = Math.min(1, car.boost + 0.07);
        sound.play('near');
        hud.pop(nearChain > 1 ? `${T.ride.near} ×${nearChain}` : T.ride.near, nearChain > 2 ? 'mid' : 'small', 'cyan');
      }
    }
  }

  let taught = false;
  const orderEvents = {
    pickup(o: Offer) {
      sound.play('pickup');
      hud.pop(T.order.board, 'big', 'magenta');
      clients.pickup(o);
      hud.face('angry', 1.5);
      if (!lesson.on) G.addTime(5);
      // Со второго заказа корпорация замечает курьера.
      if (orders.done > 0 && drones.heat < 1 + orders.done * 0.4) drones.alert(1);
      cargo.start();
      story.pickup(o);
    },
    deliver(r: Result) {
      sound.play(r.mood === 'angry' ? 'grump' : 'deliver');
      cash += Math.round(r.total * story.share * strays.bonus);
      if (lesson.on) taught = true;
      if (!taught) G.addTime(r.bonus);
      const sum = `+${coins(r.total * story.share * strays.bonus)}`;
      if (r.mood === 'angry') {
        hud.pop(T.order.half, 'big', 'red');
        hud.pop(sum, 'mid', 'orange');
        hud.face('worried', 2);
        return;
      }
      hud.pop(r.mood === 'calm' ? T.order.purred : r.ratio > 0.5 ? T.order.fast : r.ratio > 0.22 ? T.order.done : r.ratio > 0 ? T.order.justInTime : T.order.lateDone, 'big', r.mood === 'calm' ? 'magenta' : 'orange');
      hud.pop(r.mood === 'calm' ? T.order.saved(sum) : T.order.tip(sum, coins(r.tip)), 'mid', 'cyan');
      if (r.mood === 'calm') replay.mark('purr', () => T.order.clipPurr, 85);
      // После сюжетного заказа сразу начнётся разговор, ведущий уступает.
      if (r.offer.story === undefined) r.mood === 'calm' ? radio.on('purr', true) : r.ratio > 0.5 && radio.on('fast', true);
      // Слова клиента ещё на экране, стирать их незачем.
      if (orders.done === 1) hud.hint(T.tips.drift);
      else if (r.offer.story !== undefined) hud.hint('');
      hud.face('happy', 2.6);
      happyT = 2.4;
      fx.burst(50, car.pos.x, car.pos.y + 1.2, car.pos.z, 6, [0.4, 4, 5], 0.06);
      fx.burst(40, car.pos.x, car.pos.y + 1.2, car.pos.z, 6, [5, 1.6, 0.3], 0.06);
      if (r.ratio > 0.3) replay.mark('deliver', () => (r.offer.dest.y ? T.order.clipRoof : T.order.clipFast), 30 + r.total * 0.08);
      story.deliver(r.offer);
      if (taught) (taught = false), lesson.delivered();
    },
    late(o: Offer) {
      sound.play('grump');
      hud.pop(T.hud.late, 'mid', 'red');
      if (o.story === undefined) clients.say(o, 'late');
      else hud.hint(T.order.hurry);
      radio.on('late', true);
      hud.face('worried', 1.6);
    },
    fail(o: Offer) {
      sound.play('fail');
      hud.pop(T.order.cold, 'big', 'red');
      clients.say(o, 'cold');
      radio.on('cold', true);
      hud.face('worried', 2);
    },
  };

  /** Повтор занят записью ролика или показывает готовый. */
  const held = () => reel.phase !== 'off' || !$('reel').hidden;
  function step(real: number) {
    // Первые мгновения падения идут в замедлении.
    const dt = state === 'photo' ? 0 : state === 'replay' ? real * replay.rate : state === 'play' && finale.on ? real * finale.rate * (tumble.active && tumble.t < 0.35 ? 0.3 : 1) : tumble.active && !halted() ? real * (tumble.t < 0.35 ? 0.3 : 1) : real;
    grace -= dt;
    time += dt;
    input.tick(dt);
    shared.uTime.value = time;
    if (input.hit('KeyM')) (save.sound = save.sound === 'on' ? 'off' : 'on'), persist(), applySound();
    if (input.hit('KeyT') && (state === 'play' || state === 'pause' || state === 'settings')) radio.next(), applySettings(), state === 'play' && hud.pop(radio.label, 'small', 'cyan');
    if (input.hit('Escape') || input.hit('KeyP')) {
      if (state === 'play') show('pause');
      else if (state === 'pause') show('play');
      else if (state === 'settings') closeSettings();
      else if (state === 'garage' || state === 'daily') bestText(), show('menu');
      else if (state === 'photo') photo.onClose();
      else if (state === 'replay') $('reel').hidden ? endReplay() : $('reel-close').click();
    } else if (input.hit('KeyV')) {
      if (state === 'play' || (state === 'replay' && !held())) openPhoto();
      else if (state === 'photo') photo.onClose();
    }
    if ((input.hit('Enter') || input.hit('Space')) && (state === 'menu' || state === 'over') && !(document.activeElement instanceof HTMLButtonElement)) void nextShift(state === 'over' && mode === 'daily' ? 'daily' : 'free');
    const play = state === 'play', paused = halted(), still = paused || state === 'talk' || state === 'photo', frozen = still || state === 'replay';
    if (state === 'talk') orders.updateParcel(dt, car.pos);
    if (state === 'replay' && !held() && input.hit('KeyR') && reels) void shootReel();
    // Пока пишем ролик, момент не пропустить; на заставке и у готового ролика повтор ждёт.
    if (state === 'replay' && reel.phase === 'roll') replay.update(dt) || reel.card();
    else if (state === 'replay' && !held() && (!replay.update(dt) || input.hit('Enter') || input.hit('Space')) && !replay.next()) endReplay();
    story.update(real, time);
    weather.see = vision.k;
    if (!frozen) weather.update(dt, play);
    if (!frozen) {
      const grid = rivals.state === 'grid' || trials.state === 'grid', near = [...traffic.near(car.pos), ...rivals.near, ...guards.near, ...trams.near(car.pos), ...jams.near];
      if (tumble.active) car.pos.set(tumble.pos.x, 0, tumble.pos.z), car.vel.set(0, 0, 0), (car.speed = 0), (car.boosting = car.drifting = car.braking = false);
      else if (play) car.update(dt, grid ? { throttle: 0, brake: 0, steer: 0, drift: false, boost: false } : input, near);
      else if (state === 'over') car.update(dt, { throttle: 0, brake: 1, steer: 0, drift: false, boost: false }, near);
      if (play) gears(dt, grid);
      const focus = state === 'ending' ? ending.focus : car.pos;
      traffic.update(dt, focus, car.vel);
      trams.update(dt, car.pos, tumble.active);
      barges.group.visible = !finale.on && state !== 'ending';
      barges.update(dt, time, car.pos);
      phys.movePlayer(car.pos, car.heading, !tumble.active);
      phys.step(dt);
      traffic.settle();
      props.hits(time, car.speed, (x, y, z, kind) => {
        sound.play('thud', clamp(car.speed / 26, 0.2, 1));
        fx.burst(8, x, y, z, 3 + car.speed * 0.12, kind === 'carton' ? [0.5, 0.32, 0.16] : [4, 1.6, 0.3], 0.035);
        chase.kick(kind === 'crate' || kind === 'barrel' ? 0.14 : 0.05);
        if (kind !== 'carton' && kind !== 'cone') car.vel.multiplyScalar(0.95);
        if (play) styleAdd(4), guards.bother(kind === 'carton' ? 0.02 : 0.05);
      });
      props.sync();
      if (tumble.active) {
        tumble.update(dt);
        const b = tumble.bikePos;
        if (b && b.y < 0.7 && tumble.bikeSpeed > 3 && Math.random() < 0.7) fx.burst(2, b.x, 0.1, b.z, 4, [6, 2.4, 0.5], 0.032);
        if (tumble.t > 2.7 || (tumble.t > 1.6 && tumble.speed < 0.35)) getUp();
      }
      people.update(dt, time, focus, car.speed);
      marks.update(time);
    }
    if (play) {
      // Во время гонки часы смены стоят.
      if (!rivals.active && !finale.on && !lesson.on && !trials.active) clock -= dt;
      // На уроке кот не вылетает из седла.
      if (lesson.on) grace = 1;
      lesson.update(dt);
      stat.top = Math.max(stat.top, car.speed);
      nearMiss(dt);
      if (!lesson.on) district(dt);
      orders.update(dt, time, car.pos, orderEvents);
      if (story.end) {
        const end = story.end;
        story.end = null;
        if (end === 'free') finale.start();
        else return ending.start('corp', story.flags), show('ending');
      }
      if (!lesson.on) finale.update(dt, real);
      if (state !== 'play') return input.endFrame();
      if (!lesson.on) vision.update(dt);
      strays.scan = vision.on;
      car.tune.grip = garage.grip * (crew.has('zurek') ? Math.max(1, weather.grip) : weather.grip);
      crew.update(dt);
      drones.sight = weather.kind === 'fog' ? 7.5 : 12;
      if (!lesson.on && !finale.on && !trials.active) rivals.update(dt);
      guards.dark = vision.on;
      guards.fog = weather.kind === 'fog';
      guards.calm = story.peace || trials.active;
      rivals.hold = guards.active || trials.active;
      trials.busy = rivals.active || rivals.raiding || guards.active || finale.on;
      if (finale.on) trials.abort();
      if (!lesson.on) trials.update(dt);
      if (!lesson.on && !finale.on && !rivals.active && !guards.calm) guards.update(dt);
      else if (guards.active) guards.reset();
      guards.sweep(dt);
      if (rivals.active || trials.active || finale.on || lesson.on) jams.active && jams.clear();
      else jams.update(dt);
      hud.closed = jams.line;
      cargo.update(dt);
      story.calm = Math.max(0, story.calm - dt);
      drones.off = story.peace;
      if (drones.off && drones.heat) drones.reset();
      if (story.heat) drones.alert(story.heat), (story.heat = 0);
      if (finale.on) void 0; // луч и прицел сейчас у финала
      else if (!rivals.active && !trials.active && !lesson.on) drones.update(dt);
      else if (drones.heat) drones.reset();
      hud.marks = [
        ...drones.spots,
        ...rivals.list.filter((c) => c.on).map((c) => ({ x: c.x, z: c.z, c: rivals.gang.color, r: 9 })),
        ...guards.list.filter((c) => c.on && !c.body).map((c, i) => ({ x: c.x, z: c.z, c: Math.sin(time * 13 + i) > 0 ? '#ff2d3f' : '#3f7bff', r: 10 })),
        ...(finale.on ? [{ x: finale.boss.obj.position.x, z: finale.boss.obj.position.z, c: '#ff2d3f', r: 15, edge: true }] : finale.mark ? [{ x: finale.mark.x, z: finale.mark.z, c: '#ff2d3f', r: 12, edge: true }] : []),
        ...trials.spots,
        ...(rivals.spot && !rivals.active && !trials.active && !finale.on && !orders.current && !lesson.on ? [{ x: rivals.spot.x, z: rivals.spot.z, c: rivals.gang.color, r: 12, edge: true }] : []),
      ];
      if (!lesson.on && !finale.on) strays.update(dt, time);
      ghost.update(dt, car.lean);
      if (ghost.racing) hud.versus(ghost.delta);
      car.jam = damp(car.jam, drones.slow > 0 ? 1 : 0, 9, dt);
      hud.heat(Math.max(drones.chasing, Math.round(drones.heat)));
      if (drones.chasing > 0 !== hunted) (hunted = !hunted), !finale.on && radio.on(hunted ? 'chase' : 'clear');
      if (strays.count > kittens) radio.on('cat');
      kittens = strays.count;
      if (clock < 10 && Math.ceil(clock) !== lastTick) (lastTick = Math.ceil(clock)), sound.play('tick');
      if (clock <= 0) endShift();
    }
    shown = damp(shown, cash, 7, dt);
    hit = damp(hit, 0, 4.5, dt);
    if (play || state === 'talk') doorstep.update(dt, time);
    if (state === 'replay') trams.sync();
    happyT -= dt;
    boostK = damp(boostK, car.boosting ? 1 : 0, 7, dt);
    const spd = clamp(car.speed / 47);

    // Кот и скутер. В повторе позу уже поставила запись.
    const film = state === 'replay' || (state === 'photo' && photoFrom === 'replay'), down = film ? replay.shot.fallen : tumble.active;
    if (film) boostK = replay.shot.boost;
    else {
      rig.position.copy(car.pos);
      rig.rotation.set(0, car.heading, 0);
      tilt.rotation.set(car.pitch, 0, car.lean + Math.sin(time * 24) * car.wobble * 0.22);
      const tk = play && !tumble.active ? tricks.update(dt, input, !car.grounded && car.air > 0.1) : null;
      if (tk) sound.play('near'), hud.pop(T.tricks[tk], 'small', 'cyan');
      // Сальто вокруг центра масс, а не вокруг колёс.
      if (!tumble.active) {
        tilt.rotation.x += tricks.pitch;
        tilt.rotation.y = tricks.yaw;
        tilt.position.set(0, 0.75 - 0.75 * Math.cos(tricks.pitch), -0.75 * Math.sin(tricks.pitch));
      }
    }
    pcat.update(still ? 0 : dt, { speed: car.speed, steer: car.steer, brake: car.braking || state === 'over', boost: boostK });
    const mood = film ? (photo.mood ?? replay.shot.mood) : photo.mood ? photo.mood : happyT > 0 || state === 'over' || state === 'talk' || state === 'ending' ? 'happy' : tricks.active ? 'angry' : tumble.active || hit > 0.25 || !car.grounded ? 'shock' : car.boosting || car.drifting ? 'angry' : 'smirk';
    cat.setMood(mood);
    if (play) hud.face(mood === 'shock' ? 'worried' : mood === 'angry' ? 'angry' : mood === 'happy' ? 'happy' : 'smirk');
    cat.update(dt, time, { steer: car.steer, speed: car.speed, boost: boostK, air: !car.grounded, fallen: down, look: play || state === 'photo' || film ? (input.lookBack ? 1.1 : 0) : Math.sin(time * 0.5) * 0.35 });

    // Брызги, искры, шлейф.
    if (!still && !down && car.grounded && car.speed > 8) {
      if (Math.random() < car.speed / 40) spray(0.55 + spd * 0.5);
      if (car.drifting) {
        for (let i = 0; i < 3; i++) spray(1.25);
        if (Math.random() < 0.6) fx.burst(1, car.pos.x - Math.sin(car.heading) * 0.7, car.pos.y + 0.06, car.pos.z - Math.cos(car.heading) * 0.7, 3.4, [5, 1.7, 0.3], 0.035);
      }
    }
    tilt.updateWorldMatrix(true, false);
    v.copy(pcat.tailLight).applyMatrix4(tilt.matrixWorld);
    right.set(-Math.cos(car.heading), 0, Math.sin(car.heading));
    trail.tint.copy(pcat.seamCol).multiplyScalar(2.2);
    trail.update(dt, v, right, clamp((car.speed - 9) / 26) * (car.drifting ? 1.2 : 0.75) + boostK * 0.7, boostK);
    fx.update(still ? 0 : dt, pipe.renderer.domElement.height * 0.9);

    if (state === 'menu' || (state === 'settings' && !paused) || state === 'over' || state === 'garage' || state === 'daily' || state === 'talk') cinematic(dt);
    else if (state === 'ending') finale.drift(dt), ending.update(real);
    else if (finale.phase === 'jump') finale.view(real);
    else if (state === 'photo') photo.update(real);
    else if (state === 'replay') void 0; // камеру уже поставил режиссёр повтора
    else if (tumble.active) chase.crash(real, time, tumble.pos, fallYaw, tumble.t);
    else chase.update(dt, time, car, input.lookBack);
    streetLight();

    const gu = city.ground.material.uniforms;
    gu.uPlayer.value.set(car.pos.x, car.pos.y, car.pos.z, tumble.active ? 0 : clamp(1 - car.pos.y * 0.3));
    gu.uHead.value.set(Math.sin(car.heading), Math.cos(car.heading));
    gu.uBoost.value = boostK;
    // Свет под днищем: по яркости как у штатного оранжевого.
    gu.uGlow.value.copy(pcat.glowCol).multiplyScalar(1.05 / Math.max(pcat.glowCol.r, pcat.glowCol.g, pcat.glowCol.b, 0.2));
    const lu = pipe.lens.uniforms;
    lu.uTime.value = time % 100;
    lu.uSpeed.value = play ? spd * spd : state === 'photo' ? photo.blur * 2.2 : film ? spd * spd * 0.3 : 0;
    lu.uBoost.value = state === 'photo' ? photo.blur * 0.5 : boostK;
    lu.uHit.value = state === 'photo' ? 0 : hit * 0.8;
    lu.uNight.value = play || paused || (state === 'photo' && photoFrom === 'play') ? vision.k : 0;
    lu.uScan.value = vision.scan;

    const lounge = state === 'menu' || state === 'garage' || state === 'daily' || (state === 'settings' && !paused);
    radio.update(real, zone, finale.on ? 0.8 : Math.max(guards.active ? 0.7 : 0, drones.chasing ? 0.5 + drones.heat * 0.12 : 0, rivals.active || trials.active ? 0.55 : 0, play && clock < 10 ? 0.5 : 0), finale.on, play, lounge);
    sound.update({ speed: car.speed, throttle: play ? input.throttle : 0, boost: car.boosting, slip: car.slip, drift: car.drifting, active: play || state === 'replay', lounge });
    if (play) talk.update(dt);
    if (play) hud.update(dt, time, { clock, cash: shown, speed: car.speed, boost: car.boost, boosting: car.boosting, pos: car.pos, heading: car.heading, cam: camera, cars: traffic.cars }, orders);
    if (state === 'play') replay.record(dt, Object.assign(now, { speed: car.speed, steer: car.steer, boost: boostK, grounded: car.grounded, drifting: car.drifting, braking: car.braking, fallen: tumble.active, boosting: car.boosting, mood }));
    input.endFrame();
  }
  const now = {} as Shot;
  let hunted = false, kittens = strays.count;

  let showK = 0, swing = 0;
  /** Киношный облёт кота для меню и итогов. */
  function cinematic(dt: number) {
    showK = damp(showK, state === 'garage' ? 1 : 0, 4, dt);
    const a = car.heading + 0.62 + Math.sin(time * 0.16) * 0.42 + showK * (0.75 + Math.sin(time * 0.23) * 0.6) + swing, d = 2.75 + showK * 0.45, s = Math.sin(a), c = Math.cos(a);
    // Узкий экран: отходим дальше, кот стоит над меню.
    const tall = innerWidth < innerHeight * 0.8, far = tall ? 1.75 : 1;
    camera.position.set(car.pos.x + s * d * far, car.pos.y + 1.12 + Math.sin(time * 0.21) * 0.12, car.pos.z + c * d * far);
    // Рядом остановилась машина: обходим её, а не смотрим из салона.
    if (traffic.covers(camera.position.x, camera.position.y, camera.position.z)) swing += 0.25;
    // Кот стоит правее центра: слева меню.
    const off = innerWidth > innerHeight * 1.25 && state !== 'talk' ? (innerHeight < 520 ? 1.05 : 0.78) : 0;
    camera.up.set(0, 1, 0);
    camera.lookAt(car.pos.x - c * off, car.pos.y + (tall ? (state === 'talk' ? 0.35 : 0.05) : state === 'talk' ? 0.72 : 1.02) - showK * 0.22, car.pos.z + s * off);
    if (Math.abs(camera.fov - 48) > 0.01) (camera.fov = 48), camera.updateProjectionMatrix();
  }

  const cA = new THREE.Color(), cB = new THREE.Color();
  function streetLight() {
    const p = car.pos, w = 0.5 + 0.5 * Math.sin(p.x * 0.031 + p.z * 0.023), q = 0.5 + 0.5 * Math.sin(p.x * 0.019 - p.z * 0.037 + 1.4);
    cA.copy(col(HEX.magenta)).lerp(col(HEX.ember), q);
    cB.copy(col(HEX.cyan)).lerp(col('#4a5cff'), w);
    rimA.color.copy(cA);
    rimB.color.copy(cB);
    // Вспышки от фонарей: свет пульсирует, когда проезжаешь мимо.
    const pulse = 0.65 + 0.5 * Math.cos(((Math.abs(Math.sin(car.heading)) > 0.7 ? p.x : p.z) / 28) * Math.PI * 2 + Math.PI) ** 2;
    const s = Math.sin(car.heading), c = Math.cos(car.heading);
    rimA.position.set(p.x - c * 2.6 - s * 1.6, p.y + 2.5, p.z + s * 2.6 - c * 1.6);
    rimB.position.set(p.x + c * 2.6 - s * 1.2, p.y + 2.0, p.z - s * 2.6 - c * 1.2);
    rimA.intensity = 20 * pulse;
    rimB.intensity = 20 * (1.4 - pulse * 0.6);
    const m = state === 'play' || halted() || (state === 'photo' && photoFrom === 'play') ? -1 : 1;
    key.position.set(p.x + s * 3 * m, p.y + 5, p.z + c * 3 * m);
    key.target.position.copy(p);
  }

  weather.begin(save.shifts);
  place();
  bestText();
  show('menu');
  let last = performance.now();
  const loop = (now: number) => {
    const raw = (now - last) / 1000;
    last = now;
    // Под рекламой портала город не рисуем.
    if (portal.busy) return;
    step(clamp(raw, 0, 0.05));
    pipe.render(raw);
    reel.frame(raw);
    pipe.adapt(raw);
  };
  step(0.016);
  pipe.render(0.016);
  pipe.renderer.setAnimationLoop(loop);
  portal.loaded();
  $('load').classList.add('off');
  // Если браузер уже доверяет сайту, музыка заиграет без нажатия.
  if (!sound.muted) wake();
  setInterval(offerMusic, 400);

  if (import.meta.env.DEV) {
    Object.assign(window, { game: { G, sync, trials, trams, barges, jams, talk, crew, guards, radio, finale, ending, lesson, daily, district: () => zone, vision, doorstep, touch, people, strays, ghost, replay, photo, story, tricks, weather, rivals, save, garage, openGarage, cargo, drones, phys, props, tumble, car, orders, traffic, input, pipe, camera, city, step, startShift, reel, get state() { return state; }, get clock() { return clock; }, set clock(x: number) { clock = x; } } });
  }
}
const PITCH_START = 132;
/** Скорость удара, после которой кот не удержится в седле: около 50 км/ч. */
const WIPE = 14;

boot().catch((e) => {
  console.error(e);
  const l = $('load');
  l.classList.add('err');
  l.querySelectorAll('span').forEach((s) => s.remove());
  l.append(Object.assign(document.createElement('span'), { textContent: T.failed(e instanceof Error ? e.message : String(e)) }));
});
