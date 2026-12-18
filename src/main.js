import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as CANNON from 'cannon-es';
import { BIOMES, createEnvPiece, makeEnvShape } from './biomes.js';
import { buildCustomGeometry, addCustomPhysicsShapes, initSketchPad } from './creative.js';

// --- Constants ---
let spaceHalfSize = 9; // 18m x 18m default sandbox arena
const SPACE_HEIGHT = 12;   // 12m ceiling
const DEFAULT_GRAVITY = -9.81;
const TOY_PALETTE = [0x4f9cf9, 0x34d399, 0xfbbf24, 0xf472b6, 0xa78bfa, 0xfb7185, 0x38bdf8];

// --- DOM Elements ---
const container = document.getElementById('canvas-container');
const gravityDot = document.getElementById('gravity-dot');
const objectCountBadge = document.getElementById('object-count');
const posReadout = document.getElementById('pos-readout');
const velReadout = document.getElementById('vel-readout');

const inspectorPanel = document.getElementById('inspector-panel');
const inspTitle = document.getElementById('insp-title');
const inspCloseBtn = document.getElementById('insp-close-btn');
const inspZerogBtn = document.getElementById('insp-zerog-btn');
const inspFreezeBtn = document.getElementById('insp-freeze-btn');
const inspColor = document.getElementById('insp-color');
const inspSize = document.getElementById('insp-size');
const inspSizeVal = document.getElementById('insp-size-val');
const inspBounce = document.getElementById('insp-bounce');
const inspBounceVal = document.getElementById('insp-bounce-val');
const inspStyleRow = document.getElementById('insp-style-row');
const inspStyleButtons = document.querySelectorAll('[data-insp-style]');
const inspRotX = document.getElementById('insp-rot-x');
const inspRotY = document.getElementById('insp-rot-y');
const inspRotZ = document.getElementById('insp-rot-z');
const inspRotReset = document.getElementById('insp-rot-reset');

const sketchCanvas = document.getElementById('sketch-canvas');
const drawModeButtons = document.querySelectorAll('[data-draw-mode]');
const drawStyleButtons = document.querySelectorAll('[data-draw-style]');
const extrudeDepthInput = document.getElementById('extrude-depth');
const extrudeDepthVal = document.getElementById('extrude-depth-val');
const creativeColorInput = document.getElementById('creative-color');
const sketchClearBtn = document.getElementById('sketch-clear-btn');
const sketchSpawnBtn = document.getElementById('sketch-spawn-btn');
const inspDupBtn = document.getElementById('insp-dup-btn');
const inspRemoveBtn = document.getElementById('insp-remove-btn');
const inspStrictBtn = document.getElementById('insp-strict-btn');
const inspXyzRow = document.getElementById('insp-xyz-row');
const inspPosX = document.getElementById('insp-pos-x');
const inspPosY = document.getElementById('insp-pos-y');
const inspPosZ = document.getElementById('insp-pos-z');

const manualBtn = document.getElementById('manual-btn');
const manualModal = document.getElementById('manual-modal');
const manualCloseBtn = document.getElementById('manual-close-btn');
const workspaceSizeInput = document.getElementById('workspace-size');
const workspaceSizeVal = document.getElementById('workspace-size-val');

const sunAzimuthInput = document.getElementById('sun-azimuth');
const sunAzimuthVal = document.getElementById('sun-azimuth-val');
const sunElevationInput = document.getElementById('sun-elevation');
const sunElevationVal = document.getElementById('sun-elevation-val');

const toolButtons = document.querySelectorAll('.tool-btn');
const tabButtons = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

const gravityToggleBtn = document.getElementById('gravity-toggle');
const gravitySlider = document.getElementById('gravity-slider');
const gravityChips = document.querySelectorAll('[data-gravity]');
const pauseBtn = document.getElementById('pause-btn');
const timeChips = document.querySelectorAll('[data-timescale]');

const bounceSlider = document.getElementById('bounce-slider');
const bounceVal = document.getElementById('bounce-val');
const frictionSlider = document.getElementById('friction-slider');
const frictionVal = document.getElementById('friction-val');
const massSlider = document.getElementById('mass-slider');
const massVal = document.getElementById('mass-val');

const floorColorInput = document.getElementById('floor-color');
const gridToggleInput = document.getElementById('grid-toggle');
const biomeChips = document.querySelectorAll('[data-biome]');
const buildPieceChips = document.querySelectorAll('[data-build-piece]');

// --- Three.js Scene ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(BIOMES.studio.skyColor);
scene.fog = new THREE.Fog(BIOMES.studio.fogColor, 45, 145);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.05, 260);
camera.position.set(10, 7.5, 12.5);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.target.set(0, 1.0, 0);
controls.minDistance = 1.15;
controls.maxDistance = 90;
controls.zoomSpeed = 1.25;
controls.maxPolarAngle = Math.PI * 0.495;
controls.mouseButtons = {
  LEFT: THREE.MOUSE.ROTATE,
  MIDDLE: THREE.MOUSE.PAN,
  RIGHT: null,
};

// --- Lights ---
const ambientLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.8);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 2.0);
dirLight.position.set(8, 15, 9);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.near = 1;
dirLight.shadow.camera.far = 40;
const d = spaceHalfSize + 2;
dirLight.shadow.camera.left = -d;
dirLight.shadow.camera.right = d;
dirLight.shadow.camera.top = d;
dirLight.shadow.camera.bottom = -d;
dirLight.shadow.bias = -0.0005;
scene.add(dirLight);

// --- Floor, Grid & Bounds ---
const floorMat = new THREE.MeshStandardMaterial({
  color: BIOMES.studio.floorColor,
  roughness: 0.75,
  metalness: 0.12,
});
const floorMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(spaceHalfSize * 2, spaceHalfSize * 2),
  floorMat
);
floorMesh.rotation.x = -Math.PI / 2;
floorMesh.receiveShadow = true;
scene.add(floorMesh);

let gridHelper = new THREE.GridHelper(spaceHalfSize * 2, 18, 0x3b82f6, 0x222c3c);
gridHelper.position.y = 0.006;
scene.add(gridHelper);

const boundsWire = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(spaceHalfSize * 2, SPACE_HEIGHT, spaceHalfSize * 2)),
  new THREE.LineBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.18 })
);
boundsWire.position.y = SPACE_HEIGHT / 2;
scene.add(boundsWire);

// --- Physics World ---
const world = new CANNON.World({
  gravity: new CANNON.Vec3(0, DEFAULT_GRAVITY, 0),
});
world.broadphase = new CANNON.SAPBroadphase(world);
world.allowSleep = false;

const toyMaterial = new CANNON.Material('toy');
const floorPhysMaterial = new CANNON.Material('floor');
const bouncePadMaterial = new CANNON.Material('bouncepad');

const toyFloorContact = new CANNON.ContactMaterial(toyMaterial, floorPhysMaterial, {
  friction: 0.35,
  restitution: 0.45,
});
const toyToyContact = new CANNON.ContactMaterial(toyMaterial, toyMaterial, {
  friction: 0.35,
  restitution: 0.45,
});
const toyBounceContact = new CANNON.ContactMaterial(toyMaterial, bouncePadMaterial, {
  friction: 0.2,
  restitution: 1.15,
});
world.addContactMaterial(toyFloorContact);
world.addContactMaterial(toyToyContact);
world.addContactMaterial(toyBounceContact);
world.defaultContactMaterial = toyFloorContact;

function addStaticPlane(position, euler, material = floorPhysMaterial) {
  const body = new CANNON.Body({
    type: CANNON.Body.STATIC,
    material,
    shape: new CANNON.Plane(),
  });
  body.position.copy(position);
  body.quaternion.setFromEuler(euler.x, euler.y, euler.z);
  world.addBody(body);
  return body;
}

addStaticPlane(new CANNON.Vec3(0, 0, 0), new CANNON.Vec3(-Math.PI / 2, 0, 0));
addStaticPlane(new CANNON.Vec3(0, SPACE_HEIGHT, 0), new CANNON.Vec3(Math.PI / 2, 0, 0));
const wallLeft = addStaticPlane(new CANNON.Vec3(-spaceHalfSize, 0, 0), new CANNON.Vec3(0, Math.PI / 2, 0));
const wallRight = addStaticPlane(new CANNON.Vec3(spaceHalfSize, 0, 0), new CANNON.Vec3(0, -Math.PI / 2, 0));
const wallBack = addStaticPlane(new CANNON.Vec3(0, 0, -spaceHalfSize), new CANNON.Vec3(0, 0, 0));
const wallFront = addStaticPlane(new CANNON.Vec3(0, 0, spaceHalfSize), new CANNON.Vec3(0, Math.PI, 0));

// --- State ---
const toys = []; // { id, type, label, mesh, body, color, baseMass, frozen }
const envPieces = []; // { pieceType, mesh, body, position }
let nextToyId = 1;
let selectedToy = null;
let currentTool = 'grab'; // 'grab' | 'blast' | 'freeze' | 'build'
let currentBuildPiece = null;
let currentBiome = 'studio';
let isPaused = false;
let timeScale = 1.0;

function createSelectionOutline(type, geometry) {
  const mat = new THREE.LineBasicMaterial({
    color: 0x60a5fa,
    transparent: true,
    opacity: 0.9,
  });

  if (type === 'sphere' || type === 'heavyball') {
    const r = (type === 'heavyball' ? 0.72 : 0.58) * 1.03;
    const pts = [];
    const segs = 40;
    for (let i = 0; i < segs; i++) {
      const a1 = (i / segs) * Math.PI * 2;
      const a2 = ((i + 1) / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a1) * r, 0, Math.sin(a1) * r));
      pts.push(new THREE.Vector3(Math.cos(a2) * r, 0, Math.sin(a2) * r));
      pts.push(new THREE.Vector3(Math.cos(a1) * r, Math.sin(a1) * r, 0));
      pts.push(new THREE.Vector3(Math.cos(a2) * r, Math.sin(a2) * r, 0));
      pts.push(new THREE.Vector3(0, Math.cos(a1) * r, Math.sin(a1) * r));
      pts.push(new THREE.Vector3(0, Math.cos(a2) * r, Math.sin(a2) * r));
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const lines = new THREE.LineSegments(lineGeo, mat);
    lines.raycast = () => {};
    lines.visible = false;
    return lines;
  }

  const edges = new THREE.EdgesGeometry(geometry, 20);
  const lines = new THREE.LineSegments(edges, mat);
  lines.scale.setScalar(1.012);
  lines.raycast = () => {};
  lines.visible = false;
  return lines;
}

function makeCannonShape(type, scale = 1) {
  if (type === 'sphere') return new CANNON.Sphere(0.58 * scale);
  if (type === 'heavyball') return new CANNON.Sphere(0.72 * scale);
  if (type === 'cylinder') return new CANNON.Cylinder(0.5 * scale, 0.5 * scale, 1.15 * scale, 16);
  if (type === 'domino') return new CANNON.Box(new CANNON.Vec3(0.12 * scale, 0.7 * scale, 0.35 * scale));
  if (type === 'plank') return new CANNON.Box(new CANNON.Vec3(1.2 * scale, 0.125 * scale, 0.4 * scale));
  return new CANNON.Box(new CANNON.Vec3(0.525 * scale, 0.525 * scale, 0.525 * scale));
}

// --- Toy Spawner ---
function createToy(type, opts = {}) {
  const id = nextToyId++;
  const color = opts.color ?? TOY_PALETTE[(id - 1) % TOY_PALETTE.length];
  const scale = opts.scale ?? 1;
  const zeroG = opts.zeroG ?? false;
  const bounciness = opts.bounciness ?? Number(bounceSlider.value);
  let mass = opts.mass ?? Number(massSlider.value);

  let geometry;
  let label = 'Cube';

  if (type === 'custom' && opts.points2D) {
    const depth = opts.extrudeDepth ?? 0.6;
    geometry = buildCustomGeometry(opts.points2D, depth);
    label = `Custom #${id}`;
  } else if (type === 'sphere') {
    geometry = new THREE.SphereGeometry(0.58, 28, 22);
    label = `Sphere #${id}`;
  } else if (type === 'heavyball') {
    geometry = new THREE.SphereGeometry(0.72, 28, 22);
    mass = opts.mass ?? 12;
    label = `Heavy Ball #${id}`;
  } else if (type === 'cylinder') {
    geometry = new THREE.CylinderGeometry(0.5, 0.5, 1.15, 24);
    label = `Cylinder #${id}`;
  } else if (type === 'domino') {
    geometry = new THREE.BoxGeometry(0.24, 1.4, 0.7);
    mass = opts.mass ?? 1.2;
    label = `Domino #${id}`;
  } else if (type === 'plank') {
    geometry = new THREE.BoxGeometry(2.4, 0.25, 0.8);
    mass = opts.mass ?? 2.5;
    label = `Plank #${id}`;
  } else {
    geometry = new THREE.BoxGeometry(1.05, 1.05, 1.05);
    label = `Cube #${id}`;
  }

  const drawStyle = opts.drawStyle ?? 'filled';
  const mat = new THREE.MeshStandardMaterial({
    color: type === 'heavyball' && opts.color === undefined ? 0x334155 : color,
    roughness: type === 'heavyball' ? 0.2 : 0.3,
    metalness: type === 'heavyball' ? 0.75 : 0.18,
  });

  const mesh = new THREE.Mesh(geometry, mat);
  mesh.scale.setScalar(scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const outline = createSelectionOutline(type, geometry);
  mesh.add(outline);

  let borderLines = null;
  if (type === 'custom') {
    borderLines = new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry, 24),
      new THREE.LineBasicMaterial({ color: mat.color.getHex() })
    );
    borderLines.raycast = () => {};
    mesh.add(borderLines);
  }
  scene.add(mesh);

  const pos = opts.position ?? {
    x: (Math.random() - 0.5) * 2.5,
    y: 3.5 + Math.random() * 1.5,
    z: (Math.random() - 0.5) * 2.5,
  };

  const perToyPhysMat = new CANNON.Material(`toy_${id}`);
  const floorCM = new CANNON.ContactMaterial(perToyPhysMat, floorPhysMaterial, {
    friction: Number(frictionSlider.value),
    restitution: bounciness,
  });
  const bounceCM = new CANNON.ContactMaterial(perToyPhysMat, bouncePadMaterial, {
    friction: 0.2,
    restitution: 1.15,
  });
  world.addContactMaterial(floorCM);
  world.addContactMaterial(bounceCM);

  const body = new CANNON.Body({
    mass,
    material: perToyPhysMat,
    linearDamping: 0.06,
    angularDamping: 0.1,
  });
  if (type === 'custom' && opts.points2D) {
    addCustomPhysicsShapes(body, geometry, opts.points2D, opts.extrudeDepth ?? 0.6, scale);
  } else {
    body.addShape(makeCannonShape(type, scale));
  }
  body.position.set(pos.x, pos.y, pos.z);
  if (opts.rotationY) {
    body.quaternion.setFromEuler(0, opts.rotationY, 0);
  }
  if (opts.velocity) {
    body.velocity.set(opts.velocity.x, opts.velocity.y, opts.velocity.z);
  }
  world.addBody(body);

  const toy = {
    id,
    type,
    label,
    mesh,
    outline,
    borderLines,
    points2D: opts.points2D ?? null,
    extrudeDepth: opts.extrudeDepth ?? 0.6,
    drawStyle,
    body,
    physMat: perToyPhysMat,
    floorCM,
    bounceCM,
    color: mat.color.getHex(),
    scale,
    baseMass: mass,
    bounciness,
    zeroG,
    frozen: false,
  };
  if (type === 'custom') applyToyDrawStyle(toy, drawStyle);
  mesh.userData.toy = toy;
  toys.push(toy);
  if (opts.select !== false) selectToy(toy);
  updateObjectCount();
  return toy;
}

let nextEnvId = 1;
function registerEnvPiece(piece) {
  const id = nextEnvId++;
  const names = { platform: 'Platform', ramp: 'Ramp', pillar: 'Pillar', bouncepad: 'Bounce Pad' };
  piece.id = id;
  piece.label = `${names[piece.pieceType] ?? 'Piece'} #${id}`;
  piece.isEnvPiece = true;
  piece.frozen = true;
  piece.zeroG = false;
  piece.baseMass = 10;
  piece.bounciness = piece.pieceType === 'bouncepad' ? 1.15 : 0.45;
  piece.outline = createSelectionOutline(piece.pieceType, piece.mesh.geometry);
  piece.mesh.add(piece.outline);
  piece.mesh.userData.toy = piece;
  envPieces.push(piece);
  return piece;
}

const strictAxesHelper = new THREE.AxesHelper(2.2);
strictAxesHelper.raycast = () => {};
strictAxesHelper.visible = false;
scene.add(strictAxesHelper);

function applyToyDrawStyle(toy, style) {
  if (!toy || toy.type !== 'custom' || !toy.borderLines) return;
  toy.drawStyle = style;
  const mat = toy.mesh.material;
  if (style === 'border') {
    mat.transparent = true;
    mat.opacity = 0.001;
    mat.depthWrite = false;
    toy.mesh.castShadow = false;
    toy.borderLines.visible = true;
    toy.borderLines.material.color.setHex(toy.color);
  } else if (style === 'both') {
    mat.transparent = false;
    mat.opacity = 1;
    mat.depthWrite = true;
    toy.mesh.castShadow = true;
    toy.borderLines.visible = true;
    toy.borderLines.material.color.setHex(0xffffff);
  } else {
    mat.transparent = false;
    mat.opacity = 1;
    mat.depthWrite = true;
    toy.mesh.castShadow = true;
    toy.borderLines.visible = false;
  }
}

function updateInspectorUI() {
  if (!selectedToy) {
    inspectorPanel.classList.add('hidden');
    strictAxesHelper.visible = false;
    return;
  }
  inspectorPanel.classList.remove('hidden');
  inspTitle.textContent = selectedToy.label;
  inspZerogBtn.disabled = Boolean(selectedToy.isEnvPiece);
  inspFreezeBtn.disabled = Boolean(selectedToy.isEnvPiece);
  inspZerogBtn.textContent = `Zero-G: ${selectedToy.zeroG ? 'ON' : 'OFF'}`;
  inspZerogBtn.classList.toggle('active', selectedToy.zeroG);
  inspFreezeBtn.textContent = selectedToy.isEnvPiece
    ? 'Static Env'
    : `Freeze: ${selectedToy.frozen ? 'ON' : 'OFF'}`;
  inspFreezeBtn.classList.toggle('active', selectedToy.frozen);
  inspStrictBtn.textContent = `Strict X/Y/Z Axis: ${selectedToy.strictMode ? 'ON' : 'OFF'}`;
  inspStrictBtn.classList.toggle('active', Boolean(selectedToy.strictMode));
  inspXyzRow.classList.toggle('hidden', !selectedToy.strictMode);
  strictAxesHelper.visible = Boolean(selectedToy.strictMode);
  if (selectedToy.strictMode) {
    strictAxesHelper.position.copy(selectedToy.mesh.position);
    inspPosX.value = selectedToy.body.position.x.toFixed(2);
    inspPosY.value = selectedToy.body.position.y.toFixed(2);
    inspPosZ.value = selectedToy.body.position.z.toFixed(2);
  }
  inspColor.value = `#${selectedToy.mesh.material.color.getHexString()}`;
  inspSize.value = selectedToy.scale;
  inspSizeVal.textContent = `${selectedToy.scale.toFixed(2)}x`;
  inspBounce.value = selectedToy.bounciness;
  inspBounceVal.textContent = selectedToy.bounciness.toFixed(2);
  const isCustom = selectedToy.type === 'custom';
  inspStyleRow.classList.toggle('hidden', !isCustom);
  if (isCustom) {
    inspStyleButtons.forEach((b) => b.classList.toggle('active', b.dataset.inspStyle === selectedToy.drawStyle));
  }
  const euler = new THREE.Euler().setFromQuaternion(selectedToy.mesh.quaternion);
  inspRotX.value = Math.round(THREE.MathUtils.radToDeg(euler.x));
  inspRotY.value = Math.round(THREE.MathUtils.radToDeg(euler.y));
  inspRotZ.value = Math.round(THREE.MathUtils.radToDeg(euler.z));
}

function selectToy(toy) {
  if (selectedToy && selectedToy.mesh) {
    selectedToy.mesh.material.emissive.setHex(selectedToy.frozen ? 0x083344 : 0x000000);
    selectedToy.outline.visible = false;
  }
  selectedToy = toy;
  if (toy) {
    toy.mesh.material.emissive.setHex(toy.frozen ? 0x083344 : 0x000000);
    toy.outline.material.color.setHex(toy.frozen ? 0x22d3ee : 0x60a5fa);
    toy.outline.visible = true;
    massSlider.value = toy.baseMass;
    massVal.textContent = toy.baseMass.toFixed(1);
  }
  updateInspectorUI();
}

function disposeMeshTree(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    }
  });
}

function removeContactMaterial(cm) {
  if (!cm) return;
  if (typeof world.removeContactMaterial === 'function') {
    world.removeContactMaterial(cm);
  } else {
    const idx = world.contactmaterials.indexOf(cm);
    if (idx !== -1) world.contactmaterials.splice(idx, 1);
  }
}

function removeToy(toy) {
  if (!toy) return;
  scene.remove(toy.mesh);
  disposeMeshTree(toy.mesh);
  world.removeBody(toy.body);
  removeContactMaterial(toy.floorCM);
  removeContactMaterial(toy.bounceCM);
  if (toy.isEnvPiece) {
    const idx = envPieces.indexOf(toy);
    if (idx !== -1) envPieces.splice(idx, 1);
  } else {
    const idx = toys.indexOf(toy);
    if (idx !== -1) toys.splice(idx, 1);
  }
  if (selectedToy === toy) {
    selectToy(null);
  }
  updateObjectCount();
}

function clearToys() {
  while (toys.length > 0) {
    removeToy(toys[toys.length - 1]);
  }
}

function clearEnvPieces() {
  if (selectedToy && selectedToy.isEnvPiece) selectToy(null);
  while (envPieces.length > 0) {
    const p = envPieces.pop();
    scene.remove(p.mesh);
    disposeMeshTree(p.mesh);
    world.removeBody(p.body);
  }
}

function updateObjectCount() {
  objectCountBadge.textContent = `${toys.length} toy${toys.length === 1 ? '' : 's'}`;
}

// Spawn initial cube without opening the inspector until user selects it
createToy('box', { position: { x: 0, y: 2.5, z: 0 }, select: false });

// --- Biomes ---
function applyBiome(biomeKey, overrideGravity = true) {
  const b = BIOMES[biomeKey];
  if (!b) return;
  currentBiome = biomeKey;

  scene.background.setHex(b.skyColor);
  scene.fog.color.setHex(b.fogColor);
  floorMat.color.set(b.floorColor);
  floorColorInput.value = b.floorColor;

  ambientLight.color.setHex(b.ambientSky);
  ambientLight.groundColor.setHex(b.ambientGround);
  dirLight.color.setHex(b.dirColor);
  dirLight.intensity = b.dirIntensity;

  scene.remove(gridHelper);
  disposeMeshTree(gridHelper);
  const fullSize = spaceHalfSize * 2;
  gridHelper = new THREE.GridHelper(fullSize, fullSize, b.gridColor1, b.gridColor2);
  gridHelper.position.y = 0.006;
  gridHelper.visible = b.gridVisible;
  gridToggleInput.checked = b.gridVisible;
  scene.add(gridHelper);

  syncGlobalFriction(b.floorFriction);
  syncGlobalRestitution(b.floorRestitution);
  frictionSlider.value = b.floorFriction;
  frictionVal.textContent = b.floorFriction.toFixed(2);
  bounceSlider.value = b.floorRestitution;
  bounceVal.textContent = b.floorRestitution.toFixed(2);

  if (overrideGravity) {
    setGravity(b.gravity);
  }

  biomeChips.forEach((c) => c.classList.toggle('active', c.dataset.biome === biomeKey));
}

function syncGlobalFriction(v) {
  toyFloorContact.friction = v;
  toyToyContact.friction = v;
  for (const toy of toys) {
    if (toy.floorCM) toy.floorCM.friction = v;
  }
}

function syncGlobalRestitution(v) {
  toyFloorContact.restitution = v;
  toyToyContact.restitution = v;
  for (const toy of toys) {
    toy.bounciness = v;
    if (toy.floorCM) toy.floorCM.restitution = v;
  }
  if (selectedToy && !selectedToy.isEnvPiece) {
    inspBounce.value = v;
    inspBounceVal.textContent = v.toFixed(2);
  }
}
let gravityEnabled = true;
let lastNonZeroGravity = DEFAULT_GRAVITY;

function setGravity(value) {
  const g = Number(value);
  world.gravity.set(0, g, 0);
  gravityEnabled = Math.abs(g) > 0.001;
  if (gravityEnabled) lastNonZeroGravity = g;

  gravitySlider.value = g;
  gravityToggleBtn.textContent = gravityEnabled ? `ON (${g.toFixed(2)} m/s²)` : 'OFF (Zero-G)';
  gravityDot.classList.toggle('zero-g', !gravityEnabled);

  gravityChips.forEach((chip) => {
    chip.classList.toggle('active', Math.abs(Number(chip.dataset.gravity) - g) < 0.05);
  });
}

function toggleGravity() {
  setGravity(gravityEnabled ? 0 : lastNonZeroGravity || DEFAULT_GRAVITY);
}

// --- Shockwave Visual ---
const shockwaves = [];
function triggerBlast(point) {
  // Visual ring
  const ringGeo = new THREE.RingGeometry(0.15, 0.45, 32);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(point.x, Math.max(0.05, point.y), point.z);
  scene.add(ring);
  shockwaves.push({ mesh: ring, age: 0 });

  // Physics impulse
  const blastRadius = 7.5;
  const blastStrength = 26;
  for (const toy of toys) {
    if (toy.frozen) continue;
    const dx = toy.body.position.x - point.x;
    const dy = toy.body.position.y - point.y;
    const dz = toy.body.position.z - point.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < blastRadius) {
      const falloff = 1 - dist / blastRadius;
      const nx = dist > 0.01 ? dx / dist : 0;
      const ny = dist > 0.01 ? dy / dist + 0.55 : 1;
      const nz = dist > 0.01 ? dz / dist : 0;
      const impulse = new CANNON.Vec3(nx, ny, nz).scale(blastStrength * falloff);
      toy.body.applyImpulse(impulse);
    }
  }
}

// --- Fun Presets ---
function runPreset(name) {
  clearToys();
  if (name === 'dominoes') {
    setGravity(-9.81);
    for (let i = 0; i < 10; i++) {
      createToy('domino', {
        position: { x: -4.5 + i * 0.95, y: 0.72, z: Math.sin(i * 0.35) * 0.6 },
        rotationY: Math.PI / 2,
      });
    }
    // Starter ball to knock them down
    createToy('sphere', {
      position: { x: -6.2, y: 1.0, z: 0 },
      velocity: { x: 6.5, y: 0, z: 0 },
    });
  } else if (name === 'tower') {
    setGravity(-9.81);
    for (let row = 0; row < 4; row++) {
      const count = 4 - row;
      for (let col = 0; col < count; col++) {
        createToy('box', {
          position: {
            x: (col - (count - 1) / 2) * 1.12,
            y: 0.55 + row * 1.08,
            z: 0,
          },
        });
      }
    }
  } else if (name === 'zerog') {
    setGravity(0);
    const shapes = ['box', 'sphere', 'cylinder', 'plank', 'domino'];
    for (let i = 0; i < 12; i++) {
      const t = createToy(shapes[i % shapes.length], {
        position: {
          x: (Math.random() - 0.5) * 8,
          y: 2 + Math.random() * 5,
          z: (Math.random() - 0.5) * 8,
        },
        velocity: {
          x: (Math.random() - 0.5) * 4,
          y: (Math.random() - 0.5) * 3,
          z: (Math.random() - 0.5) * 4,
        },
      });
      t.body.angularVelocity.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    }
  }
}

// --- Save / Load Scene ---
function copyVector(v) {
  return { x: v.x, y: v.y, z: v.z };
}

function copyRotation(q) {
  return { x: q.x, y: q.y, z: q.z, w: q.w };
}

function restoreBodyTransform(item, state) {
  const { body, mesh } = item;
  if (state.rotation) {
    const q = state.rotation;
    body.quaternion.set(q.x, q.y, q.z, q.w);
    mesh.quaternion.copy(body.quaternion);
  }
  body.position.set(state.position.x, state.position.y, state.position.z);
  mesh.position.copy(body.position);
  body.aabbNeedsUpdate = true;
  if (state.velocity) {
    const v = state.velocity;
    body.velocity.set(v.x, v.y, v.z);
  }
  if (state.angularVelocity) {
    const v = state.angularVelocity;
    body.angularVelocity.set(v.x, v.y, v.z);
  }
}

let pendingSavePromise = Promise.resolve();

function saveScene() {
  const data = {
    version: 2,
    biome: currentBiome,
    floorColor: floorColorInput.value,
    gridVisible: gridToggleInput.checked,
    gravity: world.gravity.y,
    workspaceSize: spaceHalfSize * 2,
    sunAzimuth: Number(sunAzimuthInput.value),
    sunElevation: Number(sunElevationInput.value),
    friction: Number(frictionSlider.value),
    bounciness: Number(bounceSlider.value),
    timeScale,
    paused: isPaused,
    envPieces: envPieces.map((p) => ({
      pieceType: p.pieceType,
      color: p.color,
      scale: p.scale,
      position: copyVector(p.body.position),
      rotation: copyRotation(p.body.quaternion),
    })),
    toys: toys.map((t) => ({
      type: t.type,
      color: t.color,
      baseMass: t.baseMass,
      frozen: t.frozen,
      scale: t.scale,
      zeroG: t.zeroG,
      bounciness: t.bounciness,
      points2D: t.points2D,
      extrudeDepth: t.extrudeDepth,
      drawStyle: t.drawStyle,
      position: copyVector(t.body.position),
      rotation: copyRotation(t.body.quaternion),
      velocity: copyVector(t.body.velocity),
      angularVelocity: copyVector(t.body.angularVelocity),
    })),
  };
  const json = JSON.stringify(data);
  localStorage.setItem('toybox_saved_scene', json);
  pendingSavePromise = pendingSavePromise.then(() =>
    fetch('/api/scene', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: json,
    }).catch(() => {})
  );
  return pendingSavePromise;
}

async function loadScene() {
  await pendingSavePromise;
  let raw = null;
  try {
    const res = await fetch('/api/scene');
    if (res.ok && res.status === 200) {
      raw = await res.text();
    }
  } catch {
    // Fallback to localStorage when served statically
  }
  if (!raw) raw = localStorage.getItem('toybox_saved_scene');
  if (!raw) return;
  const data = JSON.parse(raw);
  if (!data || !Array.isArray(data.toys)) return;

  clearToys();
  clearEnvPieces();
  applyBiome(data.biome ?? 'studio', false);
  if (data.floorColor) {
    floorMat.color.set(data.floorColor);
    floorColorInput.value = data.floorColor;
  }
  gridHelper.visible = Boolean(data.gridVisible);
  gridToggleInput.checked = gridHelper.visible;
  setGravity(data.gravity ?? DEFAULT_GRAVITY);
  if (data.workspaceSize != null) {
    workspaceSizeInput.value = data.workspaceSize;
    setWorkspaceSize(data.workspaceSize);
  }
  if (data.sunAzimuth != null) sunAzimuthInput.value = data.sunAzimuth;
  if (data.sunElevation != null) sunElevationInput.value = data.sunElevation;
  updateSunDirection();
  if (data.friction != null) {
    frictionSlider.value = data.friction;
    frictionVal.textContent = Number(data.friction).toFixed(2);
    syncGlobalFriction(Number(data.friction));
  }
  if (data.bounciness != null) {
    bounceSlider.value = data.bounciness;
    bounceVal.textContent = Number(data.bounciness).toFixed(2);
    syncGlobalRestitution(Number(data.bounciness));
  }
  if (data.timeScale != null) {
    timeScale = data.timeScale;
    timeChips.forEach((c) => c.classList.toggle('active', Number(c.dataset.timescale) === timeScale));
  }
  isPaused = data.paused ?? false;
  pauseBtn.textContent = isPaused ? 'Resume' : 'Pause';

  for (const p of data.envPieces ?? []) {
    const piece = registerEnvPiece(
      createEnvPiece(p.pieceType, p.position, world, scene, floorPhysMaterial, bouncePadMaterial, {
        color: p.color,
        scale: p.scale,
        useExactY: true,
      })
    );
    restoreBodyTransform(piece, p);
  }
  for (const t of data.toys ?? []) {
    const toy = createToy(t.type, {
      color: t.color,
      mass: t.baseMass,
      position: t.position,
      scale: t.scale,
      zeroG: t.zeroG,
      bounciness: t.bounciness,
      points2D: t.points2D,
      extrudeDepth: t.extrudeDepth,
      drawStyle: t.drawStyle,
      select: false,
    });
    if (t.frozen) toggleFreezeToy(toy);
    restoreBodyTransform(toy, t);
  }
  selectToy(null);
}

function toggleFreezeToy(toy) {
  if (!toy || toy.isEnvPiece) return;
  toy.frozen = !toy.frozen;
  if (toy.frozen) {
    toy.body.type = CANNON.Body.STATIC;
    toy.body.mass = 0;
    toy.body.velocity.set(0, 0, 0);
    toy.body.angularVelocity.set(0, 0, 0);
    toy.body.updateMassProperties();
  } else {
    toy.body.type = CANNON.Body.DYNAMIC;
    toy.body.mass = toy.baseMass;
    toy.body.updateMassProperties();
  }
  selectToy(toy);
}

// --- UI Event Wiring ---
function setTool(tool) {
  currentTool = tool;
  toolButtons.forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
  container.classList.remove('tool-grab', 'tool-blast', 'tool-freeze', 'tool-build');
  container.classList.add(`tool-${tool}`);
}

toolButtons.forEach((btn) => btn.addEventListener('click', () => setTool(btn.dataset.tool)));

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    tabButtons.forEach((b) => b.classList.remove('active'));
    tabContents.forEach((c) => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

document.querySelectorAll('[data-spawn]').forEach((btn) => {
  btn.addEventListener('click', () => createToy(btn.dataset.spawn));
});
document.querySelectorAll('[data-preset]').forEach((btn) => {
  btn.addEventListener('click', () => runPreset(btn.dataset.preset));
});
document.getElementById('delete-selected-btn').addEventListener('click', () => removeToy(selectedToy));
document.getElementById('clear-toys-btn').addEventListener('click', clearToys);

function setWorkspaceSize(fullSize) {
  const size = Number(fullSize);
  spaceHalfSize = size / 2;
  workspaceSizeVal.textContent = `${size}m × ${size}m`;

  floorMesh.geometry.dispose();
  floorMesh.geometry = new THREE.PlaneGeometry(size, size);

  const b = BIOMES[currentBiome];
  const wasGridVisible = gridHelper.visible;
  scene.remove(gridHelper);
  disposeMeshTree(gridHelper);
  gridHelper = new THREE.GridHelper(size, size, b.gridColor1, b.gridColor2);
  gridHelper.position.y = 0.006;
  gridHelper.visible = wasGridVisible;
  scene.add(gridHelper);

  boundsWire.geometry.dispose();
  boundsWire.geometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(size, SPACE_HEIGHT, size));

  wallLeft.position.set(-spaceHalfSize, 0, 0);
  wallRight.position.set(spaceHalfSize, 0, 0);
  wallBack.position.set(0, 0, -spaceHalfSize);
  wallFront.position.set(0, 0, spaceHalfSize);

  const shadowD = spaceHalfSize + 2;
  dirLight.shadow.camera.left = -shadowD;
  dirLight.shadow.camera.right = shadowD;
  dirLight.shadow.camera.top = shadowD;
  dirLight.shadow.camera.bottom = -shadowD;
  dirLight.shadow.camera.updateProjectionMatrix();
}

workspaceSizeInput.addEventListener('input', (e) => setWorkspaceSize(e.target.value));

manualBtn.addEventListener('click', () => manualModal.classList.remove('hidden'));
manualCloseBtn.addEventListener('click', () => manualModal.classList.add('hidden'));
manualModal.addEventListener('click', (e) => {
  if (e.target === manualModal) manualModal.classList.add('hidden');
});

biomeChips.forEach((c) => c.addEventListener('click', () => applyBiome(c.dataset.biome)));
buildPieceChips.forEach((c) => {
  c.addEventListener('click', () => {
    const piece = c.dataset.buildPiece;
    if (currentBuildPiece === piece) {
      currentBuildPiece = null;
      c.classList.remove('active');
    } else {
      currentBuildPiece = piece;
      buildPieceChips.forEach((b) => b.classList.toggle('active', b === c));
      setTool('build');
    }
  });
});

function updateSunDirection() {
  const az = THREE.MathUtils.degToRad(Number(sunAzimuthInput.value));
  const el = THREE.MathUtils.degToRad(Number(sunElevationInput.value));
  const dist = 19;
  dirLight.position.set(
    dist * Math.cos(el) * Math.cos(az),
    dist * Math.sin(el),
    dist * Math.cos(el) * Math.sin(az)
  );
  sunAzimuthVal.textContent = `${sunAzimuthInput.value}°`;
  sunElevationVal.textContent = `${sunElevationInput.value}°`;
}

sunAzimuthInput.addEventListener('input', updateSunDirection);
sunElevationInput.addEventListener('input', updateSunDirection);
updateSunDirection();

// --- Inspector Panel Listeners ---
inspCloseBtn.addEventListener('click', () => selectToy(null));

inspZerogBtn.addEventListener('click', () => {
  if (!selectedToy) return;
  selectedToy.zeroG = !selectedToy.zeroG;
  updateInspectorUI();
});

inspFreezeBtn.addEventListener('click', () => {
  if (!selectedToy) return;
  toggleFreezeToy(selectedToy);
});

inspStrictBtn.addEventListener('click', () => {
  if (!selectedToy) return;
  selectedToy.strictMode = !selectedToy.strictMode;
  updateInspectorUI();
});

function applyStrictPosition() {
  if (!selectedToy) return;
  const next = clampToSpace(
    new THREE.Vector3(
      Number(inspPosX.value) || 0,
      Number(inspPosY.value) || 0,
      Number(inspPosZ.value) || 0
    )
  );
  selectedToy.body.position.set(next.x, next.y, next.z);
  selectedToy.body.velocity.set(0, 0, 0);
  selectedToy.body.angularVelocity.set(0, 0, 0);
  selectedToy.mesh.position.set(next.x, next.y, next.z);
  strictAxesHelper.position.set(next.x, next.y, next.z);
}

[inspPosX, inspPosY, inspPosZ].forEach((input) => {
  input.addEventListener('input', applyStrictPosition);
});

inspColor.addEventListener('input', (e) => {
  if (!selectedToy) return;
  selectedToy.mesh.material.color.set(e.target.value);
  selectedToy.color = selectedToy.mesh.material.color.getHex();
  if (selectedToy.type === 'custom' && selectedToy.drawStyle === 'border' && selectedToy.borderLines) {
    selectedToy.borderLines.material.color.setHex(selectedToy.color);
  }
});

inspStyleButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!selectedToy || selectedToy.type !== 'custom') return;
    applyToyDrawStyle(selectedToy, btn.dataset.inspStyle);
    updateInspectorUI();
  });
});

// --- Creative Mode (2D Sketch -> 3D Extrude) ---
let currentDrawMode = 'freehand';
let currentDrawStyle = 'filled';

const sketchPad = initSketchPad(
  sketchCanvas,
  () => creativeColorInput.value,
  () => currentDrawMode
);

drawModeButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    currentDrawMode = btn.dataset.drawMode;
    drawModeButtons.forEach((b) => b.classList.toggle('active', b === btn));
    sketchPad.redraw();
  });
});

drawStyleButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    currentDrawStyle = btn.dataset.drawStyle;
    drawStyleButtons.forEach((b) => b.classList.toggle('active', b === btn));
  });
});

extrudeDepthInput.addEventListener('input', (e) => {
  extrudeDepthVal.textContent = `${Number(e.target.value).toFixed(2)}m`;
});

creativeColorInput.addEventListener('input', () => sketchPad.redraw());
sketchClearBtn.addEventListener('click', () => sketchPad.clear());

sketchSpawnBtn.addEventListener('click', () => {
  const pts = sketchPad.getWorldPoints();
  if (!pts) return;
  createToy('custom', {
    points2D: pts,
    extrudeDepth: Number(extrudeDepthInput.value),
    drawStyle: currentDrawStyle,
    color: new THREE.Color(creativeColorInput.value).getHex(),
    position: { x: 0, y: 3.2, z: 0 },
  });
});

inspSize.addEventListener('input', (e) => {
  if (!selectedToy) return;
  const s = Number(e.target.value);
  selectedToy.scale = s;
  selectedToy.mesh.scale.setScalar(s);
  selectedToy.body.shapes.length = 0;
  selectedToy.body.shapeOffsets.length = 0;
  selectedToy.body.shapeOrientations.length = 0;
  if (selectedToy.isEnvPiece) {
    selectedToy.body.addShape(makeEnvShape(selectedToy.pieceType, s));
  } else if (selectedToy.type === 'custom' && selectedToy.points2D) {
    addCustomPhysicsShapes(selectedToy.body, selectedToy.mesh.geometry, selectedToy.points2D, selectedToy.extrudeDepth, s);
  } else {
    selectedToy.body.addShape(makeCannonShape(selectedToy.type, s));
  }
  selectedToy.body.updateMassProperties();
  selectedToy.body.updateBoundingRadius();
  inspSizeVal.textContent = `${s.toFixed(2)}x`;
});

inspBounce.addEventListener('input', (e) => {
  if (!selectedToy) return;
  const b = Number(e.target.value);
  selectedToy.bounciness = b;
  if (selectedToy.floorCM) selectedToy.floorCM.restitution = b;
  inspBounceVal.textContent = b.toFixed(2);
});

function applyObjectRotation() {
  if (!selectedToy) return;
  const rx = THREE.MathUtils.degToRad(Number(inspRotX.value) || 0);
  const ry = THREE.MathUtils.degToRad(Number(inspRotY.value) || 0);
  const rz = THREE.MathUtils.degToRad(Number(inspRotZ.value) || 0);
  selectedToy.body.quaternion.setFromEuler(rx, ry, rz);
  selectedToy.body.angularVelocity.set(0, 0, 0);
  selectedToy.mesh.quaternion.copy(selectedToy.body.quaternion);
}

[inspRotX, inspRotY, inspRotZ].forEach((input) => {
  input.addEventListener('input', applyObjectRotation);
});

inspRotReset.addEventListener('click', () => {
  if (!selectedToy) return;
  inspRotX.value = 0;
  inspRotY.value = 0;
  inspRotZ.value = 0;
  applyObjectRotation();
});

inspDupBtn.addEventListener('click', () => {
  if (!selectedToy) return;
  if (selectedToy.isEnvPiece) {
    const piece = registerEnvPiece(
      createEnvPiece(
        selectedToy.pieceType,
        {
          x: selectedToy.body.position.x + 1.5,
          y: selectedToy.body.position.y,
          z: selectedToy.body.position.z,
        },
        world,
        scene,
        floorPhysMaterial,
        bouncePadMaterial,
        { color: selectedToy.color, scale: selectedToy.scale, useExactY: true }
      )
    );
    selectToy(piece);
    return;
  }
  createToy(selectedToy.type, {
    color: selectedToy.color,
    scale: selectedToy.scale,
    mass: selectedToy.baseMass,
    zeroG: selectedToy.zeroG,
    bounciness: selectedToy.bounciness,
    points2D: selectedToy.points2D,
    extrudeDepth: selectedToy.extrudeDepth,
    drawStyle: selectedToy.drawStyle,
    position: {
      x: selectedToy.body.position.x + 1.1,
      y: selectedToy.body.position.y + 0.5,
      z: selectedToy.body.position.z,
    },
  });
});

inspRemoveBtn.addEventListener('click', () => removeToy(selectedToy));

floorColorInput.addEventListener('input', (e) => floorMat.color.set(e.target.value));
gridToggleInput.addEventListener('change', (e) => {
  gridHelper.visible = e.target.checked;
});
document.getElementById('save-scene-btn').addEventListener('click', saveScene);
document.getElementById('load-scene-btn').addEventListener('click', loadScene);
document.getElementById('clear-env-btn').addEventListener('click', clearEnvPieces);

gravityToggleBtn.addEventListener('click', toggleGravity);
gravitySlider.addEventListener('input', (e) => setGravity(e.target.value));
gravityChips.forEach((c) => c.addEventListener('click', () => setGravity(c.dataset.gravity)));

pauseBtn.addEventListener('click', () => {
  isPaused = !isPaused;
  pauseBtn.textContent = isPaused ? 'Resume' : 'Pause';
});
timeChips.forEach((c) => {
  c.addEventListener('click', () => {
    timeScale = Number(c.dataset.timescale);
    timeChips.forEach((b) => b.classList.toggle('active', b === c));
  });
});

bounceSlider.addEventListener('input', (e) => {
  const v = Number(e.target.value);
  bounceVal.textContent = v.toFixed(2);
  syncGlobalRestitution(v);
});
frictionSlider.addEventListener('input', (e) => {
  const v = Number(e.target.value);
  frictionVal.textContent = v.toFixed(2);
  syncGlobalFriction(v);
});
massSlider.addEventListener('input', (e) => {
  const v = Number(e.target.value);
  massVal.textContent = v.toFixed(1);
  if (selectedToy && !selectedToy.frozen) {
    selectedToy.baseMass = v;
    selectedToy.body.mass = v;
    selectedToy.body.updateMassProperties();
  }
});

// --- Pointer Interaction (Grab & Toss, Blast, Freeze, Build) ---
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const dragPlane = new THREE.Plane();
const dragIntersect = new THREE.Vector3();
const dragOffset = new THREE.Vector3();
const prevDragPos = new THREE.Vector3();
const throwVelocity = new THREE.Vector3();

let draggedToy = null;

function updatePointerNDC(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

function clampToSpace(vec) {
  const margin = 0.55;
  vec.x = THREE.MathUtils.clamp(vec.x, -spaceHalfSize + margin, spaceHalfSize - margin);
  vec.y = THREE.MathUtils.clamp(vec.y, margin, SPACE_HEIGHT - margin);
  vec.z = THREE.MathUtils.clamp(vec.z, -spaceHalfSize + margin, spaceHalfSize - margin);
  return vec;
}

renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());

function startDraggingToy(toy, hitPoint) {
  draggedToy = toy;
  controls.enabled = false;
  container.classList.add('dragging-object');

  const camDir = new THREE.Vector3();
  camera.getWorldDirection(camDir);
  dragPlane.setFromNormalAndCoplanarPoint(camDir, hitPoint);
  dragOffset.copy(toy.mesh.position).sub(hitPoint);
  prevDragPos.copy(toy.mesh.position);
  throwVelocity.set(0, 0, 0);

  toy.body.type = CANNON.Body.KINEMATIC;
  toy.body.velocity.set(0, 0, 0);
  toy.body.angularVelocity.set(0, 0, 0);
}

renderer.domElement.addEventListener('pointerdown', (event) => {
  updatePointerNDC(event);
  raycaster.setFromCamera(pointerNDC, camera);

  const toyMeshes = toys.map((t) => t.mesh);
  const envMeshes = envPieces.map((p) => p.mesh);
  const selectableMeshes = [...toyMeshes, ...envMeshes];
  const toyHits = raycaster.intersectObjects(selectableMeshes, false);

  // Right-Click: select/deselect and hold to move object freely in 3D
  if (event.button === 2) {
    if (toyHits.length > 0) {
      const hit = toyHits[0];
      const toy = hit.object.userData.toy;
      selectToy(toy);
      startDraggingToy(toy, hit.point);
    } else {
      selectToy(null);
    }
    return;
  }

  if (event.button !== 0) return;

  if (currentTool === 'blast') {
    const allTargets = [floorMesh, ...selectableMeshes];
    const hits = raycaster.intersectObjects(allTargets, false);
    if (hits.length > 0) triggerBlast(hits[0].point);
    return;
  }

  if (currentTool === 'build') {
    if (!currentBuildPiece) return;
    const hits = raycaster.intersectObject(floorMesh, false);
    if (hits.length > 0) {
      const piece = registerEnvPiece(
        createEnvPiece(
          currentBuildPiece,
          hits[0].point,
          world,
          scene,
          floorPhysMaterial,
          bouncePadMaterial
        )
      );
      selectToy(piece);
    }
    return;
  }

  if (toyHits.length > 0) {
    const hit = toyHits[0];
    const toy = hit.object.userData.toy;
    selectToy(toy);

    if (currentTool === 'freeze') {
      toggleFreezeToy(toy);
      return;
    }

    // Grab & Toss (built pieces can be dragged freely even while static/frozen)
    if (toy.frozen && !toy.isEnvPiece) return;
    startDraggingToy(toy, hit.point);
  }
});

window.addEventListener('pointermove', (event) => {
  if (!draggedToy) return;
  updatePointerNDC(event);
  raycaster.setFromCamera(pointerNDC, camera);
  if (raycaster.ray.intersectPlane(dragPlane, dragIntersect)) {
    const targetPos = clampToSpace(dragIntersect.add(dragOffset));
    throwVelocity.copy(targetPos).sub(prevDragPos).multiplyScalar(42);
    prevDragPos.copy(targetPos);
    draggedToy.body.position.set(targetPos.x, targetPos.y, targetPos.z);
  }
});

window.addEventListener('pointerup', () => {
  if (!draggedToy) return;
  const toy = draggedToy;
  draggedToy = null;
  controls.enabled = true;
  container.classList.remove('dragging-object');

  if (toy.isEnvPiece && toy.frozen) {
    toy.body.type = CANNON.Body.STATIC;
    toy.body.mass = 0;
    toy.body.velocity.set(0, 0, 0);
    toy.body.angularVelocity.set(0, 0, 0);
    toy.body.updateMassProperties();
  } else if (!toy.frozen) {
    toy.body.type = CANNON.Body.DYNAMIC;
    toy.body.mass = toy.baseMass;
    toy.body.updateMassProperties();
    throwVelocity.clampLength(0, 20);
    toy.body.velocity.set(throwVelocity.x, throwVelocity.y, throwVelocity.z);
  }
});

renderer.domElement.addEventListener(
  'wheel',
  (event) => {
    if (!draggedToy) return;
    event.preventDefault();
    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);
    dragPlane.translate(camDir.multiplyScalar(-Math.sign(event.deltaY) * 0.6));
    if (raycaster.ray.intersectPlane(dragPlane, dragIntersect)) {
      const targetPos = clampToSpace(dragIntersect.add(dragOffset));
      prevDragPos.copy(targetPos);
      draggedToy.body.position.set(targetPos.x, targetPos.y, targetPos.z);
    }
  },
  { passive: false }
);

renderer.domElement.addEventListener('dblclick', (event) => {
  updatePointerNDC(event);
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(
    [...toys.map((t) => t.mesh), ...envPieces.map((p) => p.mesh)],
    false
  );
  if (hits.length > 0) {
    const toy = hits[0].object.userData.toy;
    selectToy(toy);
    focusOnToy(toy);
  }
});

function focusOnToy(toy) {
  if (!toy) return;
  const targetPos = toy.mesh.position.clone();
  const dir = camera.position.clone().sub(controls.target).normalize();
  controls.target.copy(targetPos);
  camera.position.copy(targetPos).addScaledVector(dir, 2.2);
}

// --- Keyboard Free-Move & Shortcuts ---
const pressedKeys = new Set();

window.addEventListener('keydown', (event) => {
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  const key = event.key.toLowerCase();
  if (key === 'f') return focusOnToy(selectedToy);
  if (key === '1') return setTool('grab');
  if (key === '2') return setTool('blast');
  if (key === '3') return setTool('freeze');
  if (key === '4') return setTool('build');
  if (key === 'g') return toggleGravity();
  if (key === 'p') {
    isPaused = !isPaused;
    pauseBtn.textContent = isPaused ? 'Resume' : 'Pause';
    return;
  }
  if (key === 'delete' || key === 'backspace') {
    removeToy(selectedToy);
    return;
  }
  pressedKeys.add(key);
});

window.addEventListener('keyup', (event) => {
  pressedKeys.delete(event.key.toLowerCase());
});

function applyKeyboardMovement(dt) {
  if (draggedToy || pressedKeys.size === 0) return;

  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  forward.y = 0;
  forward.normalize();

  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
  const moveDir = new THREE.Vector3();

  if (pressedKeys.has('w') || pressedKeys.has('arrowup')) moveDir.add(forward);
  if (pressedKeys.has('s') || pressedKeys.has('arrowdown')) moveDir.sub(forward);
  if (pressedKeys.has('d') || pressedKeys.has('arrowright')) moveDir.add(right);
  if (pressedKeys.has('a') || pressedKeys.has('arrowleft')) moveDir.sub(right);
  if (pressedKeys.has('e') || pressedKeys.has(' ')) moveDir.y += 1;
  if (pressedKeys.has('q') || pressedKeys.has('shift')) moveDir.y -= 1;

  if (moveDir.lengthSq() === 0) return;
  moveDir.normalize();

  // Observer camera fly mode when no object is selected
  if (!selectedToy) {
    const camSpeed = 11.0;
    const delta = moveDir.multiplyScalar(camSpeed * dt);
    if (camera.position.y + delta.y < 0.25) {
      delta.y = Math.max(0, 0.25 - camera.position.y);
    }
    camera.position.add(delta);
    controls.target.add(delta);
    return;
  }

  if (selectedToy.frozen && !selectedToy.isEnvPiece) return;

  const speed = 7.0;
  const nextPos = clampToSpace(
    new THREE.Vector3(
      selectedToy.body.position.x + moveDir.x * speed * dt,
      selectedToy.body.position.y + moveDir.y * speed * dt,
      selectedToy.body.position.z + moveDir.z * speed * dt
    )
  );
  selectedToy.body.position.set(nextPos.x, nextPos.y, nextPos.z);
  selectedToy.body.velocity.set(moveDir.x * speed * 0.4, moveDir.y * speed * 0.4, moveDir.z * speed * 0.4);
}

// --- Resize & Main Loop ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();

const _camLocal = new THREE.Vector3();
const _invQuat = new THREE.Quaternion();

function pushCameraOutsideMesh(mesh, margin = 0.28) {
  if (!mesh.geometry.boundingBox) {
    mesh.geometry.computeBoundingBox();
  }
  const box = mesh.geometry.boundingBox;
  const s = mesh.scale.x;
  _invQuat.copy(mesh.quaternion).invert();
  _camLocal.copy(camera.position).sub(mesh.position).applyQuaternion(_invQuat);

  const minX = box.min.x * s - margin;
  const maxX = box.max.x * s + margin;
  const minY = box.min.y * s - margin;
  const maxY = box.max.y * s + margin;
  const minZ = box.min.z * s - margin;
  const maxZ = box.max.z * s + margin;

  if (
    _camLocal.x > minX && _camLocal.x < maxX &&
    _camLocal.y > minY && _camLocal.y < maxY &&
    _camLocal.z > minZ && _camLocal.z < maxZ
  ) {
    const dxMin = _camLocal.x - minX;
    const dxMax = maxX - _camLocal.x;
    const dyMin = _camLocal.y - minY;
    const dyMax = maxY - _camLocal.y;
    const dzMin = _camLocal.z - minZ;
    const dzMax = maxZ - _camLocal.z;

    const minPen = Math.min(dxMin, dxMax, dyMin, dyMax, dzMin, dzMax);
    if (minPen === dxMin) _camLocal.x = minX;
    else if (minPen === dxMax) _camLocal.x = maxX;
    else if (minPen === dyMin) _camLocal.y = minY;
    else if (minPen === dyMax) _camLocal.y = maxY;
    else if (minPen === dzMin) _camLocal.z = minZ;
    else _camLocal.z = maxZ;

    _camLocal.applyQuaternion(mesh.quaternion).add(mesh.position);
    camera.position.copy(_camLocal);
  }
}

function preventCameraClipping() {
  for (const toy of toys) pushCameraOutsideMesh(toy.mesh);
  for (const piece of envPieces) pushCameraOutsideMesh(piece.mesh);
  if (camera.position.y < 0.25) camera.position.y = 0.25;
}

function animate() {
  requestAnimationFrame(animate);
  const rawDt = Math.min(clock.getDelta(), 0.05);
  const simDt = isPaused ? 0 : rawDt * timeScale;

  applyKeyboardMovement(rawDt);
  if (simDt > 0) {
    // Cancel world gravity for individual objects with Zero-G enabled
    for (const toy of toys) {
      if (toy.zeroG && !toy.frozen && toy !== draggedToy) {
        toy.body.applyForce(new CANNON.Vec3(0, -world.gravity.y * toy.body.mass, 0));
      }
    }
    world.step(1 / 60, simDt, 3);
  }

  for (const toy of toys) {
    toy.mesh.position.copy(toy.body.position);
    toy.mesh.quaternion.copy(toy.body.quaternion);
  }
  for (const piece of envPieces) {
    piece.mesh.position.copy(piece.body.position);
    piece.mesh.quaternion.copy(piece.body.quaternion);
  }

  // Animate shockwave rings
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.age += rawDt;
    const scale = 1 + sw.age * 16;
    sw.mesh.scale.set(scale, scale, 1);
    sw.mesh.material.opacity = Math.max(0, 0.9 - sw.age * 2.4);
    if (sw.age > 0.4) {
      scene.remove(sw.mesh);
      disposeMeshTree(sw.mesh);
      shockwaves.splice(i, 1);
    }
  }

  if (selectedToy) {
    const p = selectedToy.body.position;
    const v = selectedToy.body.velocity;
    posReadout.textContent = `${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}`;
    velReadout.textContent = `${v.length().toFixed(2)} m/s`;
    if (selectedToy.strictMode) {
      strictAxesHelper.position.set(p.x, p.y, p.z);
      if (document.activeElement !== inspPosX) inspPosX.value = p.x.toFixed(2);
      if (document.activeElement !== inspPosY) inspPosY.value = p.y.toFixed(2);
      if (document.activeElement !== inspPosZ) inspPosZ.value = p.z.toFixed(2);
    }
    if (document.activeElement !== inspRotX && document.activeElement !== inspRotY && document.activeElement !== inspRotZ) {
      const euler = new THREE.Euler().setFromQuaternion(selectedToy.mesh.quaternion);
      inspRotX.value = Math.round(THREE.MathUtils.radToDeg(euler.x));
      inspRotY.value = Math.round(THREE.MathUtils.radToDeg(euler.y));
      inspRotZ.value = Math.round(THREE.MathUtils.radToDeg(euler.z));
    }
  } else {
    posReadout.textContent = '—';
    velReadout.textContent = '—';
  }

  controls.update();
  preventCameraClipping();
  renderer.render(scene, camera);
}

animate();
