import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  createHardwoodCourtTexture,
  createShadowBlobTexture,
  createStudioRenderer,
  createVolleyballTexture,
  disposeSceneResources,
  isSoftwareWebGL,
  scheduleNextFrame,
} from '../utils/threeSetup';

export const Portal3DPreview: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const pointerOffsetRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createStudioRenderer(container);
    const { renderer, envTexture } = bundle;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f1623);
    scene.fog = new THREE.FogExp2(0x0f1623, 0.025);
    scene.environment = envTexture;

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      80
    );
    camera.position.set(0, 4.4, 9.6);
    camera.lookAt(0, 1.3, 0);

    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x451a03, 0.8);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1d6, 2.2);
    key.position.set(5, 10, 7);
    key.castShadow = !isSoftwareWebGL;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0xf97316, 1.1);
    rim.position.set(-6, 6, -5);
    scene.add(rim);

    // Mini 3D Hardwood Court
    const courtTex = createHardwoodCourtTexture(renderer);
    const court = new THREE.Mesh(
      new THREE.BoxGeometry(12, 0.25, 6.8),
      new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.4, metalness: 0.06 })
    );
    court.position.y = -0.125;
    court.receiveShadow = true;
    scene.add(court);

    // 3D Net
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 });
    [-3.1, 3.1].forEach((pz) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.5, 10), poleMat);
      pole.position.set(0, 1.25, pz);
      scene.add(pole);
    });
    const tape = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.09, 6.2),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
    );
    tape.position.set(0, 2.25, 0);
    scene.add(tape);

    const netMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(6.1, 1.0, 14, 5),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, wireframe: true, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    netMesh.rotation.y = Math.PI / 2;
    netMesh.position.set(0, 1.72, 0);
    scene.add(netMesh);

    // Two Stylized 3D Athletes
    const makeMiniPlayer = (jerseyHex: number, x: number, z: number) => {
      const g = new THREE.Group();
      const jersey = new THREE.MeshStandardMaterial({ color: jerseyHex, roughness: 0.5 });
      const skin = new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.65 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });

      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.7, 0.44), dark);
      legs.position.y = 0.35;
      legs.castShadow = true;
      g.add(legs);

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.62, 0.5), jersey);
      torso.position.y = 1.0;
      torso.castShadow = true;
      g.add(torso);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), skin);
      head.position.y = 1.52;
      head.castShadow = true;
      g.add(head);

      g.position.set(x, 0, z);
      scene.add(g);
      return g;
    };

    const spiker = makeMiniPlayer(0x1d4ed8, -1.65, 0.25);
    const blocker = makeMiniPlayer(0xdc2626, 1.55, -0.2);

    // 3D Volleyball + Shadow
    const ballTex = createVolleyballTexture(renderer);
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 22, 16),
      new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.35, metalness: 0.08 })
    );
    ball.castShadow = true;
    scene.add(ball);

    const shadowTex = createShadowBlobTexture();
    const ballShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.9),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.5 })
    );
    ballShadow.rotation.x = -Math.PI / 2;
    ballShadow.position.y = 0.015;
    scene.add(ballShadow);

    if (!isSoftwareWebGL) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let timerId = 0;
    let timerIsTimeout = false;
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.033, clock.getDelta());
      const t = clock.elapsedTime;

      // Animated Rally Diorama
      const arc = Math.sin(t * 2.1);
      const bx = Math.sin(t * 1.35) * 2.4;
      const by = 1.75 + Math.abs(arc) * 1.45;
      const bz = Math.cos(t * 1.1) * 0.7;

      ball.position.set(bx, by, bz);
      ball.rotation.z -= dt * 3.8;
      ball.rotation.x += dt * 1.6;
      ballShadow.position.set(bx, 0.015, bz);

      spiker.position.y = Math.max(0, Math.sin(t * 2.1 + 0.4)) * 0.95;
      blocker.position.y = Math.max(0, Math.sin(t * 2.1 - 1.2)) * 0.8;

      const targetCamX = Math.sin(t * 0.35) * 1.8 + pointerOffsetRef.current.x * 2.2;
      const targetCamY = 4.3 - pointerOffsetRef.current.y * 0.8;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 4, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 4, dt);
      camera.lookAt(0, 1.35, 0);

      renderer.render(scene, camera);
      scheduleNextFrame(renderer, tick, (id, isT) => {
        timerId = id;
        timerIsTimeout = isT;
      });
    };

    tick();

    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      if (timerIsTimeout) clearTimeout(timerId);
      else cancelAnimationFrame(timerId);
      shadowTex.dispose();
      disposeSceneResources(scene, bundle);
    };
  }, []);

  return (
    <div
      className="w-full h-full min-h-[280px] lg:min-h-[420px] relative bg-[#0F1623]"
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerOffsetRef.current.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        pointerOffsetRef.current.y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      }}
      onPointerLeave={() => {
        pointerOffsetRef.current = { x: 0, y: 0 };
      }}
    >
      <div ref={mountRef} className="w-full h-full" />
    </div>
  );
};
