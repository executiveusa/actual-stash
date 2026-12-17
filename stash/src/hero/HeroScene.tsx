import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { plink } from './sound';

// Enchanted forest hero (Cook Round 1): moonlit bamboo grove, layered misty
// mountains, reflective valley stream, mossy stone terrace, handcrafted gabled
// timber cabin bank with arched glowing door & twin lanterns, embossed gold
// coins, GPU-twinkling fireflies, and an iridescent blue morpho butterfly.
// 100% procedural geometry & canvas textures, zero external 3D/image assets.

interface HeroSceneProps {
  // Shared mutable scroll progress written by ScrollTrigger, read per frame.
  progress: { current: number };
}

export const PALETTE = {
  night: 0x051013,
  fog: 0x07181b,
  bamboo: 0x356e43,
  bambooLight: 0x4b8751,
  bambooDark: 0x1b3c27,
  leaf: 0x3f844c,
  wood: 0xa67444,
  woodTrim: 0x5c3c20,
  roof: 0x6b4728,
  gold: 0xf0be4d,
  morphoGlow: 0x2c96ff,
  moonlight: 0xcde4ff,
  hearth: 0xffba5c,
};

// Soft radial glow sprite texture (moon, mist, lantern halos, glints).
export function makeGlowTexture(
  inner: string,
  mid: string,
  size = 64,
  midStop = 0.45
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(midStop, mid);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Vertical-feathered texture for volumetric light shafts.
export function makeShaftTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(205, 232, 255, 0)');
  g.addColorStop(0.22, 'rgba(205, 232, 255, 0.5)');
  g.addColorStop(0.65, 'rgba(155, 212, 224, 0.22)');
  g.addColorStop(1, 'rgba(130, 195, 195, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Deep moonlit twilight sky backdrop behind the mountain ridges.
export function makeSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#040c16');
  g.addColorStop(0.35, '#0b2234');
  g.addColorStop(0.68, '#0f2d34');
  g.addColorStop(1, '#061517');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Procedural cedar timber plank texture for cabin walls.
export function makeWoodPlankTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9c6c3e';
  ctx.fillRect(0, 0, 256, 256);

  const planks = 8;
  const pw = 256 / planks;
  for (let i = 0; i < planks; i++) {
    const x = i * pw;
    const tone = 138 + ((i * 29) % 28);
    ctx.fillStyle = `rgb(${tone}, ${Math.round(tone * 0.68)}, ${Math.round(tone * 0.38)})`;
    ctx.fillRect(x + 1, 0, pw - 2, 256);

    // Subtle vertical wood grain fibers.
    for (let g = 0; g < 10; g++) {
      ctx.fillStyle = g % 2 === 0 ? 'rgba(62, 36, 14, 0.14)' : 'rgba(235, 185, 120, 0.08)';
      ctx.fillRect(x + 2 + ((g * 7 + i * 3) % (pw - 4)), 0, 1.5, 256);
    }
    // Plank seam shadow.
    ctx.fillStyle = 'rgba(34, 18, 8, 0.68)';
    ctx.fillRect(x, 0, 2, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Procedural bamboo/timber roof shingle texture.
export function makeRoofShingleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6f4b2a';
  ctx.fillRect(0, 0, 256, 256);

  const cols = 10;
  const cw = 256 / cols;
  for (let i = 0; i < cols; i++) {
    const x = i * cw;
    const grad = ctx.createLinearGradient(x, 0, x + cw, 0);
    grad.addColorStop(0, '#4a2f18');
    grad.addColorStop(0.35, '#9d6f40');
    grad.addColorStop(0.7, '#7c542e');
    grad.addColorStop(1, '#3c2411');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, cw, 256);
  }
  // Horizontal bamboo lashings / shingle overlaps.
  for (let row = 0; row < 6; row++) {
    const y = row * (256 / 6);
    ctx.fillStyle = 'rgba(28, 16, 7, 0.55)';
    ctx.fillRect(0, y, 256, 4);
    ctx.fillStyle = 'rgba(238, 194, 130, 0.16)';
    ctx.fillRect(0, y + 4, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Procedural mossy granite texture for terrace & boulders.
export function makeMossRockTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#3e6e36'); // lush moss top
  g.addColorStop(0.36, '#294d29');
  g.addColorStop(0.58, '#23302c'); // dark damp stone
  g.addColorStop(1, '#131d1c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 480; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 1.2 + Math.random() * 4.5;
    ctx.fillStyle =
      y < 110
        ? 'rgba(116, 174, 72, 0.16)'
        : Math.random() > 0.5
        ? 'rgba(18, 28, 26, 0.22)'
        : 'rgba(92, 128, 112, 0.1)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Procedural embossed gold coin face texture (beveled rim + botanical sprout emblem).
export function makeCoinFaceTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const g = ctx.createRadialGradient(cx - 14, cy - 16, 8, cx, cy, 62);
  g.addColorStop(0, '#fff2b2');
  g.addColorStop(0.45, '#e8b644');
  g.addColorStop(0.82, '#b9821f');
  g.addColorStop(1, '#7c520d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Inner embossed ring.
  ctx.strokeStyle = 'rgba(255, 245, 195, 0.75)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(110, 68, 10, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.stroke();

  // Embossed botanical leaf/sprout motif in center.
  ctx.strokeStyle = 'rgba(122, 76, 12, 0.65)';
  ctx.fillStyle = 'rgba(255, 236, 165, 0.72)';
  ctx.lineWidth = 2.2;
  for (const ang of [-0.65, 0, 0.65]) {
    ctx.save();
    ctx.translate(cx, cy + 12);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, -18, 6.5, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Procedural mossy forest floor texture.
export function makeGroundTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
  g.addColorStop(0, '#1e3e28');
  g.addColorStop(0.38, '#112a1f');
  g.addColorStop(0.75, '#091b18');
  g.addColorStop(1, '#051013');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 0.8 + Math.random() * 2.4;
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(84, 148, 88, 0.09)' : 'rgba(4, 12, 12, 0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Procedural Morpho butterfly wing texture (dorsal iridescent blue + veins + white rim spots).
export function makeMorphoWingTexture(dorsal: boolean): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;

  if (dorsal) {
    const g = ctx.createRadialGradient(34, 138, 10, 88, 128, 222);
    g.addColorStop(0, '#8ce8ff');
    g.addColorStop(0.26, '#30b0ff');
    g.addColorStop(0.56, '#1762ff');
    g.addColorStop(0.78, '#0c2a7a');
    g.addColorStop(0.91, '#060c22');
    g.addColorStop(1, '#040712');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    const sheen = ctx.createLinearGradient(0, 35, size, 215);
    sheen.addColorStop(0, 'rgba(165, 245, 255, 0.34)');
    sheen.addColorStop(0.5, 'rgba(65, 195, 255, 0.12)');
    sheen.addColorStop(1, 'rgba(8, 20, 56, 0.32)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size, size);

    // Radiating dark morpho wing veins.
    ctx.strokeStyle = 'rgba(5, 14, 46, 0.54)';
    ctx.lineWidth = 2.1;
    for (const ang of [-0.55, -0.34, -0.15, 0.04, 0.24, 0.45, 0.65]) {
      ctx.beginPath();
      ctx.moveTo(8, 136);
      ctx.quadraticCurveTo(
        110 + Math.cos(ang) * 40,
        136 + Math.sin(ang) * 70,
        250,
        136 + Math.sin(ang) * 145
      );
      ctx.stroke();
    }

    // Velvety dark outer rim + pale ice-white submarginal spots.
    const edge = ctx.createLinearGradient(size * 0.72, 0, size, 0);
    edge.addColorStop(0, 'rgba(5, 10, 26, 0)');
    edge.addColorStop(1, 'rgba(4, 7, 18, 0.9)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(232, 248, 255, 0.92)';
    for (let i = 0; i < 7; i++) {
      const sy = 40 + i * 28;
      const sx = 224 - Math.abs(i - 3) * 5;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 4.4, 2.7, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const g = ctx.createRadialGradient(40, 135, 12, 110, 128, 210);
    g.addColorStop(0, '#224b8a');
    g.addColorStop(0.45, '#192c4d');
    g.addColorStop(0.85, '#151b2c');
    g.addColorStop(1, '#0b0e17');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    for (const [ox, oy, or] of [
      [148, 86, 17],
      [164, 152, 20],
      [128, 198, 13],
    ] as const) {
      ctx.strokeStyle = 'rgba(220, 186, 108, 0.58)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ox, oy, or, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(9, 14, 28, 0.85)';
      ctx.beginPath();
      ctx.arc(ox, oy, or * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(145, 220, 255, 0.78)';
      ctx.beginPath();
      ctx.arc(ox - or * 0.2, oy - or * 0.18, or * 0.19, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Sculpted morpho wing geometry with normalized UVs and natural spanwise camber.
export function makeMorphoWingGeo(fore: boolean): THREE.BufferGeometry {
  const s = new THREE.Shape();
  if (fore) {
    s.moveTo(0, 0);
    s.bezierCurveTo(0.18, 0.44, 0.68, 0.72, 1.18, 0.58);
    s.bezierCurveTo(1.36, 0.52, 1.4, 0.34, 1.28, 0.18);
    s.bezierCurveTo(1.22, 0.08, 1.14, -0.04, 1.02, -0.14);
    s.bezierCurveTo(0.76, -0.24, 0.34, -0.16, 0, -0.02);
  } else {
    s.moveTo(0, 0);
    s.bezierCurveTo(0.32, -0.02, 0.78, -0.14, 0.94, -0.38);
    s.bezierCurveTo(1.02, -0.54, 0.92, -0.74, 0.72, -0.84);
    s.bezierCurveTo(0.52, -0.92, 0.28, -0.84, 0.14, -0.62);
    s.bezierCurveTo(0.04, -0.44, 0.01, -0.2, 0, 0);
  }

  const geo = new THREE.ShapeGeometry(s, 18);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const dx = Math.max(0.001, bb.max.x - bb.min.x);
  const dy = Math.max(0.001, bb.max.y - bb.min.y);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = (x - bb.min.x) / dx;
    const ny = (y - bb.min.y) / dy;
    uv.setXY(i, nx, ny);
    pos.setZ(i, Math.sin(nx * Math.PI) * 0.068 + nx * nx * -0.03);
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export interface Butterfly {
  group: THREE.Group;
  leftFore: THREE.Group;
  rightFore: THREE.Group;
  leftHind: THREE.Group;
  rightHind: THREE.Group;
  coin: THREE.Group;
  aura: THREE.PointLight;
  halo: THREE.Sprite;
}

export function makeButterfly(
  dorsalTex: THREE.CanvasTexture,
  ventralTex: THREE.CanvasTexture,
  blueHaloTex: THREE.CanvasTexture
): Butterfly {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x131922,
    roughness: 0.42,
    metalness: 0.2,
  });

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), bodyMat);
  head.position.set(0, 0.02, -0.22);
  group.add(head);

  const thorax = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.14, 4, 10), bodyMat);
  thorax.rotation.x = Math.PI / 2;
  thorax.position.set(0, 0.015, -0.09);
  group.add(thorax);

  const abdomen = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.24, 4, 10), bodyMat);
  abdomen.rotation.x = Math.PI / 2 + 0.12;
  abdomen.position.set(0, -0.01, 0.13);
  group.add(abdomen);

  // Curved, club-tipped antennae.
  const antMat = new THREE.MeshStandardMaterial({ color: 0x1a2434, roughness: 0.4 });
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.02, 0.04, -0.24),
      new THREE.Vector3(side * 0.09, 0.14, -0.36),
      new THREE.Vector3(side * 0.18, 0.18, -0.49),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.0055, 5, false), antMat));
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), antMat);
    tip.position.set(side * 0.18, 0.18, -0.49);
    group.add(tip);
  }

  const dorsalMat = new THREE.MeshStandardMaterial({
    map: dorsalTex,
    emissive: 0xffffff,
    emissiveMap: dorsalTex,
    emissiveIntensity: 0.96,
    roughness: 0.22,
    metalness: 0.36,
    side: THREE.FrontSide,
  });

  const ventralMat = new THREE.MeshStandardMaterial({
    map: ventralTex,
    emissive: 0x3b78d8,
    emissiveMap: ventralTex,
    emissiveIntensity: 0.45,
    roughness: 0.52,
    metalness: 0.12,
    side: THREE.BackSide,
  });

  const foreGeo = makeMorphoWingGeo(true);
  const hindGeo = makeMorphoWingGeo(false);

  const buildWingPivot = (geo: THREE.BufferGeometry, mirror: boolean): THREE.Group => {
    const pivot = new THREE.Group();
    const topMesh = new THREE.Mesh(geo, dorsalMat);
    const botMesh = new THREE.Mesh(geo, ventralMat);
    botMesh.position.y = -0.002;
    pivot.add(topMesh, botMesh);
    if (mirror) {
      topMesh.material = dorsalMat.clone();
      (topMesh.material as THREE.MeshStandardMaterial).side = THREE.BackSide;
      botMesh.material = ventralMat.clone();
      (botMesh.material as THREE.MeshStandardMaterial).side = THREE.FrontSide;
      topMesh.scale.x = -1;
      botMesh.scale.x = -1;
    }
    return pivot;
  };

  const leftFore = buildWingPivot(foreGeo, false);
  const rightFore = buildWingPivot(foreGeo, true);
  const leftHind = buildWingPivot(hindGeo, false);
  const rightHind = buildWingPivot(hindGeo, true);

  leftFore.position.set(0.032, 0.025, -0.11);
  rightFore.position.set(-0.032, 0.025, -0.11);
  leftHind.position.set(0.028, 0.015, 0.03);
  rightHind.position.set(-0.028, 0.015, 0.03);

  group.add(leftFore, rightFore, leftHind, rightHind);

  // Subtle blue atmospheric aura + soft light around the morpho wings.
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: blueHaloTex,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.position.set(0, 0.18, 0);
  halo.scale.setScalar(2.4);
  group.add(halo);

  const aura = new THREE.PointLight(PALETTE.morphoGlow, 1.9, 4.8, 2);
  aura.position.set(0, 0.25, 0);
  group.add(aura);

  // Carried embossed gold coin suspended gently beneath the thorax.
  const coin = makeCoin(0.25);
  coin.position.set(0, -0.22, -0.08);
  coin.rotation.set(0.35, 0, 0.15);
  group.add(coin);

  group.scale.setScalar(1.0);
  return { group, leftFore, rightFore, leftHind, rightHind, coin, aura, halo };
}

export function makeLeaf(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.45, 0.16, 1.2, 0.02);
  shape.quadraticCurveTo(0.45, -0.13, 0, 0);
  return new THREE.ShapeGeometry(shape, 5);
}

export interface BambooShared {
  stalkMats: THREE.MeshStandardMaterial[];
  ringMat: THREE.MeshStandardMaterial;
  leafMat: THREE.MeshStandardMaterial;
  leafGeo: THREE.BufferGeometry;
  unitCyl: THREE.CylinderGeometry;
  unitTorus: THREE.TorusGeometry;
}

export function makeBamboo(
  height: number,
  radius: number,
  leanX: number,
  leanZ: number,
  variantIdx: number,
  shared: BambooShared
): THREE.Group {
  const group = new THREE.Group();
  const segments = Math.max(5, Math.round(height / 1.12));
  const segH = height / segments;
  const stalkMat = shared.stalkMats[variantIdx % shared.stalkMats.length];

  for (let i = 0; i < segments; i++) {
    const t = i / segments;
    const r = radius * (1 - t * 0.34);
    const curveOffset = t * t;
    const ox = leanX * curveOffset;
    const oz = leanZ * curveOffset;

    const seg = new THREE.Mesh(shared.unitCyl, stalkMat);
    seg.scale.set(r, segH * 0.97, r);
    seg.position.set(ox, segH * (i + 0.5), oz);
    seg.rotation.z = -leanX * 0.03 * t;
    seg.rotation.x = leanZ * 0.03 * t;
    group.add(seg);

    const ring = new THREE.Mesh(shared.unitTorus, shared.ringMat);
    ring.scale.set(r * 1.07, r * 1.07, r * 1.25);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(ox, segH * (i + 1), oz);
    group.add(ring);

    // Richer bamboo leaf sprays in the upper half.
    if (i >= Math.floor(segments * 0.45)) {
      const count = 2 + ((i + variantIdx) % 3);
      for (let j = 0; j < count; j++) {
        const leaf = new THREE.Mesh(shared.leafGeo, shared.leafMat);
        leaf.position.set(ox, segH * (i + 0.92), oz);
        leaf.rotation.y = (j / count) * Math.PI * 2 + i * 1.3;
        leaf.rotation.z = -0.32 - ((i + j) % 3) * 0.2;
        leaf.scale.setScalar(0.8 + ((i * 7 + j * 3) % 5) * 0.15);
        group.add(leaf);
      }
    }
  }
  return group;
}

// Shared embossed coin geometry & material cache.
export const coinGeoCache: {
  disc?: THREE.CylinderGeometry;
  rim?: THREE.TorusGeometry;
  faceMat?: THREE.MeshStandardMaterial;
  edgeMat?: THREE.MeshStandardMaterial;
  faceTex?: THREE.CanvasTexture;
} = {};

export function makeCoin(r: number): THREE.Group {
  if (!coinGeoCache.disc) {
    coinGeoCache.faceTex = makeCoinFaceTexture();
    coinGeoCache.disc = new THREE.CylinderGeometry(1, 1, 0.22, 22);
    coinGeoCache.rim = new THREE.TorusGeometry(1, 0.08, 6, 22);
    coinGeoCache.rim.rotateX(Math.PI / 2);
    coinGeoCache.edgeMat = new THREE.MeshStandardMaterial({
      color: PALETTE.gold,
      metalness: 0.9,
      roughness: 0.18,
      emissive: 0x8a5b12,
      emissiveIntensity: 0.34,
    });
    coinGeoCache.faceMat = new THREE.MeshStandardMaterial({
      map: coinGeoCache.faceTex,
      color: 0xffe49c,
      metalness: 0.85,
      roughness: 0.22,
      emissive: 0x7c510d,
      emissiveIntensity: 0.28,
    });
  }
  const g = new THREE.Group();
  const c = new THREE.Mesh(coinGeoCache.disc, [
    coinGeoCache.edgeMat!,
    coinGeoCache.faceMat!,
    coinGeoCache.faceMat!,
  ]);
  const rim = new THREE.Mesh(coinGeoCache.rim, coinGeoCache.edgeMat);
  g.add(c, rim);
  g.scale.setScalar(r);
  return g;
}

// Handcrafted gabled timber cabin bank (Cook Round 1): slatted plank walls,
// overhanging bamboo-shingled A-frame roof, ridge log, arched glowing door,
// twin hanging lanterns, mullioned round window, stone steps, mossy terrace.
export function makeBank(
  haloTex: THREE.CanvasTexture,
  woodTex: THREE.CanvasTexture,
  roofTex: THREE.CanvasTexture,
  mossTex: THREE.CanvasTexture
): {
  group: THREE.Group;
  slotY: number;
  baseY: number;
  lanterns: THREE.PointLight[];
  lanternHalos: THREE.Sprite[];
  doorPivot: THREE.Group;
  interiorLight: THREE.PointLight;
  doorBeam: THREE.Mesh;
} {
  const group = new THREE.Group();
  const baseY = 0.36; // elevated on mossy stone terrace

  const wallMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.78,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: PALETTE.woodTrim, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTex,
    roughness: 0.74,
    metalness: 0.05,
  });
  const mossMat = new THREE.MeshStandardMaterial({ map: mossTex, roughness: 0.94 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x454e49, roughness: 0.92 });

  // Sculpted mossy stone terrace mound beneath the cabin.
  const terrace = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.75, baseY + 0.1, 14), mossMat);
  terrace.position.set(0.15, (baseY + 0.1) / 2 - 0.05, 0.15);
  group.add(terrace);

  // Two stone doorstep stairs in front of the arched doorway.
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 0.38), stoneMat);
  step1.position.set(0, baseY + 0.05, 0.92);
  group.add(step1);
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.1, 0.34), stoneMat);
  step2.position.set(0, baseY - 0.05, 1.14);
  group.add(step2);

  // Main slatted-timber cabin body.
  const bodyW = 1.88;
  const bodyH = 1.08;
  const bodyD = 1.48;
  const body = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyD), wallMat);
  body.position.y = baseY + bodyH / 2;
  group.add(body);

  // Corner timber posts & horizontal foundation sill.
  for (const cx of [-bodyW / 2, bodyW / 2]) {
    for (const cz of [-bodyD / 2, bodyD / 2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.13, bodyH + 0.04, 0.13), trimMat);
      post.position.set(cx, baseY + bodyH / 2, cz);
      group.add(post);
    }
  }

  // Front & back triangular gable infill walls.
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-bodyW / 2, 0);
  gableShape.lineTo(bodyW / 2, 0);
  gableShape.lineTo(0, 0.88);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: bodyD - 0.04, bevelEnabled: false });
  gableGeo.translate(0, 0, -(bodyD - 0.04) / 2);
  const gable = new THREE.Mesh(gableGeo, wallMat);
  gable.position.y = baseY + bodyH;
  group.add(gable);

  // Overhanging gabled A-frame roof slopes (left + right).
  const slopeLen = 1.56;
  const roofLen = bodyD + 0.42;
  const roofThick = 0.1;
  const roofPitch = Math.atan2(0.88, bodyW / 2); // ~0.75 rad

  const leftSlope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, roofThick, roofLen), roofMat);
  leftSlope.position.set(-0.56, baseY + bodyH + 0.46, 0);
  leftSlope.rotation.z = roofPitch;
  group.add(leftSlope);

  const rightSlope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, roofThick, roofLen), roofMat);
  rightSlope.position.set(0.56, baseY + bodyH + 0.46, 0);
  rightSlope.rotation.z = -roofPitch;
  group.add(rightSlope);

  // Heavy cylindrical bamboo/timber ridge beam + eave logs (signature R01 detail).
  const ridgeLog = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, roofLen + 0.14, 12), trimMat);
  ridgeLog.rotation.x = Math.PI / 2;
  ridgeLog.position.set(0, baseY + bodyH + 0.94, 0);
  group.add(ridgeLog);

  // Brass-rimmed recessed coin slot along the ridge peak.
  const slotY = baseY + bodyH + 1.07;
  const slotRim = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.07, 0.66),
    new THREE.MeshStandardMaterial({ color: PALETTE.gold, metalness: 0.82, roughness: 0.28 })
  );
  slotRim.position.set(0, slotY - 0.02, 0.04);
  group.add(slotRim);
  const slotHole = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.08, 0.54),
    new THREE.MeshStandardMaterial({ color: 0x070503, roughness: 1 })
  );
  slotHole.position.set(0, slotY - 0.01, 0.04);
  group.add(slotHole);

  // Arched wooden doorway with warm amber glowing arch trim + hinged doorPivot!
  const doorArchGlow = new THREE.Mesh(
    new THREE.TorusGeometry(0.29, 0.032, 8, 20, Math.PI),
    new THREE.MeshStandardMaterial({
      color: 0xffd584,
      emissive: 0xffae3d,
      emissiveIntensity: 1.7,
    })
  );
  doorArchGlow.position.set(0, baseY + 0.48, bodyD / 2 + 0.02);
  group.add(doorArchGlow);

  // Dark portal opening revealed when the door swings open
  const portalBack = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.74),
    new THREE.MeshBasicMaterial({ color: 0x261608 })
  );
  portalBack.position.set(0, baseY + 0.37, bodyD / 2 + 0.005);
  group.add(portalBack);

  // Hinged door pivot anchored on the left jamb so it swings open smoothly
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.27, baseY, bodyD / 2 + 0.02);
  const doorBase = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.5, 0.05), trimMat);
  doorBase.position.set(0.27, 0.25, 0);
  doorPivot.add(doorBase);
  const doorTop = new THREE.Mesh(new THREE.CircleGeometry(0.27, 18, 0, Math.PI), trimMat);
  doorTop.position.set(0.27, 0.49, 0.028);
  doorPivot.add(doorTop);
  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 8, 8),
    new THREE.MeshStandardMaterial({ color: PALETTE.gold, metalness: 0.88, roughness: 0.22 })
  );
  knob.position.set(0.43, 0.36, 0.045);
  doorPivot.add(knob);
  group.add(doorPivot);

  // 3D Saving Room interior (revealed as door opens & camera glides inside!)
  const interiorRoom = new THREE.Group();
  const roomWalls = new THREE.Mesh(
    new THREE.BoxGeometry(1.76, 1.0, 1.38),
    new THREE.MeshStandardMaterial({
      color: 0x5c3c1e,
      emissive: 0x3b220a,
      emissiveIntensity: 0.65,
      roughness: 0.75,
      side: THREE.BackSide,
    })
  );
  roomWalls.position.set(0, baseY + 0.52, 0);
  interiorRoom.add(roomWalls);

  // Wooden shelf + 8 glowing color-coded envelope jars inside the Saving Room!
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.04, 0.26), trimMat);
  shelf.position.set(0, baseY + 0.46, -0.44);
  interiorRoom.add(shelf);
  const envColors = [0x10b981, 0x8b5cf6, 0x3b82f6, 0xf59e0b, 0xef4444, 0xf97316, 0xec4899, 0x06b6d4];
  envColors.forEach((hex, idx) => {
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.058, 0.14, 10),
      new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 1.15,
        roughness: 0.25,
      })
    );
    jar.position.set(-0.56 + idx * 0.16, baseY + 0.55, -0.44);
    interiorRoom.add(jar);
  });

  // Central treasure coin table inside the Saving Room
  const table = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.24, 12), trimMat);
  table.position.set(0, baseY + 0.12, -0.05);
  interiorRoom.add(table);
  for (let i = 0; i < 4; i++) {
    const c = makeCoin(0.09);
    c.position.set(-0.08 + (i % 2) * 0.14, baseY + 0.255 + Math.floor(i / 2) * 0.035, -0.06 + (i % 2) * 0.06);
    interiorRoom.add(c);
  }
  group.add(interiorRoom);

  // Warm golden interior light & doorway light spill beam (bloom when door opens)
  const interiorLight = new THREE.PointLight(0xffcb70, 0, 5.5, 1.5);
  interiorLight.position.set(0, baseY + 0.55, 0.05);
  group.add(interiorLight);

  const doorBeam = new THREE.Mesh(
    new THREE.ConeGeometry(0.75, 2.2, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffd175,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  doorBeam.rotation.x = Math.PI / 2;
  doorBeam.position.set(0, baseY + 0.36, bodyD / 2 + 1.05);
  group.add(doorBeam);

  // Mullioned round glowing window (`+` crossbars) on the right side & front-left gable!
  const winGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe09c,
    emissive: 0xffb648,
    emissiveIntensity: 2.0,
  });
  const addMullionedWindow = (x: number, y: number, z: number, rotY: number, radius: number) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    wg.add(new THREE.Mesh(new THREE.CircleGeometry(radius, 20), winGlowMat));
    wg.add(new THREE.Mesh(new THREE.TorusGeometry(radius + 0.01, 0.028, 6, 20), trimMat));
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.032, radius * 2, 0.03), trimMat);
    barV.position.z = 0.012;
    const barH = new THREE.Mesh(new THREE.BoxGeometry(radius * 2, 0.032, 0.03), trimMat);
    barH.position.z = 0.012;
    wg.add(barV, barH);
    group.add(wg);
  };
  addMullionedWindow(-0.62, baseY + 0.62, bodyD / 2 + 0.02, 0, 0.17);
  addMullionedWindow(bodyW / 2 + 0.02, baseY + 0.56, 0.1, Math.PI / 2, 0.21);

  // Twin warm hanging lanterns flanking the arched doorway!
  const lanterns: THREE.PointLight[] = [];
  const lanternHalos: THREE.Sprite[] = [];
  for (const lx of [-0.46, 0.46]) {
    const cage = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.17, 0.11),
      new THREE.MeshStandardMaterial({
        color: 0x261a0f,
        emissive: 0xffc15e,
        emissiveIntensity: 1.5,
      })
    );
    cage.position.set(lx, baseY + 0.54, bodyD / 2 + 0.1);
    group.add(cage);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: haloTex,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.position.set(lx, baseY + 0.54, bodyD / 2 + 0.16);
    halo.scale.setScalar(0.95);
    group.add(halo);
    lanternHalos.push(halo);

    const light = new THREE.PointLight(PALETTE.hearth, 2.2, 4.8, 1.7);
    light.position.set(lx, baseY + 0.58, bodyD / 2 + 0.24);
    group.add(light);
    lanterns.push(light);
  }

  return { group, slotY, baseY, lanterns, lanternHalos, doorPivot, interiorLight, doorBeam };
}

// GPU-driven twinkling firefly layer (zero per-frame CPU buffer uploads).
export function makeFireflyLayer(
  count: number,
  colorHex: number,
  baseSize: number,
  spreadX: number,
  spreadZ: number,
  yMin: number,
  yMax: number,
  zOffset: number
): { points: THREE.Points; uniforms: { uTime: { value: number }; uPixelRatio: { value: number } } } {
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const sizes = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * spreadX;
    positions[i * 3 + 1] = yMin + Math.random() * (yMax - yMin);
    positions[i * 3 + 2] = (Math.random() - 0.5) * spreadZ + zOffset;
    phases[i] = Math.random() * Math.PI * 2;
    speeds[i] = 0.55 + Math.random() * 1.1;
    sizes[i] = baseSize * (0.65 + Math.random() * 0.8);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const uniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: 1 },
    uColor: { value: new THREE.Color(colorHex) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aPhase;
      attribute float aSpeed;
      attribute float aSize;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * aSpeed * 0.45 + aPhase) * 0.45;
        p.y += cos(uTime * aSpeed * 0.35 + aPhase * 1.3) * 0.3;
        p.z += sin(uTime * aSpeed * 0.25 + aPhase * 0.7) * 0.3;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float pulse = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * aSpeed * 1.9 + aPhase));
        vAlpha = pulse;
        gl_PointSize = aSize * uPixelRatio * (190.0 / max(1.0, -mv.z));
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = smoothstep(0.5, 0.0, d);
        float core = smoothstep(0.22, 0.0, d);
        vec3 col = mix(uColor, vec3(1.0, 0.98, 0.9), core * 0.7);
        gl_FragColor = vec4(col, glow * glow * vAlpha);
      }
    `,
  });

  return { points: new THREE.Points(geo, mat), uniforms };
}

// Distant misty mountain ridge silhouette behind the bamboo grove.
export function makeMountainRidge(
  width: number,
  peaks: [number, number][],
  colorHex: number,
  zPos: number
): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, 0);
  for (const [px, py] of peaks) {
    s.lineTo(px, py);
  }
  s.lineTo(width / 2, 0);
  s.closePath();
  const mesh = new THREE.Mesh(
    new THREE.ShapeGeometry(s),
    new THREE.MeshBasicMaterial({ color: colorHex, fog: true })
  );
  mesh.position.set(0, -0.5, zPos);
  return mesh;
}

export function HeroScene({ progress }: HeroSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isMobile =
      window.innerWidth < 768 ||
      (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      mount.dataset.failed = 'true';
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.setClearColor(PALETTE.night);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.34;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(PALETTE.fog, 0.036);

    const camera = new THREE.PerspectiveCamera(
      50,
      mount.clientWidth / Math.max(1, mount.clientHeight),
      0.1,
      120
    );

    // Continuous camera rail: wide cinematic grove -> weave through bamboo -> frame the cabin bank.
    const camPath = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.3, 3.3, 13.8),
      new THREE.Vector3(-3.2, 2.8, 8.8),
      new THREE.Vector3(2.5, 2.3, 6.2),
      new THREE.Vector3(0.18, 2.05, 5.15),
    ]);
    const lookPath = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 2.35, -2.5),
      new THREE.Vector3(-0.8, 2.3, -3.4),
      new THREE.Vector3(0.45, 2.05, -0.8),
      new THREE.Vector3(0.02, 1.82, 0),
    ]);
    const camPos = new THREE.Vector3();
    const lookPos = new THREE.Vector3();
    camPath.getPointAt(0, camera.position);

    // Lighting: moonlit twilight hemisphere + silver-blue key + teal rim + warm cabin hearth.
    scene.add(new THREE.HemisphereLight(0x5a8a9a, 0x14301f, 1.7));
    const moonLight = new THREE.DirectionalLight(PALETTE.moonlight, 1.15);
    moonLight.position.set(7, 13, 4);
    scene.add(moonLight);

    const rimLight = new THREE.DirectionalLight(0x4cb8b0, 0.55);
    rimLight.position.set(-8, 6, -7);
    scene.add(rimLight);

    const hearth = new THREE.PointLight(PALETTE.hearth, 6.5, 8.2, 1.65);
    hearth.position.set(0.15, 2.2, 1.45);
    scene.add(hearth);

    // Painterly night sky backdrop + layered misty mountain silhouettes.
    const skyTex = makeSkyTexture();
    const skyPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(130, 62),
      new THREE.MeshBasicMaterial({ map: skyTex, fog: false, depthWrite: false })
    );
    skyPlane.position.set(0, 17, -42);
    scene.add(skyPlane);

    scene.add(
      makeMountainRidge(
        80,
        [
          [-34, 8],
          [-22, 15],
          [-10, 11],
          [2, 17],
          [14, 13],
          [28, 16],
        ],
        0x0b2029,
        -32
      )
    );
    scene.add(
      makeMountainRidge(
        68,
        [
          [-30, 5],
          [-16, 10.5],
          [-4, 6.5],
          [8, 11.5],
          [22, 8],
        ],
        0x0c2728,
        -24
      )
    );

    // Mossy forest floor + moonlit valley water stream on the left-mid clearing.
    const groundTex = makeGroundTexture();
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(38, 44),
      new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.94, metalness: 0.04 })
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    const water = new THREE.Mesh(
      new THREE.CircleGeometry(5.6, 28),
      new THREE.MeshStandardMaterial({
        color: 0x0d2f3a,
        emissive: 0x0b2530,
        emissiveIntensity: 0.5,
        roughness: 0.14,
        metalness: 0.72,
      })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(-4.6, 0.02, -1.6);
    scene.add(water);

    // Layered moon high in the upper-right night sky (matching R01 balance).
    const moonCoreTex = makeGlowTexture(
      'rgba(248, 252, 255, 1)',
      'rgba(212, 235, 255, 0.52)',
      128,
      0.3
    );
    const moonHaloTex = makeGlowTexture(
      'rgba(165, 218, 245, 0.36)',
      'rgba(65, 145, 175, 0.1)',
      128,
      0.48
    );
    const moonHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: moonHaloTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      })
    );
    moonHalo.position.set(7.6, 12.2, -26);
    moonHalo.scale.setScalar(20);
    scene.add(moonHalo);

    const moonSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: moonCoreTex,
        transparent: true,
        opacity: 0.98,
        depthWrite: false,
        fog: false,
      })
    );
    moonSprite.position.set(7.6, 12.2, -25.8);
    moonSprite.scale.setScalar(6.4);
    scene.add(moonSprite);

    // Soft-feathered volumetric moonlight shafts.
    const shaftTex = makeShaftTexture();
    const shaftMat = new THREE.MeshBasicMaterial({
      map: shaftTex,
      transparent: true,
      opacity: 0.075,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shaftGeo = new THREE.CylinderGeometry(0.45, 2.5, 16.5, 12, 1, true);
    for (const [sx, sz, srot] of [
      [-3.5, -4.8, -0.16],
      [0.6, -6.4, -0.14],
      [4.2, -3.8, -0.2],
    ] as const) {
      const shaft = new THREE.Mesh(shaftGeo, shaftMat);
      shaft.position.set(sx, 7.6, sz);
      shaft.rotation.z = srot;
      scene.add(shaft);
    }

    // Drifting ground & valley mist layers.
    const mistTex = makeGlowTexture(
      'rgba(155, 215, 206, 0.4)',
      'rgba(82, 152, 148, 0.13)',
      128
    );
    const mists: { sprite: THREE.Sprite; baseX: number; speed: number; phase: number }[] = [];
    for (const [mx, my, mz, ms, idx] of [
      [-4.6, 0.55, 1.8, 10.5, 0],
      [3.6, 0.45, -2.0, 12, 1],
      [0.0, 0.58, 5.2, 9.5, 2],
      [-2.6, 0.42, -6.6, 13, 3],
      [4.8, 0.5, 3.6, 9, 4],
    ] as const) {
      const m = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: mistTex, transparent: true, opacity: 0.12, depthWrite: false })
      );
      m.position.set(mx, my, mz);
      m.scale.set(ms, ms * 0.34, 1);
      scene.add(m);
      mists.push({ sprite: m, baseX: mx, speed: 0.14 + idx * 0.03, phase: idx * 1.7 });
    }

    // Mossy boulders & forest fern clusters framing the terrace.
    const mossTex = makeMossRockTexture();
    const rockMat = new THREE.MeshStandardMaterial({ map: mossTex, roughness: 0.94 });
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x1d452a, roughness: 0.88 });
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    const bushGeo = new THREE.IcosahedronGeometry(1, 1);
    for (const [rx, rz, rs, idx] of [
      [-2.6, 1.9, 0.62, 0],
      [2.8, 1.4, 0.68, 1],
      [-3.9, -2.4, 0.78, 2],
      [4.2, -2.0, 0.62, 3],
      [-1.7, 3.2, 0.48, 4],
      [2.1, 3.1, 0.56, 5],
      [-5.2, 1.1, 0.72, 6],
      [5.4, 0.5, 0.64, 7],
    ] as const) {
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.position.set(rx, rs * 0.36, rz);
      rock.rotation.set(idx * 0.5, idx * 1.9, 0);
      rock.scale.set(rs * 1.15, rs * 0.56, rs);
      scene.add(rock);
    }
    for (const [bx, bz, bs] of [
      [-2.2, 2.3, 0.62],
      [2.4, 2.0, 0.72],
      [-4.2, -1.1, 0.85],
      [4.4, -0.9, 0.78],
      [1.2, -4.4, 0.85],
      [-3.1, -4.6, 0.74],
      [3.3, -4.7, 0.72],
    ] as const) {
      const bush = new THREE.Mesh(bushGeo, bushMat);
      bush.position.set(bx, bs * 0.3, bz);
      bush.scale.set(bs, bs * 0.48, bs);
      scene.add(bush);
    }

    // Shared bamboo assets with rich foreground framing + varied mid/background grove.
    const bambooShared: BambooShared = {
      stalkMats: [
        new THREE.MeshStandardMaterial({ color: PALETTE.bamboo, roughness: 0.64 }),
        new THREE.MeshStandardMaterial({ color: PALETTE.bambooLight, roughness: 0.58 }),
        new THREE.MeshStandardMaterial({ color: PALETTE.bambooDark, roughness: 0.74 }),
      ],
      ringMat: new THREE.MeshStandardMaterial({ color: PALETTE.bambooDark, roughness: 0.8 }),
      leafMat: new THREE.MeshStandardMaterial({
        color: PALETTE.leaf,
        roughness: 0.74,
        side: THREE.DoubleSide,
      }),
      leafGeo: makeLeaf(),
      unitCyl: new THREE.CylinderGeometry(0.92, 1, 1, 7),
      unitTorus: new THREE.TorusGeometry(1, 0.16, 5, 10),
    };

    const stalks: { g: THREE.Group; phase: number; speed: number }[] = [];
    const bambooSpots: [number, number, number, number, number, number, number][] = [
      // Foreground framing columns (close left & right, R01 cinema framing).
      [-5.6, 6.4, 9.6, 0.18, 0.4, -0.18, 1],
      [-6.5, 5.2, 9.2, 0.16, 0.32, -0.12, 0],
      [5.8, 6.1, 9.8, 0.18, -0.45, -0.16, 1],
      [6.8, 4.9, 9.0, 0.16, -0.35, -0.1, 0],
      [-7.4, 2.2, 8.6, 0.15, 0.35, 0.1, 0],
      [7.3, 2.4, 8.8, 0.15, -0.4, 0.15, 0],
      // Mid-ground grove.
      [-5.3, -2.2, 8.6, 0.16, 0.25, -0.15, 0],
      [-4.1, -4.1, 9.8, 0.19, 0.18, 0.2, 1],
      [-6.3, -5.4, 8.8, 0.17, -0.22, -0.1, 2],
      [-3.3, -6.4, 10.6, 0.2, 0.3, -0.12, 0],
      [-6.9, -1.0, 7.2, 0.13, 0.4, 0.1, 1],
      [-4.9, -7.8, 10.0, 0.18, -0.18, 0.22, 2],
      [5.4, -2.6, 8.5, 0.16, -0.28, -0.14, 0],
      [4.2, -4.5, 9.8, 0.19, -0.2, 0.18, 1],
      [6.4, -5.1, 7.8, 0.14, 0.25, -0.12, 2],
      [3.5, -6.7, 10.4, 0.2, -0.32, -0.1, 0],
      [7.0, -1.2, 7.0, 0.12, -0.42, 0.12, 1],
      [5.1, -7.9, 9.6, 0.17, 0.22, 0.2, 2],
      // Deep background grove silhouettes.
      [-2.3, -9.2, 9.6, 0.16, 0.15, 0.1, 2],
      [2.1, -9.4, 9.8, 0.16, -0.15, 0.12, 2],
      [0.2, -10.8, 10.2, 0.18, 0.12, -0.08, 2],
    ];
    for (let i = 0; i < bambooSpots.length; i++) {
      const [x, z, h, r, lx, lz, v] = bambooSpots[i];
      const g = makeBamboo(h, r, lx, lz, v, bambooShared);
      g.position.set(x, 0, z);
      g.rotation.y = (i * 1.618) % (Math.PI * 2);
      scene.add(g);
      stalks.push({ g, phase: i * 0.9, speed: 0.48 + (i % 5) * 0.08 });
    }

    // Two depth layers of GPU-twinkling golden/chartreuse fireflies.
    const ffNear = makeFireflyLayer(isMobile ? 24 : 46, 0xffe07d, 0.36, 14, 14, 0.5, 4.6, 1.5);
    const ffFar = makeFireflyLayer(isMobile ? 28 : 58, 0xc4f5a8, 0.23, 24, 20, 0.9, 7.0, -4.5);
    ffNear.uniforms.uPixelRatio.value = dpr;
    ffFar.uniforms.uPixelRatio.value = dpr;
    scene.add(ffNear.points, ffFar.points);

    // Crisp starry night sky high above the mountains.
    const starCount = isMobile ? 120 : 240;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 90;
      starPos[i * 3 + 1] = 10 + Math.random() * 30;
      starPos[i * 3 + 2] = -24 - Math.random() * 32;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    scene.add(
      new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({
          color: 0xc8e0ff,
          size: 0.085,
          transparent: true,
          opacity: 0.72,
          fog: false,
        })
      )
    );

    // Handcrafted gabled timber cabin bank on mossy terrace.
    const haloTex = makeGlowTexture(
      'rgba(255, 215, 130, 0.95)',
      'rgba(255, 175, 75, 0.25)',
      64
    );
    const woodTex = makeWoodPlankTexture();
    const roofTex = makeRoofShingleTexture();
    const bank = makeBank(haloTex, woodTex, roofTex, mossTex);
    scene.add(bank.group);

    // Impact spark glint at the brass roof coin slot.
    const glintTex = makeGlowTexture(
      'rgba(255, 248, 210, 1)',
      'rgba(255, 208, 100, 0.42)',
      64
    );
    const slotFlash = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glintTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    slotFlash.position.set(0, bank.slotY + 0.08, 0.08);
    slotFlash.scale.setScalar(1.2);
    scene.add(slotFlash);
    let slotFlashEnergy = 0;

    // Periodic shimmer glint over the coin stacks.
    const pileGlint = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glintTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    pileGlint.position.set(1.22, bank.baseY + 0.35, 1.05);
    pileGlint.scale.setScalar(0.85);
    scene.add(pileGlint);

    // Embossed gold coin stacks resting right on the mossy terrace ledge!
    const pile = new THREE.Group();
    const starterPositions: [number, number, number][] = [
      // Neatly stacked column + scattered foreground coins (R01 vibe).
      [1.22, bank.baseY + 0.04, 0.88],
      [1.22, bank.baseY + 0.095, 0.88],
      [1.22, bank.baseY + 0.15, 0.88],
      [0.86, bank.baseY + 0.04, 1.18],
      [0.54, bank.baseY + 0.04, 1.32],
      [-0.78, bank.baseY + 0.04, 1.24],
    ];
    for (let i = 0; i < starterPositions.length; i++) {
      const [px, py, pz] = starterPositions[i];
      const c = makeCoin(0.22);
      c.position.set(px, py, pz);
      c.rotation.y = i * 0.9;
      pile.add(c);
    }
    scene.add(pile);

    const growthTargets: [number, number, number][] = [
      [1.22, bank.baseY + 0.205, 0.88],
      [0.86, bank.baseY + 0.095, 1.18],
      [1.22, bank.baseY + 0.26, 0.88],
      [0.86, bank.baseY + 0.15, 1.18],
    ];
    const growthCoins = growthTargets.map(([gx, gy, gz], i) => {
      const c = makeCoin(0.22);
      c.position.set(gx, gy, gz);
      c.rotation.y = i * 1.4;
      c.scale.setScalar(0.001);
      c.visible = false;
      c.userData.pop = 0;
      c.userData.active = false;
      pile.add(c);
      return c;
    });

    // Iridescent blue morpho butterfly + soft blue aura halo.
    const dorsalTex = makeMorphoWingTexture(true);
    const ventralTex = makeMorphoWingTexture(false);
    const blueHaloTex = makeGlowTexture(
      'rgba(80, 195, 255, 0.72)',
      'rgba(28, 110, 255, 0.2)',
      64
    );
    const bf = makeButterfly(dorsalTex, ventralTex, blueHaloTex);
    scene.add(bf.group);

    // Canopy drop coins: parabolic arc -> bounce-settle at slot -> slide in + grow stack.
    interface DropCoin {
      g: THREE.Group;
      threshold: number;
      start: THREE.Vector3;
      state: 'idle' | 'arc' | 'bounce' | 'done';
      timer: number;
      growthIndex: number;
    }
    const dropCoins: DropCoin[] = [
      {
        g: makeCoin(0.25),
        threshold: 0.3,
        start: new THREE.Vector3(-1.5, 7.8, -1.6),
        state: 'idle',
        timer: 0,
        growthIndex: 0,
      },
      {
        g: makeCoin(0.25),
        threshold: 0.48,
        start: new THREE.Vector3(1.6, 8.2, -1.3),
        state: 'idle',
        timer: 0,
        growthIndex: 1,
      },
      {
        g: makeCoin(0.25),
        threshold: 0.66,
        start: new THREE.Vector3(-0.8, 7.5, -1.0),
        state: 'idle',
        timer: 0,
        growthIndex: 2,
      },
    ];
    for (const dc of dropCoins) {
      dc.g.visible = false;
      scene.add(dc.g);
    }

    const carriedCoin = bf.coin;
    let carriedState: 'held' | 'arc' | 'bounce' | 'done' = 'held';
    let carriedTimer = 0;
    const carriedStart = new THREE.Vector3();

    const flightPath = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-3.8, 2.9, 3.2),
        new THREE.Vector3(-1.1, 3.75, 1.4),
        new THREE.Vector3(3.1, 3.05, 2.2),
        new THREE.Vector3(3.8, 2.45, -2.0),
        new THREE.Vector3(0.4, 3.5, -3.2),
        new THREE.Vector3(-3.4, 2.6, -1.2),
      ],
      true,
      'catmullrom',
      0.55
    );

    const pointer = { x: 0, y: 0 };
    const onPointer = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });

    const onResize = () => {
      const w = mount.clientWidth;
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let elapsed = 0;
    const tmpV = new THREE.Vector3();
    const tmpT = new THREE.Vector3();
    const tmpLook = new THREE.Vector3();
    // Perched gracefully on the left gabled roof slope, clear of desktop & mobile UI.
    const perchPos = new THREE.Vector3(-0.66, bank.slotY - 0.34, 0.52);
    const perchQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.24, 0.88, -0.18));
    const flightQuat = new THREE.Quaternion();
    const slotCenter = new THREE.Vector3(0, bank.slotY + 0.04, 0.04);

    renderer.setAnimationLoop(() => {
      if (document.hidden) {
        clock.getDelta();
        return;
      }

      const dt = Math.min(clock.getDelta(), 0.05);
      elapsed += dt;
      const t = elapsed;
      const p = THREE.MathUtils.clamp(progress.current, 0, 1);

      ffNear.uniforms.uTime.value = t;
      ffFar.uniforms.uTime.value = t;

      for (const s of stalks) {
        s.g.rotation.z = Math.sin(t * s.speed + s.phase) * 0.022;
        s.g.rotation.x = Math.cos(t * s.speed * 0.78 + s.phase) * 0.011;
      }

      const land = THREE.MathUtils.smoothstep(p, 0.58, 0.92);
      const u = (t * 0.042) % 1;
      flightPath.getPointAt(u, tmpV);
      flightPath.getTangentAt(u, tmpT);
      tmpV.y += Math.sin(t * 2.2) * 0.16;

      const approachLift = Math.sin(land * Math.PI) * 0.45;
      bf.group.position.lerpVectors(tmpV, perchPos, land);
      bf.group.position.y += approachLift;
      bf.group.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.72, land));

      tmpLook.copy(tmpV).add(tmpT);
      bf.group.lookAt(tmpLook);
      flightQuat.copy(bf.group.quaternion);
      bf.group.quaternion.slerpQuaternions(
        flightQuat,
        perchQuat,
        THREE.MathUtils.smoothstep(land, 0.45, 1.0)
      );

      const flapSpeed = THREE.MathUtils.lerp(13.5, 1.65, land);
      const flapAmp = THREE.MathUtils.lerp(0.88, 0.28, land);
      const flapBase = THREE.MathUtils.lerp(0.18, 0.86, land);
      const foreFlap = Math.sin(t * flapSpeed) * flapAmp + flapBase;
      const hindFlap = Math.sin(t * flapSpeed - 0.24) * (flapAmp * 0.86) + flapBase * 0.92;

      bf.leftFore.rotation.z = foreFlap;
      bf.rightFore.rotation.z = -foreFlap;
      bf.leftHind.rotation.z = hindFlap;
      bf.rightHind.rotation.z = -hindFlap;
      bf.aura.intensity = THREE.MathUtils.lerp(1.9, 1.35, land) + Math.sin(t * 2.4) * 0.18;
      bf.halo.material.opacity = 0.28 + Math.sin(t * 2.4) * 0.06;

      if (p < 0.1) {
        for (const dc of dropCoins) {
          dc.state = 'idle';
          dc.timer = 0;
          dc.g.visible = false;
          dc.g.scale.setScalar(0.25);
        }
        if (carriedState !== 'held') {
          carriedState = 'held';
          carriedTimer = 0;
          if (carriedCoin.parent !== bf.group) {
            scene.remove(carriedCoin);
            bf.group.add(carriedCoin);
          }
          carriedCoin.position.set(0, -0.22, -0.08);
          carriedCoin.rotation.set(0.35, 0, 0.15);
          carriedCoin.scale.setScalar(0.25);
          carriedCoin.visible = true;
        }
        for (const gc of growthCoins) {
          gc.visible = false;
          gc.userData.active = false;
          gc.userData.pop = 0;
          gc.scale.setScalar(0.001);
        }
      }

      for (const dc of dropCoins) {
        if (dc.state === 'idle' && p > dc.threshold) {
          dc.state = 'arc';
          dc.timer = 0;
          dc.g.visible = true;
          dc.g.position.copy(dc.start);
          dc.g.scale.setScalar(0.25);
        }
        if (dc.state === 'arc') {
          dc.timer += dt * 1.15;
          const k = Math.min(dc.timer, 1);
          dc.g.position.lerpVectors(dc.start, slotCenter, k * k);
          dc.g.position.y += Math.sin(k * Math.PI) * 0.9;
          dc.g.rotation.y += dt * 11;
          dc.g.rotation.x += dt * 6;
          if (k >= 1) {
            dc.state = 'bounce';
            dc.timer = 0;
            plink();
            slotFlashEnergy = 1.0;
          }
        } else if (dc.state === 'bounce') {
          dc.timer += dt * 2.4;
          const b = Math.min(dc.timer, 1);
          if (b < 0.45) {
            const hop = Math.sin((b / 0.45) * Math.PI) * 0.24;
            dc.g.position.set(0, bank.slotY + 0.04 + hop, 0.04);
            dc.g.rotation.y += dt * 9;
          } else {
            const sink = (b - 0.45) / 0.55;
            dc.g.position.set(0, bank.slotY + 0.04 - sink * 0.18, 0.04);
            dc.g.scale.setScalar(0.25 * (1 - sink * 0.85));
          }
          if (b >= 1) {
            dc.state = 'done';
            dc.g.visible = false;
            const gc = growthCoins[dc.growthIndex];
            if (gc) {
              gc.visible = true;
              gc.userData.active = true;
            }
          }
        }
      }

      if (carriedState === 'held' && land > 0.78) {
        carriedState = 'arc';
        carriedTimer = 0;
        carriedCoin.getWorldPosition(carriedStart);
        bf.group.remove(carriedCoin);
        carriedCoin.position.copy(carriedStart);
        scene.add(carriedCoin);
      }
      if (carriedState === 'arc') {
        carriedTimer += dt * 1.45;
        const k = Math.min(carriedTimer, 1);
        carriedCoin.position.lerpVectors(carriedStart, slotCenter, k * k);
        carriedCoin.position.y += Math.sin(k * Math.PI) * 0.42;
        carriedCoin.position.z += Math.sin(k * Math.PI) * 0.25;
        carriedCoin.rotation.y += dt * 12;
        carriedCoin.rotation.z += dt * 5;
        if (k >= 1) {
          carriedState = 'bounce';
          carriedTimer = 0;
          plink();
          slotFlashEnergy = 1.25;
        }
      } else if (carriedState === 'bounce') {
        carriedTimer += dt * 2.2;
        const b = Math.min(carriedTimer, 1);
        if (b < 0.4) {
          const hop = Math.sin((b / 0.4) * Math.PI) * 0.2;
          carriedCoin.position.set(0, bank.slotY + 0.04 + hop, 0.04);
          carriedCoin.rotation.y += dt * 8;
        } else {
          const sink = (b - 0.4) / 0.6;
          carriedCoin.position.set(0, bank.slotY + 0.04 - sink * 0.18, 0.04);
          carriedCoin.scale.setScalar(0.25 * (1 - sink * 0.85));
        }
        if (b >= 1) {
          carriedState = 'done';
          carriedCoin.visible = false;
          const gc = growthCoins[3];
          if (gc) {
            gc.visible = true;
            gc.userData.active = true;
          }
        }
      }

      for (const gc of growthCoins) {
        if (gc.userData.active && (gc.userData.pop as number) < 1) {
          gc.userData.pop = Math.min(1, (gc.userData.pop as number) + dt * 3.4);
          const v = gc.userData.pop as number;
          gc.scale.setScalar(0.22 * v * (1 + Math.sin(v * Math.PI) * 0.28));
        }
      }

      if (slotFlashEnergy > 0.01) {
        slotFlashEnergy = Math.max(0, slotFlashEnergy - dt * 2.8);
        slotFlash.material.opacity = Math.min(1, slotFlashEnergy);
        slotFlash.scale.setScalar(0.75 + (1 - slotFlashEnergy) * 0.95);
      } else {
        slotFlash.material.opacity = 0;
      }

      // Responsive camera rail for desktop & narrow/mobile portrait framing.
      const narrow = camera.aspect < 0.85;
      const zPad = narrow ? THREE.MathUtils.lerp(2.2, 1.35, p) : 0;
      const yPad = narrow ? THREE.MathUtils.lerp(0.2, -0.06, p) : 0;
      const lookYPad = narrow ? THREE.MathUtils.lerp(0.15, -0.14, p) : 0;

      camPath.getPointAt(p, camPos);
      lookPath.getPointAt(p, lookPos);

      const lerpAlpha = 1 - Math.exp(-5.5 * dt);
      const px = narrow ? 0 : pointer.x * 0.45;
      const py = narrow ? 0 : pointer.y * 0.22;

      camera.position.x += (camPos.x + px - camera.position.x) * lerpAlpha;
      camera.position.y += (camPos.y + yPad - py - camera.position.y) * lerpAlpha;
      camera.position.z += (camPos.z + zPad - camera.position.z) * lerpAlpha;

      lookPos.y += lookYPad;
      camera.lookAt(lookPos);

      // Twin lantern warm flicker, drifting mist, and coin shimmer.
      const flickerA = Math.sin(t * 8.5) * 0.24 + Math.sin(t * 21.3) * 0.12;
      const flickerB = Math.sin(t * 9.1 + 1.4) * 0.22 + Math.sin(t * 19.7) * 0.1;
      bank.lanterns[0].intensity = 2.2 + flickerA;
      bank.lanterns[1].intensity = 2.2 + flickerB;
      bank.lanternHalos[0].material.opacity = 0.52 + flickerA * 0.16;
      bank.lanternHalos[1].material.opacity = 0.52 + flickerB * 0.16;

      for (const m of mists) {
        m.sprite.position.x = m.baseX + Math.sin(t * m.speed + m.phase) * 0.95;
      }

      const glintCycle = (t % 3.6) / 3.6;
      pileGlint.material.opacity =
        glintCycle < 0.14 ? Math.sin((glintCycle / 0.14) * Math.PI) * 0.92 : 0;

      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('resize', onResize);
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      dorsalTex.dispose();
      ventralTex.dispose();
      blueHaloTex.dispose();
      skyTex.dispose();
      groundTex.dispose();
      woodTex.dispose();
      roofTex.dispose();
      mossTex.dispose();
      moonCoreTex.dispose();
      moonHaloTex.dispose();
      shaftTex.dispose();
      mistTex.dispose();
      haloTex.dispose();
      glintTex.dispose();
      coinGeoCache.faceTex?.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Sprite) {
          if ('geometry' in obj && obj.geometry) obj.geometry.dispose();
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else if (m) m.dispose();
        }
      });
      coinGeoCache.disc = undefined;
      coinGeoCache.rim = undefined;
      coinGeoCache.faceMat = undefined;
      coinGeoCache.edgeMat = undefined;
      coinGeoCache.faceTex = undefined;
      renderer.dispose();
    };
  }, [progress]);

  return <div ref={mountRef} className="hero-scene" aria-hidden="true" />;
}
