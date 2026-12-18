import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

// Run the scene logic with real geometry and physics, without a WebGL renderer.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = await mkdtemp(join(tmpdir(), 'toybox-test-'));
const url = (path) => pathToFileURL(path).href;
const three = url(join(root, 'vendor/three/three.module.js'));
const cannon = url(join(root, 'vendor/cannon-es.js'));

class Element {
  constructor() {
    this.handlers = {};
    this.dataset = {};
    this.value = '';
    this.checked = false;
    this.classList = { add() {}, remove() {}, toggle() {} };
    this.width = 260;
    this.height = 170;
    this.style = {};
  }
  addEventListener(name, fn) { (this.handlers[name] ??= []).push(fn); }
  emit(name, event = {}) {
    for (const fn of this.handlers[name] ?? []) fn({ target: this, ...event });
  }
  click() { this.emit('click'); }
  appendChild() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 260, height: 170 }; }
  getContext() {
    return new Proxy({}, {
      get: (obj, key) => obj[key] ?? (() => {}),
      set: (obj, key, value) => (obj[key] = value, true),
    });
  }
}

try {
  globalThis.Element = Element;
  await writeFile(join(dir, 'three.mjs'),
    "export * from '" + three + "'; export class WebGLRenderer {" +
    "constructor(){this.domElement=new Element();this.shadowMap={}} " +
    "setSize(){} setPixelRatio(){} render(){} }");
  await writeFile(join(dir, 'orbit.mjs'),
    "import {Vector3} from '" + three + "'; export class OrbitControls {" +
    "constructor(){this.target=new Vector3()} update(){} }");
  for (const file of ['biomes', 'creative', 'main']) {
    let source = await readFile(join(root, 'src', file + '.js'), 'utf8');
    source = source.replaceAll("from 'three'", "from './three.mjs'")
      .replaceAll("from 'cannon-es'", "from '" + cannon + "'")
      .replaceAll("from 'three/addons/controls/OrbitControls.js'", "from './orbit.mjs'")
      .replaceAll("from './biomes.js'", "from './biomes.mjs'")
      .replaceAll("from './creative.js'", "from './creative.mjs'");
    if (file === 'main') source += '\nexport { toys, envPieces, saveScene, loadScene };\n';
    await writeFile(join(dir, file + '.mjs'), source);
  }
  const html = await readFile(join(root, 'index.html'), 'utf8');
  const elements = new Map();
  const groups = new Map();
  for (const tag of html.matchAll(/<([a-z]+)\b([^>]+)>/g)) {
    const attrs = Object.fromEntries([...tag[2].matchAll(/([\w-]+)="([^"]*)"/g)].map(x => [x[1], x[2]]));
    const el = new Element();
    el.value = attrs.value ?? '';
    el.checked = tag[2].includes('checked');
    if (attrs.id) elements.set(attrs.id, el);
    for (const [key, value] of Object.entries(attrs)) {
      if (!key.startsWith('data-')) continue;
      el.dataset[key.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value;
      const selector = '[' + key + ']';
      groups.set(selector, [...(groups.get(selector) ?? []), el]);
    }
    for (const name of (attrs.class ?? '').split(' ')) {
      const selector = '.' + name;
      groups.set(selector, [...(groups.get(selector) ?? []), el]);
    }
  }
  globalThis.document = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new Element());
      return elements.get(id);
    },
    querySelectorAll: selector => groups.get(selector) ?? [],
    activeElement: null,
  };
  globalThis.window = { innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, addEventListener() {} };
  globalThis.requestAnimationFrame = () => 0;
  const storage = new Map();
  globalThis.localStorage = {
    setItem: (key, value) => storage.set(key, value),
    getItem: key => storage.get(key) ?? null,
  };
  const { toys, saveScene, loadScene } = await import(url(join(dir, 'main.mjs')));
  const click = id => document.getElementById(id).click();
  groups.get('[data-draw-mode]').find(el => el.dataset.drawMode === 'polygon').click();
  const canvas = document.getElementById('sketch-canvas');
  for (const [x, y] of [[30, 30], [150, 30], [150, 120], [30, 120]]) {
    canvas.emit('pointerdown', { clientX: x, clientY: y });
  }
  click('sketch-spawn-btn');
  const original = toys.at(-1);
  assert.equal(original.type, 'custom');
  original.scale = 1.5;
  original.mesh.scale.setScalar(1.5);
  original.zeroG = true;
  original.bounciness = 0.8;
  original.body.quaternion.setFromEuler(0.2, 0.4, 0.6);
  original.body.velocity.set(1, 2, 3);
  original.body.angularVelocity.set(0.1, 0.2, 0.3);
  const vertices = Array.from(original.mesh.geometry.attributes.position.array);
  await saveScene();
  const saved = JSON.parse(storage.get('toybox_saved_scene'));
  // Remove original before loading to verify restoration creates a fresh object
  document.getElementById('clear-toys-btn').click();
  assert.equal(toys.length, 0);
  await loadScene();
  assert.equal(toys.length, 2);
  const restored = toys.at(-1);
  assert.equal(restored.type, 'custom');
  assert.deepEqual(Array.from(restored.mesh.geometry.attributes.position.array), vertices);
  assert.deepEqual(restored.points2D, original.points2D);
  assert.equal(restored.scale, 1.5);
  assert.equal(restored.zeroG, true);
  assert.equal(restored.bounciness, 0.8);
  assert.deepEqual({ ...restored.body.quaternion }, { ...original.body.quaternion });
  assert.deepEqual({ ...restored.body.velocity }, { ...original.body.velocity });
  assert.deepEqual({ ...restored.body.angularVelocity }, { ...original.body.angularVelocity });
  await saveScene();
  assert.deepEqual(JSON.parse(storage.get('toybox_saved_scene')), saved);
  console.log('Scene round-trip passed.');
} finally {
  if (dirname(resolve(dir)) !== resolve(tmpdir())) throw Error('Unexpected temporary directory');
  await rm(dir, { recursive: true, force: true });
}
