import * as THREE from 'three';

/** Зеркальный рендер города относительно плоскости дороги y = 0. */
export class Reflection {
  readonly target: THREE.WebGLRenderTarget;
  readonly matrix = new THREE.Matrix4();
  private cam = new THREE.PerspectiveCamera();
  private dir = new THREE.Vector3();
  private look = new THREE.Vector3();

  constructor() {
    this.target = new THREE.WebGLRenderTarget(512, 512, {
      type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    });
    this.cam.layers.set(0);
  }

  setSize(w: number, h: number) {
    this.target.setSize(Math.max(2, Math.floor(w)), Math.max(2, Math.floor(h)));
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    camera.updateMatrixWorld();
    const p = camera.position, c = this.cam;
    camera.getWorldDirection(this.dir);
    c.position.set(p.x, -p.y, p.z);
    c.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    c.up.y *= -1;
    c.lookAt(this.look.set(p.x + this.dir.x, -p.y - this.dir.y, p.z + this.dir.z));
    c.near = camera.near;
    c.far = camera.far;
    c.projectionMatrix.copy(camera.projectionMatrix);
    c.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    c.updateMatrixWorld();
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.matrix.multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, c);
    renderer.setRenderTarget(null);
  }
}
