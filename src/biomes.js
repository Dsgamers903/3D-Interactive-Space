import * as THREE from 'three';
import * as CANNON from 'cannon-es';

export const BIOMES = {
  studio: {
    name: 'Studio Lab',
    skyColor: 0x0b0e14,
    fogColor: 0x0b0e14,
    floorColor: '#131924',
    gridVisible: true,
    gridColor1: 0x3b82f6,
    gridColor2: 0x222c3c,
    ambientSky: 0xdbeafe,
    ambientGround: 0x1e293b,
    dirColor: 0xffffff,
    dirIntensity: 2.0,
    gravity: -9.81,
    floorFriction: 0.35,
    floorRestitution: 0.45,
  },
  moon: {
    name: 'Lunar Space',
    skyColor: 0x04060c,
    fogColor: 0x04060c,
    floorColor: '#2c303a',
    gridVisible: false,
    gridColor1: 0x64748b,
    gridColor2: 0x1e293b,
    ambientSky: 0x94a3b8,
    ambientGround: 0x0f172a,
    dirColor: 0xf8fafc,
    dirIntensity: 2.5,
    gravity: -1.62,
    floorFriction: 0.45,
    floorRestitution: 0.35,
  },
  meadow: {
    name: 'Meadow',
    skyColor: 0x7dd3fc,
    fogColor: 0xbae6fd,
    floorColor: '#2f6f3e',
    gridVisible: false,
    gridColor1: 0x4ade80,
    gridColor2: 0x166534,
    ambientSky: 0xe0f2fe,
    ambientGround: 0x14532d,
    dirColor: 0xfffbeb,
    dirIntensity: 2.2,
    gravity: -9.81,
    floorFriction: 0.5,
    floorRestitution: 0.3,
  },
  arctic: {
    name: 'Arctic Ice',
    skyColor: 0x0f2744,
    fogColor: 0x163a5f,
    floorColor: '#8ecae6',
    gridVisible: true,
    gridColor1: 0xe0f2fe,
    gridColor2: 0x38bdf8,
    ambientSky: 0xe0f2fe,
    ambientGround: 0x0c4a6e,
    dirColor: 0xe0f2fe,
    dirIntensity: 2.1,
    gravity: -9.81,
    floorFriction: 0.03,
    floorRestitution: 0.4,
  },
};

export function makeEnvShape(pieceType, scale = 1) {
  if (pieceType === 'ramp') {
    return new CANNON.Box(new CANNON.Vec3(1.5 * scale, 0.14 * scale, 1.8 * scale));
  }
  if (pieceType === 'pillar') {
    return new CANNON.Cylinder(0.55 * scale, 0.65 * scale, 2.8 * scale, 16);
  }
  if (pieceType === 'bouncepad') {
    return new CANNON.Cylinder(1.2 * scale, 1.3 * scale, 0.26 * scale, 20);
  }
  return new CANNON.Box(new CANNON.Vec3(1.7 * scale, 0.2 * scale, 1.7 * scale));
}

export function createEnvPiece(pieceType, position, world, scene, defaultMaterial, bounceMaterial, opts = {}) {
  let geometry;
  let material;
  let euler = new THREE.Euler(0, 0, 0);
  let yOffset = 0.25;
  let physMaterial = defaultMaterial;
  const scale = opts.scale ?? 1;

  if (pieceType === 'ramp') {
    geometry = new THREE.BoxGeometry(3.0, 0.28, 3.6);
    material = new THREE.MeshStandardMaterial({ color: opts.color ?? 0xf59e0b, roughness: 0.45, metalness: 0.15 });
    euler = new THREE.Euler(-Math.PI / 7, 0, 0);
    yOffset = 0.72;
  } else if (pieceType === 'pillar') {
    geometry = new THREE.CylinderGeometry(0.55, 0.65, 2.8, 20);
    material = new THREE.MeshStandardMaterial({ color: opts.color ?? 0x64748b, roughness: 0.55, metalness: 0.2 });
    yOffset = 1.4;
  } else if (pieceType === 'bouncepad') {
    geometry = new THREE.CylinderGeometry(1.2, 1.3, 0.26, 28);
    material = new THREE.MeshStandardMaterial({
      color: opts.color ?? 0xec4899,
      emissive: 0x000000,
      roughness: 0.25,
      metalness: 0.2,
    });
    yOffset = 0.13;
    physMaterial = bounceMaterial;
  } else {
    // platform
    geometry = new THREE.BoxGeometry(3.4, 0.4, 3.4);
    material = new THREE.MeshStandardMaterial({ color: opts.color ?? 0x475569, roughness: 0.5, metalness: 0.25 });
    yOffset = 0.2;
  }

  const finalY = opts.useExactY ? position.y : yOffset * scale;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.scale.setScalar(scale);
  mesh.position.set(position.x, finalY, position.z);
  mesh.rotation.copy(euler);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  const body = new CANNON.Body({
    type: CANNON.Body.STATIC,
    material: physMaterial,
  });
  body.addShape(makeEnvShape(pieceType, scale));
  body.position.set(position.x, finalY, position.z);
  body.quaternion.setFromEuler(euler.x, euler.y, euler.z);
  world.addBody(body);

  return {
    pieceType,
    mesh,
    body,
    scale,
    color: material.color.getHex(),
    position: { x: position.x, y: finalY, z: position.z },
  };
}
