import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { chime, plink, setJourneyAudio, unlockFanfare } from './sound';
import { STASH_SB, SB_LEAD } from './journey';
import {
  PALETTE,
  coinGeoCache,
  makeBank,
  makeButterfly,
  makeCoin,
  makeFireflyLayer,
  makeGlowTexture,
  makeLeaf,
  makeMorphoWingTexture,
  makeMossRockTexture,
  makeMountainRidge,
  makeRoofShingleTexture,
  makeShaftTexture,
  makeSkyTexture,
  makeWoodPlankTexture,
} from './HeroScene';

// The long scroll journey. No text: the scroll tells the story. A blue morpho
// butterfly carries gold coins through five scenes and hides each one in a
// different stash around the bamboo: a hollow bamboo, a mossy stump by the
// stream, a lantern in the canopy, a stone shrine under a torii, and finally
// the home cabin. 100% procedural, no external assets.

interface JourneySceneProps {
  progress: { current: number };
  entering?: { current: boolean };
  onEnterComplete?: () => void;
}

const sstep = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tiling mossy floor (no radial vignette so it repeats cleanly).
function makeFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#10281d';
  ctx.fillRect(0, 0, 256, 256);
  const r = rng(7);
  for (let i = 0; i < 900; i++) {
    const x = r() * 256;
    const y = r() * 256;
    const rad = 1 + r() * 4;
    ctx.fillStyle = r() > 0.55 ? 'rgba(70,138,84,0.10)' : 'rgba(3,10,8,0.16)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 26);
  return tex;
}

interface Sway {
  uTime: { value: number };
  uAmp: { value: number };
}

function addSway(mat: THREE.Material, sway: Sway) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sway.uTime;
    shader.uniforms.uAmp = sway.uAmp;
    shader.vertexShader = 'uniform float uTime;\nuniform float uAmp;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      #ifdef USE_INSTANCING
        float swayH = max(0.0, (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y);
        float swayPh = instanceMatrix[3].x * 0.61 + instanceMatrix[3].z * 0.43;
        mvPosition.x += sin(uTime * 0.7 + swayPh) * swayH * uAmp;
        mvPosition.z += cos(uTime * 0.55 + swayPh * 1.3) * swayH * uAmp * 0.6;
        gl_Position = projectionMatrix * mvPosition;
      #endif`
    );
  };
}

interface StalkSpec {
  x: number;
  z: number;
  h: number;
  r: number;
  lx: number;
  lz: number;
  tone: number;
}

// One InstancedMesh each for stalk segments, node rings and leaves: thousands of
// bamboo pieces in three draw calls.
function buildForest(specs: StalkSpec[], leafGeo: THREE.BufferGeometry, sway: Sway) {
  let segTotal = 0;
  let leafTotal = 0;
  for (const s of specs) {
    const n = Math.max(5, Math.ceil(s.h / 1.2));
    segTotal += n;
    leafTotal += Math.max(0, Math.floor(n * 0.5)) * 3;
  }
  const cylGeo = new THREE.CylinderGeometry(0.92, 1, 1, 7);
  const ringGeo = new THREE.TorusGeometry(1, 0.16, 5, 10);
  const stalkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62 });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.74,
    side: THREE.DoubleSide,
  });
  for (const m of [stalkMat, ringMat, leafMat]) addSway(m, sway);

  const cyl = new THREE.InstancedMesh(cylGeo, stalkMat, segTotal);
  const ring = new THREE.InstancedMesh(ringGeo, ringMat, segTotal);
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, Math.max(1, leafTotal));
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  const r = rng(11);
  let si = 0;
  let li = 0;
  for (const s of specs) {
    const n = Math.max(5, Math.ceil(s.h / 1.2));
    const segH = s.h / n;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const rad = s.r * (1 - t * 0.34);
      const off = t * t;
      const ox = s.x + s.lx * off;
      const oz = s.z + s.lz * off;
      o.position.set(ox, segH * (i + 0.5), oz);
      o.rotation.set(s.lz * 0.03 * t, 0, -s.lx * 0.03 * t);
      o.scale.set(rad, segH * 0.97, rad);
      o.updateMatrix();
      cyl.setMatrixAt(si, o.matrix);
      col.setHSL(0.34 + (s.tone - 0.5) * 0.05, 0.42 + s.tone * 0.12, 0.2 + s.tone * 0.13 + (i % 2) * 0.012);
      cyl.setColorAt(si, col);

      o.position.set(ox, segH * (i + 1), oz);
      o.rotation.set(Math.PI / 2, 0, 0);
      o.scale.set(rad * 1.07, rad * 1.07, rad * 1.25);
      o.updateMatrix();
      ring.setMatrixAt(si, o.matrix);
      col.setHSL(0.3, 0.4, 0.12 + s.tone * 0.05);
      ring.setColorAt(si, col);
      si++;

      if (i >= Math.floor(n * 0.5)) {
        for (let j = 0; j < 3; j++) {
          o.position.set(ox, segH * (i + 0.92), oz);
          o.rotation.set(0, r() * Math.PI * 2, -0.3 - r() * 0.5);
          o.scale.setScalar(0.85 + r() * 0.8);
          o.updateMatrix();
          leaves.setMatrixAt(li, o.matrix);
          col.setHSL(0.33 + r() * 0.04, 0.45, 0.18 + r() * 0.12);
          leaves.setColorAt(li, col);
          li++;
        }
      }
    }
  }
  cyl.count = si;
  ring.count = si;
  leaves.count = li;
  for (const m of [cyl, ring, leaves]) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.frustumCulled = false;
  }
  return { meshes: [cyl, ring, leaves], mats: [stalkMat, ringMat, leafMat], geos: [cylGeo, ringGeo] };
}

type CoinState = 'idle' | 'fly' | 'sink' | 'done';

interface Stash {
  sb: number;
  group: THREE.Group;
  slot: THREE.Object3D;
  light: THREE.PointLight;
  halo: THREE.Sprite;
  hover: THREE.Vector3;
  counters: THREE.Group[];
  coin: THREE.Group;
  state: CoinState;
  t: number;
  start: THREE.Vector3;
  flash: number;
  popT: number[];
  update?: (t: number) => void;
}

export function JourneyScene({ progress, entering, onEnterComplete }: JourneySceneProps) {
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
    renderer.toneMappingExposure = 1.3;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(PALETTE.fog, 0.034);
    const camera = new THREE.PerspectiveCamera(
      50,
      mount.clientWidth / Math.max(1, mount.clientHeight),
      0.1,
      140
    );

    // ── Route: the butterfly's dancing flight over, under & around bamboo ──
    const route = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.0, 2.2, 16),
        new THREE.Vector3(1.1, 1.35, 9),    // dive UNDER arch 1
        new THREE.Vector3(-1.0, 2.9, 2),    // soar OVER fallen bamboo 1
        new THREE.Vector3(1.3, 2.0, -5),    // weave AROUND right pillar
        new THREE.Vector3(-1.3, 1.4, -12),  // dive UNDER arch 2
        new THREE.Vector3(0.9, 2.6, -19),   // soar OVER stream & culm
        new THREE.Vector3(-0.9, 1.7, -26),  // weave AROUND left pillar
        new THREE.Vector3(1.1, 4.6, -33),   // climb into canopy
        new THREE.Vector3(-1.0, 8.2, -40),  // dance through high canopy
        new THREE.Vector3(0.9, 9.0, -46),   // weave over high arch
        new THREE.Vector3(-0.6, 5.4, -52),  // swoop down through mist
        new THREE.Vector3(0.9, 2.6, -58),   // glide under torii
        new THREE.Vector3(-0.5, 2.2, -64),  // final approach
        new THREE.Vector3(0.0, 2.1, -69),   // home cabin clearing
      ],
      false,
      'catmullrom',
      0.5
    );
    const camOffsets = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.85, 3.3),
      new THREE.Vector3(-1.6, 0.65, 2.8),
      new THREE.Vector3(1.4, 1.0, 3.2),
      new THREE.Vector3(2.0, 0.65, 2.6),
      new THREE.Vector3(-1.5, 0.9, 3.0),
      new THREE.Vector3(1.7, 0.45, 3.0),
      new THREE.Vector3(-1.8, 0.35, 3.2),
      new THREE.Vector3(1.5, 0.5, 3.0),
      new THREE.Vector3(-1.6, 0.6, 3.0),
      new THREE.Vector3(0.4, 0.45, 3.5),
      new THREE.Vector3(0, 0.2, 4.4),
    ]);

    // ── Lights ───────────────────────────────────────────────────────
    const hemi = new THREE.HemisphereLight(0x5a8a9a, 0x14301f, 1.6);
    scene.add(hemi);
    const moonLight = new THREE.DirectionalLight(PALETTE.moonlight, 1.1);
    scene.add(moonLight, moonLight.target);
    const rimLight = new THREE.DirectionalLight(0x4cb8b0, 0.5);
    scene.add(rimLight, rimLight.target);

    // ── Sky dome follows the camera so the moon is always far away ────
    const skyGroup = new THREE.Group();
    scene.add(skyGroup);
    const skyTex = makeSkyTexture();
    const skyPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(150, 70),
      new THREE.MeshBasicMaterial({ map: skyTex, fog: false, depthWrite: false })
    );
    skyPlane.position.set(0, 18, -50);
    skyGroup.add(skyPlane);
    const moonCoreTex = makeGlowTexture('rgba(248,252,255,1)', 'rgba(212,235,255,0.52)', 128, 0.3);
    const moonHaloTex = makeGlowTexture('rgba(165,218,245,0.36)', 'rgba(65,145,175,0.1)', 128, 0.48);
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
    moonHalo.position.set(9, 14, -44);
    moonHalo.scale.setScalar(26);
    const moonDisc = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: moonCoreTex, transparent: true, depthWrite: false, fog: false })
    );
    moonDisc.position.set(9, 14, -43.8);
    moonDisc.scale.setScalar(8);
    skyGroup.add(moonHalo, moonDisc);
    skyGroup.add(makeMountainRidge(110, [[-46, 9], [-30, 17], [-14, 12], [2, 19], [18, 14], [38, 18]], 0x0b2029, -40));
    skyGroup.add(makeMountainRidge(96, [[-42, 6], [-24, 12], [-8, 8], [10, 13], [30, 9]], 0x0c2728, -32));
    const starCount = isMobile ? 140 : 260;
    const starPos = new Float32Array(starCount * 3);
    const sr = rng(5);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (sr() - 0.5) * 120;
      starPos[i * 3 + 1] = 12 + sr() * 34;
      starPos[i * 3 + 2] = -46 - sr() * 10;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    skyGroup.add(
      new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: 0xc8e0ff, size: 0.12, transparent: true, opacity: 0.75, fog: false })
      )
    );

    // ── Ground ───────────────────────────────────────────────────────
    const floorTex = makeFloorTexture();
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 150),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.95, metalness: 0.03 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0, -30);
    scene.add(ground);

    const at = (u: number) => route.getPointAt(THREE.MathUtils.clamp(u, 0, 1));

    // ── Stream with moon glints and stepping stones (scene 2) ─────────
    const streamC = at(0.255);
    const waterUniforms = { uTime: { value: 0 } };
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 9, 1, 1),
      new THREE.ShaderMaterial({
        uniforms: waterUniforms,
        transparent: true,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `
          uniform float uTime; varying vec2 vUv;
          void main(){
            vec2 p = vec2(vUv.x * 60.0, vUv.y * 9.0);
            float n = sin(p.x*1.3 + uTime*0.8) * sin(p.y*2.1 - uTime*1.1);
            float n2 = sin(p.x*3.1 - uTime*1.4 + p.y) * sin(p.y*4.3 + uTime*0.9);
            vec3 base = mix(vec3(0.02,0.09,0.12), vec3(0.06,0.22,0.28), 0.5 + 0.5*n);
            float glint = pow(max(0.0, n2), 14.0) * 1.1 + pow(max(0.0, n), 20.0) * 0.5;
            float edge = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
            gl_FragColor = vec4(base + vec3(0.7,0.85,1.0)*glint, 0.92 * edge);
          }`,
      })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(streamC.x, 0.05, streamC.z);
    scene.add(water);
    const stoneGeo = new THREE.CylinderGeometry(0.5, 0.58, 0.18, 9);
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3b4743, roughness: 0.95 });
    const mossTex = makeMossRockTexture();
    for (let i = 0; i < 8; i++) {
      const st = new THREE.Mesh(stoneGeo, stoneMat);
      st.position.set(streamC.x + Math.sin(i * 1.7) * 0.5, 0.1, streamC.z - 3.6 + i * 1.03);
      st.scale.set(1 + (i % 3) * 0.2, 1, 1 + ((i + 1) % 3) * 0.2);
      scene.add(st);
    }

    // ── Bamboo forest (instanced) ────────────────────────────────────
    const sway: Sway = { uTime: { value: 0 }, uAmp: { value: 0.012 } };
    const leafGeo = makeLeaf();
    const rr = rng(21);
    const stashAnchors = STASH_SB.map((s) => at(s));
    const specs: StalkSpec[] = [];
    const stalkCount = isMobile ? 150 : 250;
    for (let i = 0; i < stalkCount; i++) {
      const u = rr();
      const pt = at(u);
      const side = rr() < 0.5 ? -1 : 1;
      const lateral = 2.6 + Math.pow(rr(), 1.5) * (rr() < 0.3 ? 20 : 9);
      const x = pt.x + side * lateral;
      const z = pt.z + (rr() - 0.5) * 3.2;
      const inWater = Math.abs(z - streamC.z) < 4.6;
      const nearStash = stashAnchors.some((a) => Math.hypot(a.x - x, a.z - z) < 1.7);
      if (inWater || nearStash) continue;
      const canopy = u > 0.4 && u < 0.7;
      const h = canopy ? 17 + rr() * 9 : 8 + rr() * 5;
      specs.push({
        x,
        z,
        h,
        r: 0.13 + rr() * 0.1 + (canopy ? 0.04 : 0),
        lx: (rr() - 0.5) * 0.8,
        lz: (rr() - 0.5) * 0.6,
        tone: rr(),
      });
    }
    const forest = buildForest(specs, leafGeo, sway);
    forest.meshes.forEach((m) => scene.add(m));

    // ── Hero bamboo arches, fallen culms & slalom stalks for over/under/around flight ──
    const heroBambooMat = new THREE.MeshStandardMaterial({ color: 0x3f8449, roughness: 0.52 });
    const heroNodeMat = new THREE.MeshStandardMaterial({ color: 0x1b4524, roughness: 0.78 });
    const addBambooArch = (u: number, archHeight: number, span: number, tiltZ = 0) => {
      const p = at(u);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(p.x - span, 0, p.z + tiltZ),
        new THREE.Vector3(p.x - span * 0.55, p.y + archHeight * 0.75, p.z + tiltZ * 0.4),
        new THREE.Vector3(p.x, p.y + archHeight, p.z),
        new THREE.Vector3(p.x + span * 0.55, p.y + archHeight * 0.75, p.z - tiltZ * 0.4),
        new THREE.Vector3(p.x + span, 0, p.z - tiltZ),
      ]);
      const archMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.14, 7, false), heroBambooMat);
      scene.add(archMesh);
      // Bamboo node rings along the arch
      for (let k = 0.15; k <= 0.85; k += 0.175) {
        const pt = curve.getPointAt(k);
        const tan = curve.getTangentAt(k);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.028, 5, 10), heroNodeMat);
        ring.position.copy(pt);
        ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
        scene.add(ring);
      }
    };
    const addFallenBamboo = (u: number, yBelow: number, span: number) => {
      const p = at(u);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(p.x - span, Math.max(0.2, p.y - yBelow - 0.5), p.z + 0.6),
        new THREE.Vector3(p.x, Math.max(0.5, p.y - yBelow), p.z),
        new THREE.Vector3(p.x + span, Math.max(0.2, p.y - yBelow - 0.35), p.z - 0.6),
      ]);
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.16, 7, false), heroBambooMat);
      scene.add(mesh);
    };
    const addSlalomStalk = (u: number, offsetX: number, h: number) => {
      const p = at(u);
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, h, 8), heroBambooMat);
      stalk.position.set(p.x + offsetX, h * 0.5, p.z);
      scene.add(stalk);
      for (let y = 1.0; y < h; y += 1.4) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 5, 10), heroNodeMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(p.x + offsetX, y, p.z);
        scene.add(ring);
      }
    };
    // Butterfly flies UNDER these arches, OVER fallen culms, and AROUND slalom stalks
    addBambooArch(0.08, 1.05, 3.2, 0.4);
    addFallenBamboo(0.18, 0.85, 3.6);
    addSlalomStalk(0.24, 0.25, 10);
    addBambooArch(0.30, 0.95, 3.0, -0.5);
    addFallenBamboo(0.40, 0.9, 3.8);
    addSlalomStalk(0.46, -0.3, 12);
    addBambooArch(0.62, 1.35, 3.8, 0.5);
    addBambooArch(0.80, 1.15, 3.4, -0.35);

    // Foreground fronds: big dark silhouettes that slide past the lens.
    const frondCount = isMobile ? 80 : 160;
    const frondMat = new THREE.MeshStandardMaterial({
      color: 0x16402a,
      roughness: 0.8,
      side: THREE.DoubleSide,
    });
    const fronds = new THREE.InstancedMesh(leafGeo, frondMat, frondCount);
    const fo = new THREE.Object3D();
    const fr = rng(33);
    for (let i = 0; i < frondCount; i++) {
      // Keep foreground fronds out of the final home-cabin clearing (u > 0.88)
      const pt = at(fr() * 0.88);
      const side = fr() < 0.5 ? -1 : 1;
      fo.position.set(pt.x + side * (2.0 + fr() * 2.6), 0.2 + fr() * 2.8 + (pt.y > 4 ? pt.y - 1.5 : 0), pt.z + (fr() - 0.5) * 3);
      fo.rotation.set(fr() * 0.8 - 0.4, fr() * Math.PI * 2, -0.2 - fr() * 0.9);
      fo.scale.setScalar(1.8 + fr() * 2.6);
      fo.updateMatrix();
      fronds.setMatrixAt(i, fo.matrix);
    }
    fronds.frustumCulled = false;
    scene.add(fronds);

    // Mossy boulders and ferns along the whole route.
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    const rockMat = new THREE.MeshStandardMaterial({ map: mossTex, roughness: 0.95 });
    const rockCount = isMobile ? 50 : 90;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    const bushGeo = new THREE.IcosahedronGeometry(1, 1);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x1d452a, roughness: 0.88 });
    const bushCount = isMobile ? 70 : 130;
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
    const ro = new THREE.Object3D();
    const rg = rng(44);
    for (let i = 0; i < rockCount; i++) {
      const pt = at(rg());
      const s = 0.3 + rg() * 0.8;
      ro.position.set(pt.x + (rg() < 0.5 ? -1 : 1) * (1.6 + rg() * 6), s * 0.3, pt.z + (rg() - 0.5) * 2);
      ro.rotation.set(rg() * 3, rg() * 3, 0);
      ro.scale.set(s * 1.2, s * 0.6, s);
      ro.updateMatrix();
      rocks.setMatrixAt(i, ro.matrix);
    }
    for (let i = 0; i < bushCount; i++) {
      const pt = at(rg());
      const s = 0.4 + rg() * 0.8;
      ro.position.set(pt.x + (rg() < 0.5 ? -1 : 1) * (1.4 + rg() * 7), s * 0.28, pt.z + (rg() - 0.5) * 2);
      ro.rotation.set(0, rg() * 3, 0);
      ro.scale.set(s, s * 0.5, s);
      ro.updateMatrix();
      bushes.setMatrixAt(i, ro.matrix);
    }
    scene.add(rocks, bushes);

    // Glowing blue flowers by the stream.
    const flowerGeo = new THREE.SphereGeometry(0.07, 6, 6);
    const flowerMat = new THREE.MeshBasicMaterial({ color: 0x78d4ff });
    const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, 70);
    for (let i = 0; i < 70; i++) {
      ro.position.set(streamC.x + (rg() - 0.5) * 18, 0.08 + rg() * 0.35, streamC.z + (rg() < 0.5 ? -1 : 1) * (4.7 + rg() * 3));
      ro.rotation.set(0, 0, 0);
      ro.scale.setScalar(0.6 + rg() * 0.9);
      ro.updateMatrix();
      flowers.setMatrixAt(i, ro.matrix);
    }
    scene.add(flowers);

    // ── Mist banks, canopy sea and light shafts ──────────────────────
    const mistTex = makeGlowTexture('rgba(155,215,206,0.4)', 'rgba(82,152,148,0.13)', 128);
    const mists: { s: THREE.Sprite; bx: number; sp: number; ph: number }[] = [];
    const mr = rng(55);
    for (let i = 0; i < 34; i++) {
      const u = mr();
      const pt = at(u);
      const canopyBand = u > 0.4 && u < 0.7;
      const y = canopyBand ? 3 + mr() * 5.5 : 0.5 + mr() * 0.7;
      const m = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: mistTex, transparent: true, opacity: canopyBand ? 0.16 : 0.12, depthWrite: false })
      );
      const size = 9 + mr() * 8;
      m.position.set(pt.x + (mr() - 0.5) * 8, y, pt.z + (mr() - 0.5) * 6);
      m.scale.set(size, size * 0.34, 1);
      scene.add(m);
      mists.push({ s: m, bx: m.position.x, sp: 0.12 + mr() * 0.1, ph: mr() * 6 });
    }
    const shaftTex = makeShaftTexture();
    const shaftMat = new THREE.MeshBasicMaterial({
      map: shaftTex,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shaftGeo = new THREE.CylinderGeometry(0.5, 2.6, 18, 12, 1, true);
    for (let i = 0; i < 10; i++) {
      const pt = at(0.05 + i * 0.095);
      const shaft = new THREE.Mesh(shaftGeo, shaftMat);
      shaft.position.set(pt.x + (i % 2 ? 3.6 : -3.6), 8, pt.z - 2);
      shaft.rotation.z = i % 2 ? -0.2 : 0.2;
      scene.add(shaft);
    }

    // ── Fireflies: two long layers plus a swarm at every stash ───────
    const ffNear = makeFireflyLayer(isMobile ? 70 : 150, 0xffe07d, 0.36, 30, 96, 0.5, 5.5, -26);
    const ffFar = makeFireflyLayer(isMobile ? 90 : 220, 0xc4f5a8, 0.23, 46, 96, 0.8, 11, -26);
    const ffUniforms = [ffNear.uniforms, ffFar.uniforms];
    scene.add(ffNear.points, ffFar.points);
    const swarms: ReturnType<typeof makeFireflyLayer>[] = [];
    stashAnchors.forEach((a) => {
      const sw = makeFireflyLayer(isMobile ? 12 : 26, 0xffd777, 0.3, 4, 4, 0.6, 3.4, a.z);
      sw.points.position.x = a.x;
      scene.add(sw.points);
      swarms.push(sw);
      ffUniforms.push(sw.uniforms);
    });
    ffUniforms.forEach((u) => (u.uPixelRatio.value = dpr));

    // ── Shared textures / sprites ────────────────────────────────────
    const haloTex = makeGlowTexture('rgba(255,215,130,0.95)', 'rgba(255,175,75,0.25)', 64);
    const glintTex = makeGlowTexture('rgba(255,248,210,1)', 'rgba(255,208,100,0.42)', 64);
    const woodTex = makeWoodPlankTexture();
    const roofTex = makeRoofShingleTexture();
    const goldMat = new THREE.MeshStandardMaterial({ color: PALETTE.gold, metalness: 0.82, roughness: 0.28 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x090604, roughness: 1 });
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0x4d8c52, roughness: 0.55 });
    const ringMatLocal = new THREE.MeshStandardMaterial({ color: 0x1f4a2a, roughness: 0.8 });
    const warmEmissive = new THREE.MeshStandardMaterial({
      color: 0xffd48a,
      emissive: 0xffa83a,
      emissiveIntensity: 1.8,
    });

    const finish = (
      sb: number,
      group: THREE.Group,
      slotLocal: THREE.Vector3,
      hover: THREE.Vector3,
      counterLocals: THREE.Vector3[],
      lightColor: number
    ): Stash => {
      const slot = new THREE.Object3D();
      slot.position.copy(slotLocal);
      group.add(slot);
      const light = new THREE.PointLight(lightColor, 1.6, 6.5, 1.7);
      light.position.copy(slotLocal).add(new THREE.Vector3(0, 0.2, 0.6));
      group.add(light);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glintTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      halo.position.copy(slotLocal);
      halo.scale.setScalar(1.3);
      group.add(halo);
      const counters = counterLocals.map((p, i) => {
        const c = makeCoin(0.2);
        c.position.copy(p);
        c.rotation.y = i * 1.3;
        c.visible = false;
        c.scale.setScalar(0.001);
        group.add(c);
        return c;
      });
      const coin = makeCoin(0.25);
      coin.visible = false;
      scene.add(coin);
      scene.add(group);
      return {
        sb,
        group,
        slot,
        light,
        halo,
        hover,
        counters,
        coin,
        state: 'idle',
        t: 0,
        start: new THREE.Vector3(),
        flash: 0,
        popT: counters.map(() => -1),
      };
    };

    const stashes: Stash[] = [];

    // 1. Hollow bamboo bank
    {
      const a = at(STASH_SB[0]);
      const g = new THREE.Group();
      g.position.set(a.x + 2.1, 0, a.z);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 2.7, 10), bambooMat);
      trunk.position.y = 1.35;
      g.add(trunk);
      for (const y of [0.5, 1.1, 1.7, 2.35]) {
        const rg2 = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.05, 6, 14), ringMatLocal);
        rg2.rotation.x = Math.PI / 2;
        rg2.position.y = y;
        g.add(rg2);
      }
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.06), goldMat);
      frame.position.set(0, 1.9, 0.31);
      g.add(frame);
      const hole = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.08), darkMat);
      hole.position.set(0, 1.9, 0.33);
      g.add(hole);
      const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.02), warmEmissive);
      glowStrip.position.set(0, 1.83, 0.34);
      g.add(glowStrip);
      for (let i = 0; i < 6; i++) {
        const lf = new THREE.Mesh(leafGeo, frondMat);
        lf.position.set(0, 2.7, 0);
        lf.rotation.set(0, (i / 6) * Math.PI * 2, -0.7);
        lf.scale.setScalar(1.1);
        g.add(lf);
      }
      const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.95, 0.18, 12), new THREE.MeshStandardMaterial({ map: mossTex, roughness: 0.95 }));
      mound.position.y = 0.05;
      g.add(mound);
      stashes.push(
        finish(STASH_SB[0], g, new THREE.Vector3(0, 1.92, 0.36), new THREE.Vector3(-0.7, 0.55, 0.95),
          [new THREE.Vector3(0.45, 0.2, 0.55), new THREE.Vector3(0.7, 0.2, 0.35), new THREE.Vector3(0.58, 0.32, 0.45)], 0xffbe5c)
      );
    }

    // 2. Mossy stump bank by the stream
    {
      const a = at(STASH_SB[1]);
      const g = new THREE.Group();
      g.position.set(a.x - 2.2, 0, a.z);
      const barkMat = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.95 });
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.9, 1.05, 12), barkMat);
      stump.position.y = 0.52;
      g.add(stump);
      for (let i = 0; i < 6; i++) {
        const root = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.7, 5), barkMat);
        const ang = (i / 6) * Math.PI * 2;
        root.position.set(Math.cos(ang) * 0.85, 0.12, Math.sin(ang) * 0.85);
        root.rotation.set(Math.sin(ang) * 1.2, 0, -Math.cos(ang) * 1.2);
        g.add(root);
      }
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.1, 12), new THREE.MeshStandardMaterial({ map: mossTex, roughness: 0.95 }));
      cap.position.y = 1.08;
      g.add(cap);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.06), warmEmissive);
      door.position.set(0, 0.42, 0.78);
      g.add(door);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.2), goldMat);
      plate.position.set(0, 1.16, 0.12);
      g.add(plate);
      const slotHole = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.06, 0.07), darkMat);
      slotHole.position.set(0, 1.17, 0.12);
      g.add(slotHole);
      const shroomMat = new THREE.MeshBasicMaterial({ color: 0x8be6ff });
      for (let i = 0; i < 5; i++) {
        const sh = new THREE.Mesh(new THREE.SphereGeometry(0.09 + (i % 3) * 0.03, 8, 6), shroomMat);
        sh.scale.y = 0.55;
        sh.position.set(-0.9 + i * 0.18, 0.1, 0.7 - i * 0.05);
        g.add(sh);
      }
      stashes.push(
        finish(STASH_SB[1], g, new THREE.Vector3(0, 1.2, 0.12), new THREE.Vector3(0.75, 0.6, 0.95),
          [new THREE.Vector3(-0.5, 0.1, 1.1), new THREE.Vector3(-0.2, 0.1, 1.3), new THREE.Vector3(-0.38, 0.22, 1.18)], 0x8bd8ff)
      );
    }

    // 3. Hanging lantern bank in the canopy, hung from an arching bamboo
    {
      const a = at(STASH_SB[2]);
      const hang = new THREE.Vector3(a.x + 1.5, a.y + 1.9, a.z);
      const g = new THREE.Group();
      g.position.copy(hang);
      const arch = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(hang.x + 3.4, 0, hang.z - 0.3),
            new THREE.Vector3(hang.x + 3.1, hang.y * 0.55, hang.z - 0.1),
            new THREE.Vector3(hang.x + 1.6, hang.y * 0.95, hang.z),
            new THREE.Vector3(hang.x, hang.y + 0.15, hang.z),
          ]),
          24,
          0.1,
          6,
          false
        ),
        bambooMat
      );
      scene.add(arch);
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.3, 4), new THREE.MeshStandardMaterial({ color: 0x6b5638 }));
      rope.position.y = -0.65;
      g.add(rope);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.85, 10, 1, true), warmEmissive);
      body.material = new THREE.MeshStandardMaterial({
        color: 0xffd48a,
        emissive: 0xffa83a,
        emissiveIntensity: 1.5,
        side: THREE.DoubleSide,
      });
      body.position.y = -1.75;
      g.add(body);
      for (let i = 0; i < 8; i++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.9, 0.035), ringMatLocal);
        const ang = (i / 8) * Math.PI * 2;
        rib.position.set(Math.cos(ang) * 0.41, -1.75, Math.sin(ang) * 0.41);
        g.add(rib);
      }
      const capRoof = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.3, 10), new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.8 }));
      capRoof.position.y = -1.18;
      g.add(capRoof);
      const capPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.05, 10), goldMat);
      capPlate.position.y = -1.0;
      g.add(capPlate);
      const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 10), ringMatLocal);
      bottom.position.y = -2.2;
      g.add(bottom);
      const st = finish(STASH_SB[2], g, new THREE.Vector3(0, -0.96, 0), new THREE.Vector3(-0.75, 0.6, 0.95),
        [new THREE.Vector3(0, -2.35, 0.1), new THREE.Vector3(0.18, -2.35, -0.1), new THREE.Vector3(-0.16, -2.4, 0.0)], 0xffbe5c);
      st.update = (t: number) => {
        g.rotation.z = Math.sin(t * 0.9) * 0.05;
        g.rotation.x = Math.cos(t * 0.7) * 0.03;
      };
      stashes.push(st);
    }

    // 4. Stone shrine lantern under a bamboo torii
    {
      const a = at(STASH_SB[3]);
      const g = new THREE.Group();
      g.position.set(a.x + 1.9, 0, a.z);
      const stoneM = new THREE.MeshStandardMaterial({ map: mossTex, roughness: 0.9 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.25, 8), stoneM);
      base.position.y = 0.12;
      g.add(base);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.8, 8), stoneM);
      pillar.position.y = 0.65;
      g.add(pillar);
      const fire = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.5, 0.72), stoneM);
      fire.position.y = 1.3;
      g.add(fire);
      for (const [x, z, ry] of [[0, 0.37, 0], [0, -0.37, Math.PI], [0.37, 0, Math.PI / 2], [-0.37, 0, -Math.PI / 2]] as const) {
        const w = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.3), warmEmissive);
        w.position.set(x, 1.3, z);
        w.rotation.y = ry;
        g.add(w);
      }
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.42, 4), stoneM);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 1.78;
      g.add(roof);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), goldMat);
      finial.position.y = 2.06;
      g.add(finial);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.16), goldMat);
      plate.position.set(0, 1.62, 0.42);
      plate.rotation.x = -0.4;
      g.add(plate);
      const slotHole = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.06), darkMat);
      slotHole.position.set(0, 1.63, 0.44);
      slotHole.rotation.x = -0.4;
      g.add(slotHole);
      // Torii gate straddling the route.
      const toriiMat = new THREE.MeshStandardMaterial({ color: 0x7a3a22, roughness: 0.7 });
      for (const sx of [-1.9, 1.9]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 3.6, 8), toriiMat);
        post.position.set(a.x + sx, 1.8, a.z - 0.4);
        scene.add(post);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.2, 0.26), toriiMat);
      beam.position.set(a.x, 3.55, a.z - 0.4);
      scene.add(beam);
      const beam2 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 0.2), toriiMat);
      beam2.position.set(a.x, 3.05, a.z - 0.4);
      scene.add(beam2);
      stashes.push(
        finish(STASH_SB[3], g, new THREE.Vector3(0, 1.66, 0.44), new THREE.Vector3(-0.8, 0.5, 1.0),
          [new THREE.Vector3(0.5, 0.3, 0.6), new THREE.Vector3(0.75, 0.3, 0.4), new THREE.Vector3(0.62, 0.42, 0.5)], 0xffbe5c)
      );
    }

    // 5. Home cabin bank (the finale)
    const endPt = at(1);
    const bank = makeBank(haloTex, woodTex, roofTex, mossTex);
    bank.group.position.set(endPt.x, 0, endPt.z - 3.6);
    {
      const starter: [number, number, number][] = [
        [1.22, bank.baseY + 0.04, 0.88],
        [1.22, bank.baseY + 0.095, 0.88],
        [0.86, bank.baseY + 0.04, 1.18],
        [-0.78, bank.baseY + 0.04, 1.24],
      ];
      starter.forEach(([x, y, z], i) => {
        const c = makeCoin(0.22);
        c.position.set(x, y, z);
        c.rotation.y = i * 0.9;
        bank.group.add(c);
      });
      stashes.push(
        finish(STASH_SB[4], bank.group, new THREE.Vector3(0, bank.slotY + 0.04, 0.04), new THREE.Vector3(-0.8, 0.55, 1.0),
          [new THREE.Vector3(1.22, bank.baseY + 0.15, 0.88), new THREE.Vector3(0.86, bank.baseY + 0.095, 1.18), new THREE.Vector3(1.22, bank.baseY + 0.205, 0.88)], 0xffbe5c)
      );
    }
    const cabinStash = stashes[4];

    // ── The butterfly ────────────────────────────────────────────────
    const dorsalTex = makeMorphoWingTexture(true);
    const ventralTex = makeMorphoWingTexture(false);
    const blueHaloTex = makeGlowTexture('rgba(80,195,255,0.72)', 'rgba(28,110,255,0.2)', 64);
    const bf = makeButterfly(dorsalTex, ventralTex, blueHaloTex);
    scene.add(bf.group);
    const carried = bf.coin;
    let carriedScale = 0.25;
    let lastDepositAt = -10;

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

    // Scene mood: [p, fog hex, density, exposure, hemisphere intensity]
    const moods: [number, number, number, number, number][] = [
      [0.0, 0x07181b, 0.036, 1.3, 1.6],
      [0.28, 0x082026, 0.03, 1.32, 1.7],
      [0.52, 0x0d2f3c, 0.02, 1.42, 2.0],
      [0.72, 0x071a1c, 0.04, 1.28, 1.5],
      [1.0, 0x0b1e18, 0.034, 1.32, 1.65],
    ];
    const fogColor = new THREE.Color();
    const c1 = new THREE.Color();
    const c2 = new THREE.Color();

    const clock = new THREE.Clock();
    let elapsed = 0;
    let pS = 0;
    let prevP = 0;
    let energy = 0;
    let audioTimer = 0;
    const bpos = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    const tmp2 = new THREE.Vector3();
    const look = new THREE.Vector3();
    const slotW = new THREE.Vector3();
    const camPos = new THREE.Vector3();
    const perchPos = new THREE.Vector3();
    const perchQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.24, 0.88, -0.18));
    const flyQuat = new THREE.Quaternion();
    let enterT = 0;
    let enterStarted = false;
    let enterFinished = false;
    let magicDoorOpen = 0;
    let magicDoorPlayed = false;
    const enterCamStart = new THREE.Vector3();
    const enterBfPath = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.66, bank.slotY - 0.34, 0.52).add(bank.group.position),
      new THREE.Vector3(-0.42, bank.baseY + 1.15, 1.85).add(bank.group.position),
      new THREE.Vector3(0.0, bank.baseY + 0.52, 1.15).add(bank.group.position),
      new THREE.Vector3(0.0, bank.baseY + 0.58, 0.12).add(bank.group.position),
      new THREE.Vector3(0.06, bank.baseY + 0.62, -0.22).add(bank.group.position),
    ]);
    const enterRoomCamEnd = new THREE.Vector3(0, bank.baseY + 0.56, 0.52).add(bank.group.position);
    const enterRoomLook = new THREE.Vector3(0, bank.baseY + 0.52, -0.46).add(bank.group.position);
    const enterDoorLook = new THREE.Vector3(0, bank.baseY + 0.48, 0.74).add(bank.group.position);

    renderer.setAnimationLoop(() => {
      if (document.hidden) {
        clock.getDelta();
        return;
      }
      const dt = Math.min(clock.getDelta(), 0.05);
      elapsed += dt;
      const t = elapsed;
      const pRaw = THREE.MathUtils.clamp(progress.current, 0, 1);
      pS += (pRaw - pS) * (1 - Math.exp(-5 * dt));
      const p = pS;
      const vel = Math.abs(p - prevP) / Math.max(dt, 0.001);
      prevP = p;
      energy += (Math.min(1, vel * 14) - energy) * (1 - Math.exp(-3 * dt));
      sway.uTime.value = t;
      sway.uAmp.value = 0.011 + energy * 0.02;
      waterUniforms.uTime.value = t;
      ffUniforms.forEach((u) => (u.uTime.value = t));

      // ── PIN Unlocked: House door swings open, butterfly flies into the 3D Saving Room ──
      if (entering?.current) {
        if (!enterStarted) {
          enterStarted = true;
          enterCamStart.copy(camera.position);
          unlockFanfare();
        }
        enterT = Math.min(1, enterT + dt / 2.65);

        // 1. Arched wooden door is already open (or finishes opening smoothly) + warm golden interior light blooms
        const doorK = Math.max(magicDoorOpen, sstep(0.0, 0.38, enterT));
        bank.doorPivot.rotation.y = -doorK * 1.95;
        bank.interiorLight.intensity = doorK * 9.5;
        const beamMat = bank.doorBeam.material as THREE.MeshBasicMaterial;
        beamMat.opacity = doorK * (1 - sstep(0.65, 0.95, enterT)) * 0.44;

        // 2. Blue morpho lifts off roof and flies gracefully straight through the open door
        const bfK = sstep(0.18, 0.76, enterT);
        enterBfPath.getPointAt(bfK, bpos);
        enterBfPath.getTangentAt(bfK, tmp2);
        bpos.y += Math.sin(t * 9) * 0.04 * (1 - sstep(0.75, 1.0, enterT));
        bf.group.position.copy(bpos);
        tmp.copy(bpos).multiplyScalar(2).sub(tmp.clone().copy(bpos).add(tmp2));
        bf.group.lookAt(tmp);
        bf.group.scale.setScalar(THREE.MathUtils.lerp(0.72, 0.34, bfK));
        const enterFlap = Math.sin(t * 17) * 0.92 + 0.2;
        bf.leftFore.rotation.z = enterFlap;
        bf.rightFore.rotation.z = -enterFlap;
        bf.leftHind.rotation.z = enterFlap * 0.85;
        bf.rightHind.rotation.z = -enterFlap * 0.85;
        bf.aura.intensity = 2.4;
        carried.visible = false;

        // 3. Camera glides right through the open arched doorway into the 3D Saving Room
        const camK = sstep(0.34, 1.0, enterT);
        const camEase = camK * camK * (3 - 2 * camK);
        camera.position.lerpVectors(enterCamStart, enterRoomCamEnd, camEase);
        tmp.lerpVectors(enterDoorLook, enterRoomLook, sstep(0.45, 0.92, enterT));
        camera.lookAt(tmp);

        if (enterT >= 0.98 && !enterFinished) {
          enterFinished = true;
          onEnterComplete?.();
        }
        renderer.render(scene, camera);
        return;
      }

      // Butterfly flight along the route: dancing figure-8 weaves over, under & around bamboo.
      const sb = THREE.MathUtils.clamp(p + SB_LEAD, 0, 1);
      route.getPointAt(sb, bpos);
      route.getTangentAt(sb, tmp2);
      const danceAmp = 1 - sstep(0.84, 0.94, p);
      bpos.x += Math.sin(t * 1.15 + sb * 34) * 0.58 * danceAmp;
      bpos.y += (Math.sin(t * 2.1 + sb * 20) * 0.24 + 0.14) * danceAmp;
      bpos.z += Math.cos(t * 0.75) * 0.22 * danceAmp;
      look.copy(bpos).add(tmp2);

      // Hover at whichever stash is nearest in progress.
      let hoverW = 0;
      let hoverStash: Stash | null = null;
      for (const s of stashes) {
        s.slot.getWorldPosition(slotW);
        const d = Math.abs(sb - s.sb);
        const w = 1 - sstep(0.01, 0.04, d);
        if (w > hoverW) {
          hoverW = w;
          hoverStash = s;
        }
      }
      if (hoverStash && hoverW > 0) {
        hoverStash.slot.getWorldPosition(slotW);
        tmp.copy(slotW).add(hoverStash.hover);
        tmp.x += Math.sin(t * 2.1) * 0.06;
        tmp.y += Math.sin(t * 3.2) * 0.05;
        bpos.lerp(tmp, hoverW);
        look.lerp(slotW, hoverW);
      }

      // Final landing on the cabin roof after dropping the coin.
      const land = sstep(0.90, 0.96, p);
      perchPos.set(-0.66, bank.slotY - 0.34, 0.52).add(bank.group.position);
      bpos.lerp(perchPos, land);

      bf.group.position.copy(bpos);
      tmp.copy(bpos).multiplyScalar(2).sub(look); // head is -z, so aim the tail away from the target
      bf.group.lookAt(tmp);
      flyQuat.copy(bf.group.quaternion);
      bf.group.quaternion.slerpQuaternions(flyQuat, perchQuat, sstep(0.4, 1, land));
      bf.group.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.72, land));

      const flapSpeed = THREE.MathUtils.lerp(11 + hoverW * 4 + energy * 3, 1.65, land);
      const flapAmp = THREE.MathUtils.lerp(0.88, 0.28, land);
      const flapBase = THREE.MathUtils.lerp(0.18, 0.86, land);
      const fore = Math.sin(t * flapSpeed) * flapAmp + flapBase;
      const hind = Math.sin(t * flapSpeed - 0.24) * flapAmp * 0.86 + flapBase * 0.92;
      bf.leftFore.rotation.z = fore;
      bf.rightFore.rotation.z = -fore;
      bf.leftHind.rotation.z = hind;
      bf.rightHind.rotation.z = -hind;
      bf.aura.intensity = THREE.MathUtils.lerp(2.0, 1.3, land) + Math.sin(t * 2.4) * 0.18;
      bf.halo.material.opacity = 0.28 + Math.sin(t * 2.4) * 0.06;

      // Coin deposit state machine, one per stash.
      let anyActive = false;
      stashes.forEach((s, i) => {
        s.slot.getWorldPosition(slotW);
        if (s.state === 'idle' && sb >= s.sb - 0.003) {
          s.state = 'fly';
          s.t = 0;
          carried.getWorldPosition(s.start);
          s.coin.visible = true;
          s.coin.scale.setScalar(0.25);
          s.coin.position.copy(s.start);
        } else if (s.state !== 'idle' && sb < s.sb - 0.03) {
          s.state = 'idle';
          s.coin.visible = false;
          s.counters.forEach((c, j) => {
            c.visible = false;
            c.scale.setScalar(0.001);
            s.popT[j] = -1;
          });
        }
        if (s.state === 'fly') {
          anyActive = true;
          s.t += dt / 0.85;
          const k = Math.min(1, s.t);
          s.coin.position.lerpVectors(s.start, slotW, k * k * (3 - 2 * k));
          s.coin.position.y += Math.sin(k * Math.PI) * 0.5;
          s.coin.rotation.y += dt * 12;
          s.coin.rotation.x += dt * 5;
          if (k >= 1) {
            s.state = 'sink';
            s.t = 0;
            plink();
            chime(i);
            s.flash = 1;
            lastDepositAt = t;
            s.counters.forEach((_, j) => (s.popT[j] = -j * 0.14));
          }
        } else if (s.state === 'sink') {
          anyActive = true;
          s.t += dt / 0.45;
          const k = Math.min(1, s.t);
          s.coin.position.copy(slotW);
          s.coin.position.y -= k * 0.22;
          s.coin.scale.setScalar(0.25 * (1 - k * 0.85));
          if (k >= 1) {
            s.state = 'done';
            s.coin.visible = false;
          }
        }
        // counter coins pop onto the little pile
        s.counters.forEach((c, j) => {
          if (s.popT[j] > -1 || (s.state === 'sink' || s.state === 'done')) {
            if (s.popT[j] < 1) {
              s.popT[j] = Math.min(1, s.popT[j] + dt * 3.2);
              const v = Math.max(0, s.popT[j]);
              c.visible = v > 0;
              c.scale.setScalar(0.2 * v * (1 + Math.sin(v * Math.PI) * 0.3));
            }
          }
        });
        if (s.flash > 0.01) {
          s.flash = Math.max(0, s.flash - dt * 2.2);
          s.halo.material.opacity = Math.min(1, s.flash);
          s.halo.scale.setScalar(0.9 + (1 - s.flash) * 1.1);
          s.light.intensity = 1.6 + s.flash * 3;
        } else {
          s.halo.material.opacity = 0;
          s.light.intensity = 1.6 + Math.sin(t * 7 + i) * 0.2;
        }
        s.update?.(t);
      });
      const finalStarted = cabinStash.state !== 'idle';
      const wantCoin = !anyActive && !finalStarted && t - lastDepositAt > 0.9;
      carriedScale += ((wantCoin ? 0.25 : 0.001) - carriedScale) * (1 - Math.exp(-9 * dt));
      carried.visible = carriedScale > 0.01;
      carried.scale.setScalar(Math.max(0.001, carriedScale));

      // Cabin lanterns flicker + magical auto-door-open once the coin drops into the house!
      const shouldOpenDoor =
        cabinStash.state === 'sink' || cabinStash.state === 'done' || p >= 0.925;
      const doorTarget = shouldOpenDoor ? 1 : 0;
      if (shouldOpenDoor && !magicDoorPlayed) {
        magicDoorPlayed = true;
        unlockFanfare();
      } else if (p < 0.85) {
        magicDoorPlayed = false;
      }
      magicDoorOpen += (doorTarget - magicDoorOpen) * (1 - Math.exp(-3.4 * dt));
      bank.doorPivot.rotation.y = -magicDoorOpen * 1.95;
      bank.interiorLight.intensity = magicDoorOpen * 9.5;
      const magicBeamMat = bank.doorBeam.material as THREE.MeshBasicMaterial;
      magicBeamMat.opacity = magicDoorOpen * (0.4 + Math.sin(t * 3.1) * 0.04);

      bank.lanterns.forEach((l, i) => {
        l.intensity = 2.2 + Math.sin(t * (8.5 + i) + i) * 0.24 + Math.sin(t * 21 + i) * 0.1;
      });
      bank.lanternHalos.forEach((h, i) => {
        h.material.opacity = 0.52 + Math.sin(t * (8.5 + i) + i) * 0.05;
      });

      // Camera: follows behind the butterfly, centered cleanly on narrow portrait mobile viewports.
      const narrow = camera.aspect < 0.85;
      camera.fov = narrow ? 62 : 50;
      camera.updateProjectionMatrix();
      route.getPointAt(THREE.MathUtils.clamp(p - 0.035, 0, 1), camPos);
      camOffsets.getPointAt(p, tmp);
      if (narrow) {
        tmp.x *= 0.38;
        tmp.z += 1.05;
        tmp.y += 0.22;
      }
      camPos.add(tmp);
      // Gently glide closer to the open glowing doorway at the very end of the scroll
      const finaleZoom = sstep(0.93, 1.0, p);
      if (finaleZoom > 0) {
        camPos.z -= finaleZoom * (narrow ? 0.95 : 0.7);
        camPos.y -= finaleZoom * 0.18;
      }
      camPos.x += Math.sin(t * 0.5) * 0.04 + (narrow ? 0 : pointer.x * 0.35);
      camPos.y += narrow ? 0 : -pointer.y * 0.16;
      const ka = 1 - Math.exp(-6 * dt);
      camera.position.lerp(camPos, ka);
      route.getPointAt(Math.min(1, sb + 0.045), tmp2);
      tmp.copy(bpos).lerp(tmp2, narrow ? 0.25 : 0.35);
      if (hoverStash && hoverW > 0) {
        hoverStash.slot.getWorldPosition(slotW);
        tmp.lerp(slotW, hoverW * 0.55);
      }
      if (finaleZoom > 0) {
        tmp.lerp(enterDoorLook, finaleZoom * 0.85);
      }
      camera.lookAt(tmp);

      // Environment follows the camera / mood.
      skyGroup.position.set(camera.position.x, 0, camera.position.z);
      moonLight.position.set(camera.position.x + 7, 13, camera.position.z + 4);
      moonLight.target.position.copy(camera.position);
      rimLight.position.set(camera.position.x - 8, 6, camera.position.z - 7);
      rimLight.target.position.copy(camera.position);
      let mi = 0;
      while (mi < moods.length - 2 && p > moods[mi + 1][0]) mi++;
      const m0 = moods[mi];
      const m1 = moods[mi + 1];
      const mk = THREE.MathUtils.clamp((p - m0[0]) / (m1[0] - m0[0]), 0, 1);
      fogColor.copy(c1.setHex(m0[1])).lerp(c2.setHex(m1[1]), mk);
      (scene.fog as THREE.FogExp2).color.copy(fogColor);
      (scene.fog as THREE.FogExp2).density = THREE.MathUtils.lerp(m0[2], m1[2], mk);
      renderer.toneMappingExposure = THREE.MathUtils.lerp(m0[3], m1[3], mk);
      hemi.intensity = THREE.MathUtils.lerp(m0[4], m1[4], mk);
      renderer.setClearColor(fogColor);

      for (const m of mists) m.s.position.x = m.bx + Math.sin(t * m.sp + m.ph) * 1.2;

      audioTimer += dt;
      if (audioTimer > 0.1) {
        audioTimer = 0;
        setJourneyAudio(p, energy);
      }

      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('resize', onResize);
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
      [skyTex, moonCoreTex, moonHaloTex, floorTex, mossTex, mistTex, shaftTex, haloTex, glintTex, woodTex, roofTex, dorsalTex, ventralTex, blueHaloTex].forEach((tx) => tx.dispose());
      coinGeoCache.faceTex?.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Sprite || obj instanceof THREE.InstancedMesh) {
          if ('geometry' in obj && obj.geometry) obj.geometry.dispose();
          const mat = obj.material;
          if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
          else if (mat) mat.dispose();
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
