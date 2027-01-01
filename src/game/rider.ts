import * as THREE from 'three';
import { bake } from '../core/geo';
import { Cat, type Fur } from '../player/cat';
import { Pcat } from '../player/pcat';

/** Чужой курьер: тот же скутер и кот, но склеенный в несколько мешей. */
export class Rider {
  readonly group = new THREE.Group();
  readonly tilt = new THREE.Group();
  readonly pcat: Pcat;
  private cat: Cat;
  constructor(look: string, fur: Fur, brand: [string, string, string] = ['SYNDYKAT', 'YOUR PACKAGE, OUR PRICE', '#d9dde6']) {
    this.pcat = new Pcat(look, brand);
    this.cat = new Cat(fur);
    this.cat.setMood('angry');
    this.cat.update(0.016, 0.4, { steer: 0, speed: 20, boost: 0.6, air: false, look: 0 });
    bake(this.cat.group);
    this.tilt.add(this.pcat.group, this.cat.group);
    this.group.add(this.tilt);
    // Погоня чаще всего за спиной: чего нет в кадре, то не рисуем.
    this.group.traverse((o) => (o.frustumCulled = true));
  }
  setGang(look: string, fur: Fur) {
    this.pcat.setPaint(look);
    this.cat.setFur(fur);
  }
}
