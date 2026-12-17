import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { Category } from '../api';
import {
  PALETTE,
  makeButterfly,
  makeCoin,
  makeFireflyLayer,
  makeGlowTexture,
  makeMorphoWingTexture,
  makeWoodPlankTexture,
} from './HeroScene';

interface SavingRoomSceneProps {
  categories: Category[];
  total: number;
}

// Interactive 3D Saving Room inside the wooden cabin:
// Warm timber interior, moonlit arched window looking out at bamboo silhouettes,
// flickering brass lanterns, live 3D gold coin stacks scaled to every envelope's
// real balance, and the iridescent blue morpho butterfly hovering inside.
export function SavingRoomScene({ categories, total }: SavingRoomSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);

  // Build a stable signature so Three.js only rebuilds stacks when amounts change
  const balanceKey = categories.map((c) => `${c.id}:${Math.round(c.amount)}`).join('|');

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isMobile = window.innerWidth < 768;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(mount.clientWidth, Math.max(1, mount.clientHeight));
    renderer.setClearColor(0x0b120e);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.28;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0c1410, 0.055);

    const aspect = mount.clientWidth / Math.max(1, mount.clientHeight);
    const camera = new THREE.PerspectiveCamera(aspect < 1.1 ? 52 : 42, aspect, 0.1, 40);
    camera.position.set(0, 2.05, 5.1);

    // ── Warm Cabin Lighting ───────────────────────────────────────────
    const hemi = new THREE.HemisphereLight(0x88b4cc, 0x2a1c10, 0.9);
    scene.add(hemi);

    const lanternLeft = new THREE.PointLight(0xffb452, 5.2, 11, 1.5);
    lanternLeft.position.set(-2.9, 2.35, 0.4);
    scene.add(lanternLeft);

    const lanternRight = new THREE.PointLight(0xffb452, 5.2, 11, 1.5);
    lanternRight.position.set(2.9, 2.35, 0.4);
    scene.add(lanternRight);

    const moonFill = new THREE.DirectionalLight(0x9ed4ff, 0.9);
    moonFill.position.set(0.6, 3.2, -4.5);
    scene.add(moonFill);

    // ── Cabin Interior Architecture ──────────────────────────────────
    const woodTex = makeWoodPlankTexture();
    woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
    woodTex.repeat.set(3, 2);
    const wallMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      color: 0x5c3e26,
      roughness: 0.86,
      metalness: 0.05,
    });
    const tableMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      color: 0x452d1a,
      roughness: 0.72,
      metalness: 0.08,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x2c1b0f,
      roughness: 0.82,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: PALETTE.gold,
      metalness: 0.85,
      roughness: 0.25,
    });
    const warmGlassMat = new THREE.MeshStandardMaterial({
      color: 0xffe0a0,
      emissive: 0xffa638,
      emissiveIntensity: 2.1,
    });

    // Floor & Back Wall
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), wallMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 0.5);
    scene.add(floor);

    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), wallMat);
    backWall.position.set(0, 3.2, -2.2);
    scene.add(backWall);

    // Timber beams framing the room
    for (const bx of [-3.6, 3.6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 6.4, 0.28), trimMat);
      post.position.set(bx, 3.2, -2.05);
      scene.add(post);
    }
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.28, 0.32), trimMat);
    topBeam.position.set(0, 3.65, -2.02);
    scene.add(topBeam);

    // Arched moonlit window in the back wall looking out to the night bamboo
    const windowGlowMat = new THREE.MeshBasicMaterial({ color: 0x163442 });
    const windowRect = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.55), windowGlowMat);
    windowRect.position.set(0, 2.35, -2.14);
    scene.add(windowRect);
    const windowArch = new THREE.Mesh(new THREE.CircleGeometry(1.05, 24, 0, Math.PI), windowGlowMat);
    windowArch.position.set(0, 3.12, -2.14);
    scene.add(windowArch);

    // Glowing moon disc visible through the window
    const moonTex = makeGlowTexture('rgba(244,250,255,0.95)', 'rgba(135,205,245,0.22)', 64, 0.35);
    const moonSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: moonTex, transparent: true, depthWrite: false })
    );
    moonSprite.position.set(0.45, 3.15, -2.1);
    moonSprite.scale.setScalar(0.95);
    scene.add(moonSprite);

    // Bamboo silhouettes outside the window
    const silMat = new THREE.MeshBasicMaterial({ color: 0x0b1f1a });
    for (const [sx, tilt] of [[-0.65, 0.06], [-0.28, -0.04], [0.58, 0.05]] as const) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.4, 6), silMat);
      stalk.position.set(sx, 2.6, -2.11);
      stalk.rotation.z = tilt;
      scene.add(stalk);
    }

    // Window frame mullions
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.55, 0.08), trimMat);
    mullionV.position.set(0, 2.75, -2.07);
    scene.add(mullionV);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.07, 0.08), trimMat);
    mullionH.position.set(0, 2.5, -2.07);
    scene.add(mullionH);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.24), trimMat);
    sill.position.set(0, 1.56, -2.04);
    scene.add(sill);

    // Hanging Brass Lanterns (Left & Right)
    const haloTex = makeGlowTexture('rgba(255,215,130,0.9)', 'rgba(255,165,65,0.18)', 64);
    const lanternHalos: THREE.Sprite[] = [];
    for (const lx of [-2.9, 2.9]) {
      const g = new THREE.Group();
      g.position.set(lx, 2.55, 0.2);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.3, 6), trimMat);
      cord.position.y = 0.65;
      g.add(cord);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 8), brassMat);
      cap.position.y = 0.06;
      g.add(cap);
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.28, 8), warmGlassMat);
      glass.position.y = -0.12;
      g.add(glass);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.06, 8), brassMat);
      base.position.y = -0.28;
      g.add(base);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: haloTex,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      halo.position.y = -0.12;
      halo.scale.setScalar(1.3);
      g.add(halo);
      lanternHalos.push(halo);
      scene.add(g);
    }

    // ── Carved Wooden Treasury Table ─────────────────────────────────
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.18, 2.1), tableMat);
    tableTop.position.set(0, 0.85, 0.15);
    scene.add(tableTop);
    const tableRim = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.05, 2.18), brassMat);
    tableRim.position.set(0, 0.94, 0.15);
    scene.add(tableRim);
    for (const [tx, tz] of [[-2.5, -0.65], [2.5, -0.65], [-2.5, 0.95], [2.5, 0.95]] as const) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.85, 0.18), trimMat);
      leg.position.set(tx, 0.42, tz);
      scene.add(leg);
    }

    // ── Live 3D Gold Coin Stacks (one per envelope, proportional to balance) ──
    const stacksGroup = new THREE.Group();
    scene.add(stacksGroup);
    const maxAmount = Math.max(1, ...categories.map((c) => Math.max(0, c.amount)));
    const count = Math.max(1, categories.length);
    const stackMeta: { group: THREE.Group; baseY: number; phase: number }[] = [];

    categories.forEach((cat, idx) => {
      const cols = Math.min(count, 5);
      const row = Math.floor(idx / cols);
      const col = idx % cols;
      const itemsInRow = row === 0 ? Math.min(count, cols) : count - cols;
      const xSpread = Math.min(4.4, itemsInRow * 0.95);
      const x = itemsInRow > 1 ? -xSpread / 2 + (col / (itemsInRow - 1)) * xSpread : 0;
      const z = row === 0 ? -0.22 : 0.56;

      const stack = new THREE.Group();
      stack.position.set(x, 0.97, z);

      // Base brass coaster disc
      const coaster = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.03, 18), brassMat);
      coaster.position.y = 0.015;
      stack.add(coaster);

      // Proportional coin height (2 to 14 gleaming stacked coins)
      const ratio = Math.sqrt(Math.max(0, cat.amount) / maxAmount);
      const coinCount = Math.max(2, Math.round(2 + ratio * 12));
      for (let k = 0; k < coinCount; k++) {
        const c = makeCoin(0.24);
        c.position.set(
          Math.sin(k * 1.9 + idx) * 0.014,
          0.055 + k * 0.055,
          Math.cos(k * 2.3 + idx) * 0.014
        );
        c.rotation.y = idx * 0.7 + k * 0.35;
        stack.add(c);
      }

      // Soft golden halo on top of each stack
      const topGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: haloTex,
          transparent: true,
          opacity: 0.22 + ratio * 0.25,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      topGlow.position.set(0, 0.12 + coinCount * 0.055, 0);
      topGlow.scale.setScalar(0.55 + ratio * 0.45);
      stack.add(topGlow);

      stacksGroup.add(stack);
      stackMeta.push({ group: stack, baseY: 0.97, phase: idx * 0.8 });
    });

    // ── Iridescent Blue Morpho Butterfly hovering inside the Saving Room ──
    const dorsalTex = makeMorphoWingTexture(true);
    const ventralTex = makeMorphoWingTexture(false);
    const blueHaloTex = makeGlowTexture('rgba(80,195,255,0.75)', 'rgba(28,110,255,0.18)', 64);
    const bf = makeButterfly(dorsalTex, ventralTex, blueHaloTex);
    bf.coin.visible = false;
    bf.group.scale.setScalar(0.74);
    scene.add(bf.group);

    // Floating warm golden dust motes inside the room
    const dust = makeFireflyLayer(isMobile ? 28 : 52, 0xffe08a, 0.16, 7.5, 5.0, 0.8, 3.6, 0.2);
    dust.uniforms.uPixelRatio.value = dpr;
    scene.add(dust.points);

    // ── Interactive Pointer / Touch Orbit ────────────────────────────
    const targetCam = { x: 0, y: 2.05 };
    const onPointerMove = (e: PointerEvent) => {
      const rect = mount.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      targetCam.x = nx * 1.15;
      targetCam.y = 2.05 - ny * 0.35;
    };
    const onPointerLeave = () => {
      targetCam.x = 0;
      targetCam.y = 2.05;
    };
    mount.addEventListener('pointermove', onPointerMove, { passive: true });
    mount.addEventListener('pointerleave', onPointerLeave, { passive: true });

    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth;
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.fov = camera.aspect < 1.1 ? 52 : 42;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let elapsed = 0;
    const bfPos = new THREE.Vector3();
    const bfNext = new THREE.Vector3();
    const lookTmp = new THREE.Vector3();

    renderer.setAnimationLoop(() => {
      if (document.hidden) {
        clock.getDelta();
        return;
      }
      const dt = Math.min(clock.getDelta(), 0.05);
      elapsed += dt;
      const t = elapsed;

      dust.uniforms.uTime.value = t;

      // Gentle lantern flicker
      const flL = 5.0 + Math.sin(t * 7.2) * 0.35 + Math.sin(t * 19.3) * 0.15;
      const flR = 5.0 + Math.cos(t * 6.8) * 0.35 + Math.sin(t * 17.1) * 0.15;
      lanternLeft.intensity = flL;
      lanternRight.intensity = flR;
      lanternHalos[0].material.opacity = 0.42 + (flL - 5.0) * 0.08;
      lanternHalos[1].material.opacity = 0.42 + (flR - 5.0) * 0.08;

      // Subtle breathing glint on stacks
      for (const sm of stackMeta) {
        sm.group.rotation.y = Math.sin(t * 0.35 + sm.phase) * 0.08;
      }

      // Blue morpho graceful figure-8 dance over the treasury table
      const orb = (time: number, out: THREE.Vector3) => {
        out.set(
          Math.sin(time * 0.65) * 1.95,
          2.12 + Math.sin(time * 1.3) * 0.24,
          0.15 + Math.sin(time * 1.3) * 0.62
        );
      };
      orb(t, bfPos);
      orb(t + 0.08, bfNext);
      bf.group.position.copy(bfPos);
      lookTmp.copy(bfPos).multiplyScalar(2).sub(bfNext);
      bf.group.lookAt(lookTmp);

      const fore = Math.sin(t * 10.5) * 0.82 + 0.2;
      const hind = Math.sin(t * 10.5 - 0.25) * 0.7 + 0.16;
      bf.leftFore.rotation.z = fore;
      bf.rightFore.rotation.z = -fore;
      bf.leftHind.rotation.z = hind;
      bf.rightHind.rotation.z = -hind;
      bf.aura.intensity = 2.1 + Math.sin(t * 2.8) * 0.2;

      // Smooth interactive camera orbit
      const k = 1 - Math.exp(-4.5 * dt);
      camera.position.x += (targetCam.x + Math.sin(t * 0.28) * 0.18 - camera.position.x) * k;
      camera.position.y += (targetCam.y - camera.position.y) * k;
      camera.lookAt(0, 1.45, 0.05);

      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      mount.removeEventListener('pointermove', onPointerMove);
      mount.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('resize', onResize);
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
      [woodTex, moonTex, haloTex, dorsalTex, ventralTex, blueHaloTex].forEach((tx) => tx.dispose());
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Sprite) {
          if ('geometry' in obj && obj.geometry) obj.geometry.dispose();
          const mat = obj.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else if (mat) mat.dispose();
        }
      });
      renderer.dispose();
    };
  }, [balanceKey, total]);

  return <div ref={mountRef} className="saving-room-canvas" aria-hidden="true" />;
}
