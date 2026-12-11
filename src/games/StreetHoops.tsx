import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { Pause, Play, RotateCcw, Trophy, Volume2, VolumeX } from 'lucide-react';
import { soundFX } from '../utils/sound';
import { saveGameResult } from '../utils/scores';
import {
  createBasketballTexture,
  createShadowBlobTexture,
  createStudioRenderer,
  disposeSceneResources,
  isSoftwareWebGL,
  scheduleNextFrame,
} from '../utils/threeSetup';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

const BALL_RADIUS = 0.24;
const GRAVITY = 17.5;
const HOOP_Z = -4.2;
const RIM_RADIUS = 0.44;

interface StreetHoopsProps {
  onScoreRecorded?: () => void;
}

export const StreetHoops: React.FC<StreetHoopsProps> = ({ onScoreRecorded }) => {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [muted, setMuted] = useState<boolean>(soundFX.isMuted());
  const [bannerText, setBannerText] = useState<string | null>(null);
  const [hud, setHud] = useState({
    score: 0,
    timeLeft: 60,
    combo: 0,
    swishes: 0,
    shotsMade: 0,
    shotsTotal: 0,
    bestCombo: 0,
  });

  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<{
    state: GameState;
    score: number;
    timeLeft: number;
    combo: number;
    bestCombo: number;
    swishes: number;
    shotsMade: number;
    shotsTotal: number;
    ballPos: THREE.Vector3;
    ballVel: THREE.Vector3;
    inFlight: boolean;
    scoredThisShot: boolean;
    touchedRim: boolean;
    hoopX: number;
    hoopY: number;
    hoopPhase: number;
    dragActive: boolean;
    dragStart: { x: number; y: number };
    dragCurr: { x: number; y: number };
    spawnBall: () => void;
  }>({
    state: 'TITLE_MENU',
    score: 0,
    timeLeft: 60,
    combo: 0,
    bestCombo: 0,
    swishes: 0,
    shotsMade: 0,
    shotsTotal: 0,
    ballPos: new THREE.Vector3(0, 1.3, 4.2),
    ballVel: new THREE.Vector3(),
    inFlight: false,
    scoredThisShot: false,
    touchedRim: false,
    hoopX: 0,
    hoopY: 3.1,
    hoopPhase: 0,
    dragActive: false,
    dragStart: { x: 0, y: 0 },
    dragCurr: { x: 0, y: 0 },
    spawnBall: () => {},
  });

  const showBanner = useCallback((text: string) => {
    setBannerText(text);
    window.setTimeout(() => {
      setBannerText((curr) => (curr === text ? null : curr));
    }, 1200);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createStudioRenderer(container);
    const { renderer, envTexture } = bundle;
    const canvasEl = renderer.domElement;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x131b2e);
    scene.fog = new THREE.FogExp2(0x131b2e, 0.022);
    scene.environment = envTexture;

    const camera = new THREE.PerspectiveCamera(
      48,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      140
    );
    camera.position.set(0, 3.3, 9.6);
    camera.lookAt(0, 2.5, -3.2);

    const hemi = new THREE.HemisphereLight(0xfdba74, 0x1e293b, 0.85);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffedd5, 2.1);
    sun.position.set(7, 13, 8);
    sun.castShadow = !isSoftwareWebGL;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -8;
    sun.shadow.camera.right = 8;
    sun.shadow.camera.top = 8;
    sun.shadow.camera.bottom = -8;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    // Rooftop Asphalt Court
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.6, 18),
      new THREE.MeshStandardMaterial({ color: 0x1e2532, roughness: 0.85, metalness: 0.06 })
    );
    roof.position.set(0, -0.3, 0);
    roof.receiveShadow = true;
    scene.add(roof);

    // Painted Free-Throw Key Lines
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const paintBox = new THREE.Mesh(new THREE.RingGeometry(1.75, 1.84, 32), lineMat);
    paintBox.rotation.x = -Math.PI / 2;
    paintBox.position.set(0, 0.012, HOOP_Z + 2.8);
    scene.add(paintBox);

    // Rooftop Parapet Wall
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(16.2, 0.65, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75, metalness: 0.1 })
    );
    wall.position.set(0, 0.32, -8.8);
    scene.add(wall);

    // Instanced 3D City Skyline
    const cityGeo = new THREE.BoxGeometry(1, 1, 1);
    const cityMat = new THREE.MeshStandardMaterial({ color: 0x0b111e, roughness: 0.7, metalness: 0.2 });
    const cityCount = 26;
    const cityMesh = new THREE.InstancedMesh(cityGeo, cityMat, cityCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < cityCount; i++) {
      const h = 6 + ((i * 17) % 14);
      const w = 2.4 + ((i * 7) % 3) * 0.7;
      dummy.position.set(-28 + i * 2.25, h / 2 - 4, -18 - ((i * 11) % 14));
      dummy.scale.set(w, h, w);
      dummy.updateMatrix();
      cityMesh.setMatrixAt(i, dummy.matrix);
    }
    cityMesh.computeBoundingSphere();
    scene.add(cityMesh);

    // Composite 3D Hoop Assembly (Group)
    const hoopGroup = new THREE.Group();
    hoopGroup.position.set(0, 0, HOOP_Z);
    scene.add(hoopGroup);

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.3, metalness: 0.8 });
    const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.6, 12), steelMat);
    stanchion.position.set(0, 1.8, -0.95);
    stanchion.castShadow = true;
    hoopGroup.add(stanchion);

    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.8), steelMat);
    neck.position.set(0, 3.35, -0.58);
    hoopGroup.add(neck);

    const boardFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.35, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.88 })
    );
    boardFrame.position.set(0, 3.45, -0.22);
    boardFrame.castShadow = true;
    hoopGroup.add(boardFrame);

    const targetBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.5, 0.02),
      new THREE.MeshBasicMaterial({ color: 0xf97316, wireframe: true })
    );
    targetBox.position.set(0, 3.3, -0.17);
    hoopGroup.add(targetBox);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(RIM_RADIUS, 0.045, 10, 28),
      new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.35, metalness: 0.65 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 3.1, 0.28);
    rim.castShadow = true;
    hoopGroup.add(rim);

    const net = new THREE.Mesh(
      new THREE.CylinderGeometry(RIM_RADIUS * 0.94, RIM_RADIUS * 0.56, 0.62, 14, 4, true),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, wireframe: true, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    net.position.set(0, 2.78, 0.28);
    hoopGroup.add(net);

    // 3D Basketball + Shadow
    const ballTex = createBasketballTexture(renderer);
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 24, 18),
      new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.55, metalness: 0.04 })
    );
    ballMesh.castShadow = true;
    scene.add(ballMesh);

    const shadowTex = createShadowBlobTexture();
    const ballShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.85, 0.85),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
    );
    ballShadow.rotation.x = -Math.PI / 2;
    ballShadow.position.y = 0.018;
    scene.add(ballShadow);

    // 3D Aim Trajectory Dots
    const aimDots: THREE.Mesh[] = [];
    for (let i = 0; i < 12; i++) {
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.065 - i * 0.003, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.82 })
      );
      dot.visible = false;
      scene.add(dot);
      aimDots.push(dot);
    }

    if (!isSoftwareWebGL) {
      renderer.compile(scene, camera);
    }

    const computeShotVelocity = (dx: number, dy: number) => {
      // dx > 0 means dragged right -> aim slightly left; dy > 0 dragged down -> shoot forward & up
      const forwardSpeed = THREE.MathUtils.clamp(dy * 0.065, 3.5, 13.8);
      const upSpeed = THREE.MathUtils.clamp(dy * 0.056 + 4.4, 5.4, 13.4);
      const sideSpeed = THREE.MathUtils.clamp(-dx * 0.025, -4.8, 4.8);
      return new THREE.Vector3(sideSpeed, upSpeed, -forwardSpeed);
    };

    const spawnBall = () => {
      const eng = engineRef.current;
      const spots = [
        new THREE.Vector3(0, 1.35, 4.2),
        new THREE.Vector3(-1.8, 1.35, 3.8),
        new THREE.Vector3(1.8, 1.35, 3.8),
        new THREE.Vector3(-1.1, 1.35, 4.7),
        new THREE.Vector3(1.1, 1.35, 4.7),
      ];
      const spot = spots[Math.floor(Math.random() * spots.length)];
      eng.ballPos.copy(spot);
      eng.ballVel.set(0, 0, 0);
      eng.inFlight = false;
      eng.scoredThisShot = false;
      eng.touchedRim = false;
    };
    engineRef.current.spawnBall = spawnBall;

    const clock = new THREE.Clock();
    let timerId = 0;
    let timerIsTimeout = false;
    let hudAcc = 0;
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.033, clock.getDelta());
      const eng = engineRef.current;

      if (eng.state === 'PLAYING') {
        eng.timeLeft = Math.max(0, eng.timeLeft - dt);
        if (eng.timeLeft <= 0) {
          eng.state = 'GAME_OVER';
          soundFX.whistle();
          saveGameResult('street-hoops', eng.score, {
            won: eng.score >= 20,
            bestMetricLabel: `${eng.score} Pkt · ${eng.swishes} Swishes`,
          });
          onScoreRecorded?.();
          setHud({
            score: eng.score,
            timeLeft: 0,
            combo: eng.combo,
            swishes: eng.swishes,
            shotsMade: eng.shotsMade,
            shotsTotal: eng.shotsTotal,
            bestCombo: eng.bestCombo,
          });
          setGameState('GAME_OVER');
        }

        if (eng.score >= 16) {
          eng.hoopPhase += dt * 1.7;
          eng.hoopX = Math.sin(eng.hoopPhase) * 1.45;
        } else {
          eng.hoopX = THREE.MathUtils.damp(eng.hoopX, 0, 6, dt);
        }
        hoopGroup.position.x = eng.hoopX;

        if (eng.inFlight) {
          const prevY = eng.ballPos.y;
          eng.ballVel.y -= GRAVITY * dt;
          eng.ballPos.addScaledVector(eng.ballVel, dt);
          ballMesh.rotation.x -= eng.ballVel.z * 0.45 * dt;

          const rimCenterX = eng.hoopX;
          const rimCenterY = 3.1;
          const rimCenterZ = HOOP_Z + 0.28;

          // Backboard bounce
          const boardZ = HOOP_Z - 0.18;
          if (
            eng.ballPos.z - BALL_RADIUS < boardZ &&
            eng.ballPos.z + BALL_RADIUS > boardZ - 0.14 &&
            Math.abs(eng.ballPos.x - eng.hoopX) < 1.05 &&
            eng.ballPos.y > 2.75 &&
            eng.ballPos.y < 4.15 &&
            eng.ballVel.z < 0
          ) {
            eng.ballPos.z = boardZ + BALL_RADIUS;
            eng.ballVel.z = Math.abs(eng.ballVel.z) * 0.65;
            eng.touchedRim = true;
            soundFX.bounce();
          }

          // 3D Torus Rim Ring collision (sample ring nearest point)
          const dxR = eng.ballPos.x - rimCenterX;
          const dzR = eng.ballPos.z - rimCenterZ;
          const horizDist = Math.hypot(dxR, dzR);
          if (horizDist > 0.001) {
            const closestRimX = rimCenterX + (dxR / horizDist) * RIM_RADIUS;
            const closestRimZ = rimCenterZ + (dzR / horizDist) * RIM_RADIUS;
            const dToRim = Math.hypot(eng.ballPos.x - closestRimX, eng.ballPos.y - rimCenterY, eng.ballPos.z - closestRimZ);
            if (dToRim < BALL_RADIUS + 0.045) {
              const nx = (eng.ballPos.x - closestRimX) / dToRim;
              const ny = (eng.ballPos.y - rimCenterY) / dToRim;
              const nz = (eng.ballPos.z - closestRimZ) / dToRim;
              const dot = eng.ballVel.x * nx + eng.ballVel.y * ny + eng.ballVel.z * nz;
              if (dot < 0) {
                eng.ballVel.x -= 1.65 * dot * nx;
                eng.ballVel.y -= 1.65 * dot * ny;
                eng.ballVel.z -= 1.65 * dot * nz;
              }
              eng.ballPos.x = closestRimX + nx * (BALL_RADIUS + 0.05);
              eng.ballPos.y = rimCenterY + ny * (BALL_RADIUS + 0.05);
              eng.ballPos.z = closestRimZ + nz * (BALL_RADIUS + 0.05);
              eng.touchedRim = true;
              soundFX.bounce();
            }
          }

          // Score detection
          if (
            !eng.scoredThisShot &&
            prevY >= rimCenterY &&
            eng.ballPos.y < rimCenterY &&
            eng.ballVel.y < 0 &&
            Math.hypot(eng.ballPos.x - rimCenterX, eng.ballPos.z - rimCenterZ) < RIM_RADIUS - 0.05
          ) {
            eng.scoredThisShot = true;
            eng.shotsMade += 1;
            eng.combo += 1;
            eng.bestCombo = Math.max(eng.bestCombo, eng.combo);
            const isSwish = !eng.touchedRim;
            if (isSwish) eng.swishes += 1;
            const mult = eng.combo >= 3 ? 2 : 1;
            const pts = (isSwish ? 3 : 2) * mult;
            eng.score += pts;
            showBanner(isSwish ? `SWISH! +${pts}${mult > 1 ? ' (2X)' : ''}` : `TREFFER! +${pts}`);
            soundFX.swish();
          }

          if (eng.ballPos.y <= BALL_RADIUS || eng.ballPos.z < -10 || eng.ballPos.z > 9) {
            if (!eng.scoredThisShot) eng.combo = 0;
            spawnBall();
          }
        }
      }

      // Sync Aim Dots
      if (eng.dragActive && !eng.inFlight && eng.state === 'PLAYING') {
        const dx = eng.dragCurr.x - eng.dragStart.x;
        const dy = eng.dragCurr.y - eng.dragStart.y;
        if (dy > 16) {
          const vel = computeShotVelocity(dx, dy);
          aimDots.forEach((dot, idx) => {
            const t = (idx + 1) * 0.065;
            const px = eng.ballPos.x + vel.x * t;
            const py = eng.ballPos.y + vel.y * t - 0.5 * GRAVITY * t * t;
            const pz = eng.ballPos.z + vel.z * t;
            dot.visible = py > 0.1;
            dot.position.set(px, py, pz);
          });
        } else {
          aimDots.forEach((d) => (d.visible = false));
        }
      } else {
        aimDots.forEach((d) => (d.visible = false));
      }

      ballMesh.position.copy(eng.ballPos);
      ballShadow.position.set(eng.ballPos.x, 0.018, eng.ballPos.z);
      const sScale = Math.max(0.35, 1.0 - eng.ballPos.y * 0.12);
      ballShadow.scale.set(sScale, sScale, 1);

      // Subtle camera follow
      camera.position.x = THREE.MathUtils.damp(camera.position.x, eng.ballPos.x * 0.35, 5, dt);
      camera.lookAt(eng.hoopX * 0.3, 2.5, -3.0);

      hudAcc += dt;
      if (hudAcc >= 0.1 && eng.state === 'PLAYING') {
        hudAcc = 0;
        setHud({
          score: eng.score,
          timeLeft: Math.ceil(eng.timeLeft),
          combo: eng.combo,
          swishes: eng.swishes,
          shotsMade: eng.shotsMade,
          shotsTotal: eng.shotsTotal,
          bestCombo: eng.bestCombo,
        });
      }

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
  }, [onScoreRecorded, showBanner]);

  const startGame = useCallback(() => {
    soundFX.whistle();
    const eng = engineRef.current;
    eng.state = 'PLAYING';
    eng.score = 0;
    eng.timeLeft = 60;
    eng.combo = 0;
    eng.bestCombo = 0;
    eng.swishes = 0;
    eng.shotsMade = 0;
    eng.shotsTotal = 0;
    eng.hoopX = 0;
    eng.spawnBall();
    setHud({
      score: 0,
      timeLeft: 60,
      combo: 0,
      swishes: 0,
      shotsMade: 0,
      shotsTotal: 0,
      bestCombo: 0,
    });
    setGameState('PLAYING');
    showBanner('NACH UNTEN ZIEHEN & LOSLASSEN');
  }, [showBanner]);

  const togglePause = useCallback(() => {
    setGameState((prev) => {
      if (prev === 'PLAYING') {
        engineRef.current.state = 'PAUSED';
        return 'PAUSED';
      }
      if (prev === 'PAUSED') {
        engineRef.current.state = 'PLAYING';
        return 'PLAYING';
      }
      return prev;
    });
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const eng = engineRef.current;
    if (eng.state !== 'PLAYING' || eng.inFlight) return;
    eng.dragActive = true;
    eng.dragStart = { x: e.clientX, y: e.clientY };
    eng.dragCurr = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const eng = engineRef.current;
    if (!eng.dragActive) return;
    eng.dragCurr = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = () => {
    const eng = engineRef.current;
    if (!eng.dragActive || eng.state !== 'PLAYING' || eng.inFlight) return;
    eng.dragActive = false;
    const dx = eng.dragCurr.x - eng.dragStart.x;
    const dy = eng.dragCurr.y - eng.dragStart.y;
    if (dy <= 16) return;

    const forwardSpeed = THREE.MathUtils.clamp(dy * 0.065, 3.5, 13.8);
    const upSpeed = THREE.MathUtils.clamp(dy * 0.056 + 4.4, 5.4, 13.4);
    const sideSpeed = THREE.MathUtils.clamp(-dx * 0.025, -4.8, 4.8);
    eng.ballVel.set(sideSpeed, upSpeed, -forwardSpeed);
    eng.inFlight = true;
    eng.scoredThisShot = false;
    eng.touchedRim = false;
    eng.shotsTotal += 1;
    soundFX.bump();
  };

  return (
    <div className="w-full flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3 bg-[#171D26] border border-white/10 rounded-xl">
        <div className="flex items-center gap-6">
          <div>
            <span className="text-xs text-slate-400 mr-2">Punkte</span>
            <span className="font-mono text-2xl font-bold tabular-nums text-white">{hud.score}</span>
          </div>
          <div>
            <span className="text-xs text-slate-400 mr-2">Zeit</span>
            <span className={`font-mono text-2xl font-bold tabular-nums ${hud.timeLeft <= 10 ? 'text-[#F97316]' : 'text-white'}`}>
              {hud.timeLeft}s
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-400 mr-2">Serie</span>
            <span className="font-mono text-lg font-bold tabular-nums text-[#F59E0B]">{hud.combo}x</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
            <>
              <button
                onClick={togglePause}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0E1218] hover:bg-slate-800 text-slate-200 border border-white/10 rounded-lg transition-colors"
              >
                {gameState === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                {gameState === 'PAUSED' ? 'Weiter' : 'Pause'}
              </button>
              <button
                onClick={startGame}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0E1218] hover:bg-slate-800 text-slate-200 border border-white/10 rounded-lg transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Neu
              </button>
            </>
          )}
          <button
            onClick={() => setMuted(soundFX.toggleMute())}
            aria-label="Ton umschalten"
            className="p-2 bg-[#0E1218] hover:bg-slate-800 text-slate-300 border border-white/10 rounded-lg transition-colors"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div
        className="relative w-full aspect-[16/9] bg-[#131B2E] rounded-xl overflow-hidden border border-white/10 select-none touch-none cursor-crosshair"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <div ref={mountRef} className="w-full h-full" />

        {bannerText && gameState === 'PLAYING' && (
          <div className="pointer-events-none absolute top-5 left-1/2 -translate-x-1/2 px-5 py-2 rounded-lg bg-[#0E1218]/90 border border-[#F97316] text-white font-display font-bold text-sm">
            {bannerText}
          </div>
        )}

        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-[#0E1218]/88 flex items-center justify-center p-6">
            <div className="bg-[#171D26] border border-white/15 rounded-xl p-6 sm:p-8 max-w-md w-full flex flex-col gap-5">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">Street Hoops 3D</h2>
                <p className="text-sm text-slate-400 mt-1.5">
                  Ziehe mit Maus oder Finger nach unten, um Richtung und Wurfkraft auf dem 3D-Dachcourt einzustellen.
                </p>
              </div>
              <div className="text-xs text-slate-400 bg-[#0E1218] p-3.5 rounded-lg border border-white/10">
                Saubere Swishes geben 3 Punkte · 3 Treffer in Folge aktivieren 2x Combo!
              </div>
              <button
                onClick={startGame}
                className="w-full py-2.5 bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold rounded-lg transition-colors"
              >
                60-Sekunden-Runde starten
              </button>
            </div>
          </div>
        )}

        {gameState === 'PAUSED' && (
          <div className="absolute inset-0 bg-[#0E1218]/85 flex items-center justify-center p-6">
            <div className="bg-[#171D26] border border-white/10 rounded-xl p-6 max-w-xs w-full text-center flex flex-col gap-4">
              <h3 className="font-display text-xl font-bold text-white">Pausiert</h3>
              <button
                onClick={togglePause}
                className="py-2.5 bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Weiterspielen
              </button>
            </div>
          </div>
        )}

        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-[#0E1218]/88 flex items-center justify-center p-6">
            <div className="bg-[#171D26] border border-white/10 rounded-xl p-6 sm:p-8 max-w-md w-full flex flex-col gap-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-lg bg-[#F97316]/15 border border-[#F97316]/30 flex items-center justify-center text-[#F97316]">
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-2xl font-bold text-white">Zeit abgelaufen</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Endergebnis: {hud.score} Punkte</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 bg-[#0E1218] p-4 rounded-lg border border-white/10">
                <div>
                  <div className="text-xs text-slate-400">Treffer</div>
                  <div className="font-mono text-lg font-bold tabular-nums text-white">
                    {hud.shotsMade}/{hud.shotsTotal}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Swishes</div>
                  <div className="font-mono text-lg font-bold tabular-nums text-[#F59E0B]">{hud.swishes}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Beste Serie</div>
                  <div className="font-mono text-lg font-bold tabular-nums text-white">{hud.bestCombo}x</div>
                </div>
              </div>
              <button
                onClick={startGame}
                className="w-full py-2.5 bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Nochmal spielen
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
