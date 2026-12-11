import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { Pause, Play, RotateCcw, Trophy, Volume2, VolumeX, Gamepad2 } from 'lucide-react';
import { soundFX } from '../utils/sound';
import { saveGameResult } from '../utils/scores';
import {
  createRoadTexture,
  createStudioRenderer,
  disposeSceneResources,
  isSoftwareWebGL,
  scheduleNextFrame,
} from '../utils/threeSetup';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

const ROAD_HALF_W = 5.4;
const LANES = [-3.9, -1.3, 1.3, 3.9];

interface TrafficCar {
  mesh: THREE.Group;
  x: number;
  z: number;
  speed: number;
  passedNear: boolean;
}

interface NitroPickup {
  mesh: THREE.Group;
  x: number;
  z: number;
  collected: boolean;
}

function buildGTCar(bodyColor: number, isPlayer: boolean): { group: THREE.Group; flame: THREE.Mesh | null } {
  const group = new THREE.Group();

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
  });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0b111c, roughness: 0.1, metalness: 0.9 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.9 });

  // Lower Chassis
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.42, 3.1), paintMat);
  body.position.set(0, 0.34, 0);
  body.castShadow = true;
  group.add(body);

  // Sloped Hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.16, 1.15), paintMat);
  hood.position.set(0, 0.56, -0.82);
  hood.rotation.x = 0.08;
  group.add(hood);

  // Canopy / Cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.36, 1.35), glassMat);
  cabin.position.set(0, 0.7, 0.16);
  cabin.castShadow = true;
  group.add(cabin);

  // Racing Stripe on Player
  if (isPlayer) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.44, 3.12),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.1 })
    );
    stripe.position.set(0, 0.35, 0);
    group.add(stripe);
  }

  // Rear Spoiler Wing
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.07, 0.28), paintMat);
  wing.position.set(0, 0.82, 1.38);
  group.add(wing);

  [-0.45, 0.45].forEach((sx) => {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.14), glassMat);
    strut.position.set(sx, 0.67, 1.38);
    group.add(strut);
  });

  // 4 Wheels
  [
    [-0.72, -0.95],
    [0.72, -0.95],
    [-0.72, 0.95],
    [0.72, 0.95],
  ].forEach(([wx, wz]) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 14), tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.28, wz);
    group.add(wheel);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.23, 10), rimMat);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(wx, 0.28, wz);
    group.add(hub);
  });

  // Headlights & Taillights
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  [-0.48, 0.48].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.06), headMat);
    hl.position.set(lx, 0.38, -1.55);
    group.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.06), tailMat);
    tl.position.set(lx, 0.4, 1.55);
    group.add(tl);
  });

  let flame: THREE.Mesh | null = null;
  if (isPlayer) {
    flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.95, 10),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 })
    );
    flame.rotation.x = Math.PI / 2;
    flame.position.set(0, 0.26, 1.95);
    flame.visible = false;
    group.add(flame);
  }

  return { group, flame };
}

interface ApexRacerProps {
  onScoreRecorded?: () => void;
}

export const ApexRacer: React.FC<ApexRacerProps> = ({ onScoreRecorded }) => {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [muted, setMuted] = useState<boolean>(soundFX.isMuted());
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 1024
      : false
  );
  const [bannerText, setBannerText] = useState<string | null>(null);
  const [hud, setHud] = useState({
    score: 0,
    speedKmh: 165,
    nitro: 60,
    overtakes: 0,
    nearMisses: 0,
  });

  const mountRef = useRef<HTMLDivElement | null>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const touchRef = useRef<{ left: boolean; right: boolean; boost: boolean; swipeSteer: number }>({
    left: false,
    right: false,
    boost: false,
    swipeSteer: 0,
  });
  const dragOriginXRef = useRef<number | null>(null);

  const engineRef = useRef<{
    state: GameState;
    playerX: number;
    playerTilt: number;
    speed: number;
    nitro: number;
    boosting: boolean;
    score: number;
    overtakes: number;
    nearMisses: number;
    spawnTimer: number;
    nitroTimer: number;
    resetRun: () => void;
  }>({
    state: 'TITLE_MENU',
    playerX: 0,
    playerTilt: 0,
    speed: 26,
    nitro: 60,
    boosting: false,
    score: 0,
    overtakes: 0,
    nearMisses: 0,
    spawnTimer: 0.7,
    nitroTimer: 3.0,
    resetRun: () => {},
  });

  const showBanner = useCallback((text: string) => {
    setBannerText(text);
    window.setTimeout(() => {
      setBannerText((curr) => (curr === text ? null : curr));
    }, 1100);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createStudioRenderer(container);
    const { renderer, envTexture } = bundle;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090e18);
    scene.fog = new THREE.FogExp2(0x090e18, 0.015);
    scene.environment = envTexture;

    const camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      160
    );
    camera.position.set(0, 3.3, 6.8);
    camera.lookAt(0, 0.9, -14);

    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.65);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.9);
    keyLight.position.set(8, 16, 10);
    keyLight.castShadow = !isSoftwareWebGL;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -12;
    keyLight.shadow.camera.right = 12;
    keyLight.shadow.camera.top = 18;
    keyLight.shadow.camera.bottom = -18;
    scene.add(keyLight);

    // Ground & Highway
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 220),
      new THREE.MeshStandardMaterial({ color: 0x0b121e, roughness: 0.95, metalness: 0.05 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.04, -70);
    scene.add(ground);

    const roadTex = createRoadTexture(renderer);
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_HALF_W * 2, 220),
      new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.72, metalness: 0.08 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -70);
    road.receiveShadow = true;
    scene.add(road);

    // Side Guardrails
    const railMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4, metalness: 0.3 });
    [-ROAD_HALF_W - 0.25, ROAD_HALF_W + 0.25].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.55, 220), railMat);
      rail.position.set(rx, 0.28, -70);
      scene.add(rail);
    });

    // Instanced Roadside Light Poles
    const poleCount = 16;
    const poleInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.08, 0.1, 4.8, 8),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.8 }),
      poleCount
    );
    const poleZPositions: number[] = [];
    for (let i = 0; i < poleCount; i++) {
      poleZPositions.push(10 - i * 11);
    }
    scene.add(poleInst);

    // Player GT Car
    const playerCar = buildGTCar(0xf97316, true);
    playerCar.group.position.set(0, 0, 1.5);
    scene.add(playerCar.group);

    let cars: TrafficCar[] = [];
    let pickups: NitroPickup[] = [];
    const carPalette = [0x38bdf8, 0xe2e8f0, 0x94a3b8, 0x10b981, 0xef4444];

    const resetRun = () => {
      cars.forEach((c) => scene.remove(c.mesh));
      pickups.forEach((p) => scene.remove(p.mesh));
      cars = [];
      pickups = [];
      const eng = engineRef.current;
      eng.playerX = 0;
      eng.playerTilt = 0;
      eng.speed = 26;
      eng.nitro = 60;
      eng.boosting = false;
      eng.score = 0;
      eng.overtakes = 0;
      eng.nearMisses = 0;
      eng.spawnTimer = 0.6;
      eng.nitroTimer = 2.8;
      playerCar.group.position.set(0, 0, 1.5);
      playerCar.group.rotation.set(0, 0, 0);
    };
    engineRef.current.resetRun = resetRun;

    if (!isSoftwareWebGL) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    const dummy = new THREE.Object3D();
    let timerId = 0;
    let timerIsTimeout = false;
    let hudAcc = 0;
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.033, clock.getDelta());
      const eng = engineRef.current;

      if (eng.state === 'PLAYING') {
        const left = keysRef.current['KeyA'] || keysRef.current['ArrowLeft'] || touchRef.current.left;
        const right = keysRef.current['KeyD'] || keysRef.current['ArrowRight'] || touchRef.current.right;
        const wantBoost =
          keysRef.current['Space'] ||
          keysRef.current['KeyW'] ||
          keysRef.current['ArrowUp'] ||
          touchRef.current.boost;

        if (wantBoost && eng.nitro > 2) {
          if (!eng.boosting) soundFX.boost();
          eng.boosting = true;
          eng.nitro = Math.max(0, eng.nitro - 28 * dt);
        } else {
          eng.boosting = false;
          eng.nitro = Math.min(100, eng.nitro + 5 * dt);
        }

        const baseSpeed = 26 + Math.min(24, eng.score * 0.0045);
        const targetSpeed = eng.boosting ? baseSpeed * 1.46 : baseSpeed;
        eng.speed = THREE.MathUtils.damp(eng.speed, targetSpeed, 6, dt);

        const keySteer = (right ? 1 : 0) - (left ? 1 : 0);
        const steer = keySteer !== 0 ? keySteer : touchRef.current.swipeSteer;
        eng.playerX += steer * 10.4 * dt;
        eng.playerX = THREE.MathUtils.clamp(eng.playerX, -ROAD_HALF_W + 0.9, ROAD_HALF_W - 0.9);
        eng.playerTilt = THREE.MathUtils.damp(eng.playerTilt, -steer * 0.14, 12, dt);

        playerCar.group.position.x = eng.playerX;
        playerCar.group.rotation.y = eng.playerTilt * 0.6;
        playerCar.group.rotation.z = eng.playerTilt * 0.35;
        if (playerCar.flame) {
          playerCar.flame.visible = eng.boosting;
          playerCar.flame.scale.set(1, 0.85 + Math.random() * 0.4, 1);
        }

        // Scroll Road & Light Poles
        roadTex.offset.y -= (eng.speed * dt) / 36;
        for (let i = 0; i < poleCount; i++) {
          poleZPositions[i] += eng.speed * dt;
          if (poleZPositions[i] > 14) poleZPositions[i] -= poleCount * 11;
          const side = i % 2 === 0 ? -ROAD_HALF_W - 0.6 : ROAD_HALF_W + 0.6;
          dummy.position.set(side, 2.4, poleZPositions[i]);
          dummy.updateMatrix();
          poleInst.setMatrixAt(i, dummy.matrix);
        }
        poleInst.instanceMatrix.needsUpdate = true;

        eng.score += eng.speed * dt * (eng.boosting ? 4.4 : 2.2);

        // Spawn Traffic
        eng.spawnTimer -= dt;
        if (eng.spawnTimer <= 0) {
          const lx = LANES[Math.floor(Math.random() * LANES.length)];
          const blocked = cars.some((c) => c.z < -72 && Math.abs(c.x - lx) < 1.8);
          if (!blocked) {
            const color = carPalette[Math.floor(Math.random() * carPalette.length)];
            const built = buildGTCar(color, false);
            built.group.position.set(lx, 0, -95);
            scene.add(built.group);
            cars.push({
              mesh: built.group,
              x: lx,
              z: -95,
              speed: 10 + Math.random() * 8,
              passedNear: false,
            });
          }
          eng.spawnTimer = Math.max(0.28, 0.76 - eng.score * 0.00012);
        }

        // Spawn Nitro Pickups
        eng.nitroTimer -= dt;
        if (eng.nitroTimer <= 0) {
          const lx = LANES[Math.floor(Math.random() * LANES.length)];
          const g = new THREE.Group();
          const cyl = new THREE.Mesh(
            new THREE.CylinderGeometry(0.32, 0.32, 0.85, 12),
            new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, roughness: 0.25, metalness: 0.7 })
          );
          cyl.position.y = 0.65;
          g.add(cyl);
          g.position.set(lx, 0, -95);
          scene.add(g);
          pickups.push({ mesh: g, x: lx, z: -95, collected: false });
          eng.nitroTimer = 3.6 + Math.random() * 2.2;
        }

        // Update Pickups
        for (const pk of pickups) {
          pk.z += eng.speed * dt;
          pk.mesh.position.z = pk.z;
          pk.mesh.rotation.y += 3.2 * dt;
          if (!pk.collected && Math.abs(pk.x - eng.playerX) < 1.2 && Math.abs(pk.z - 1.5) < 1.8) {
            pk.collected = true;
            scene.remove(pk.mesh);
            eng.nitro = Math.min(100, eng.nitro + 38);
            eng.score += 60;
            soundFX.swish();
          }
        }
        pickups = pickups.filter((pk) => {
          if (pk.collected) return false;
          if (pk.z > 12) {
            scene.remove(pk.mesh);
            return false;
          }
          return true;
        });

        // Update Traffic
        for (const car of cars) {
          car.z += (eng.speed - car.speed) * dt;
          car.mesh.position.z = car.z;

          const dx = Math.abs(car.x - eng.playerX);
          const dz = Math.abs(car.z - 1.5);
          if (dx < 1.25 && dz < 2.85) {
            eng.state = 'GAME_OVER';
            soundFX.miss();
            const finalScore = Math.round(eng.score);
            saveGameResult('apex-racer', finalScore, {
              won: finalScore >= 1200,
              bestMetricLabel: `${finalScore} Pkt · ${eng.overtakes} Überholungen`,
            });
            onScoreRecorded?.();
            setHud({
              score: finalScore,
              speedKmh: Math.round(eng.speed * 6.5),
              nitro: Math.round(eng.nitro),
              overtakes: eng.overtakes,
              nearMisses: eng.nearMisses,
            });
            setGameState('GAME_OVER');
            break;
          }

          if (!car.passedNear && car.z > 4.2) {
            car.passedNear = true;
            eng.overtakes += 1;
            if (dx < 2.25) {
              eng.nearMisses += 1;
              eng.score += 80;
              eng.nitro = Math.min(100, eng.nitro + 12);
              showBanner('KNAPPES MANÖVER! +80');
              soundFX.score();
            }
          }
        }
        cars = cars.filter((c) => {
          if (c.z > 14) {
            scene.remove(c.mesh);
            return false;
          }
          return true;
        });

        // Smooth Chase Camera + Dynamic FOV
        const targetFov = eng.boosting ? 74 : 62;
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 7, dt);
          camera.updateProjectionMatrix();
        }
        camera.position.x = THREE.MathUtils.damp(camera.position.x, eng.playerX * 0.55, 8, dt);
        camera.lookAt(eng.playerX * 0.45, 0.9, -15);

        hudAcc += dt;
        if (hudAcc >= 0.08 && eng.state === 'PLAYING') {
          hudAcc = 0;
          setHud({
            score: Math.round(eng.score),
            speedKmh: Math.round(eng.speed * 6.5),
            nitro: Math.round(eng.nitro),
            overtakes: eng.overtakes,
            nearMisses: eng.nearMisses,
          });
        }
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
      disposeSceneResources(scene, bundle);
    };
  }, [onScoreRecorded, showBanner]);

  const startGame = useCallback(() => {
    soundFX.whistle();
    engineRef.current.resetRun();
    engineRef.current.state = 'PLAYING';
    setHud({ score: 0, speedKmh: 169, nitro: 60, overtakes: 0, nearMisses: 0 });
    setGameState('PLAYING');
    showBanner('VOLLGAS · WEICHE DEN GEGNERN AUS');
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

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
        if (gameState === 'PLAYING') e.preventDefault();
      }
      keysRef.current[e.code] = true;
      if (e.code === 'Escape' && (gameState === 'PLAYING' || gameState === 'PAUSED')) {
        togglePause();
      }
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [gameState, togglePause]);

  return (
    <div className="w-full flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3 bg-[#171D26] border border-white/10 rounded-xl">
        <div className="flex items-center gap-6">
          <div>
            <span className="text-xs text-slate-400 mr-2">Punkte</span>
            <span className="font-mono text-2xl font-bold tabular-nums text-white">{hud.score}</span>
          </div>
          <div>
            <span className="text-xs text-slate-400 mr-2">Tempo</span>
            <span className="font-mono text-xl font-bold tabular-nums text-[#F97316]">{hud.speedKmh} km/h</span>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-1 max-w-xs min-w-[160px]">
          <span className="text-xs font-medium text-slate-300">Nitro</span>
          <div className="flex-1 h-2.5 bg-[#0E1218] rounded-full overflow-hidden border border-white/10">
            <div className="h-full bg-[#F59E0B] transition-all duration-100" style={{ width: `${hud.nitro}%` }} />
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-300 w-9 text-right">{hud.nitro}%</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowTouchControls((v) => !v)}
            aria-label="Touch-Steuerung umschalten"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded-lg transition-colors ${
              showTouchControls
                ? 'bg-[#F97316]/15 border-[#F97316]/50 text-[#FB923C]'
                : 'bg-[#0E1218] border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Touch</span>
          </button>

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
        className="relative w-full aspect-[16/9] bg-[#090E18] rounded-xl overflow-hidden border border-white/10 touch-none select-none"
        onPointerDown={(e) => {
          if (gameState !== 'PLAYING') return;
          dragOriginXRef.current = e.clientX;
        }}
        onPointerMove={(e) => {
          if (dragOriginXRef.current === null || gameState !== 'PLAYING') return;
          const dx = e.clientX - dragOriginXRef.current;
          touchRef.current.swipeSteer = THREE.MathUtils.clamp(dx / 55, -1, 1);
        }}
        onPointerUp={() => {
          dragOriginXRef.current = null;
          touchRef.current.swipeSteer = 0;
        }}
        onPointerCancel={() => {
          dragOriginXRef.current = null;
          touchRef.current.swipeSteer = 0;
        }}
        onPointerLeave={() => {
          dragOriginXRef.current = null;
          touchRef.current.swipeSteer = 0;
        }}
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
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">Apex Racer 3D</h2>
                <p className="text-sm text-slate-400 mt-1.5">
                  Rase in der 3D-Verfolgerkamera über die Nacht-Autobahn, weiche GT-Rivalen aus und zünde deinen Nitro-Boost.
                </p>
              </div>
              <div className="text-xs text-slate-400 bg-[#0E1218] p-3.5 rounded-lg border border-white/10">
                Lenken: A / D oder Pfeiltasten · Nitro-Boost: Leertaste oder W
              </div>
              <button
                onClick={startGame}
                className="w-full py-2.5 bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold rounded-lg transition-colors"
              >
                3D-Rennen starten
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
                  <h3 className="font-display text-2xl font-bold text-white">Unfall auf der Strecke</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Endstand: {hud.score} Punkte</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 bg-[#0E1218] p-4 rounded-lg border border-white/10">
                <div>
                  <div className="text-xs text-slate-400">Überholungen</div>
                  <div className="font-mono text-xl font-bold tabular-nums text-white">{hud.overtakes}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Knappe Manöver</div>
                  <div className="font-mono text-xl font-bold tabular-nums text-[#F59E0B]">{hud.nearMisses}</div>
                </div>
              </div>
              <button
                onClick={startGame}
                className="w-full py-2.5 bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Nochmal fahren
              </button>
            </div>
          </div>
        )}
      </div>

      {showTouchControls && (
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 bg-[#171D26] border border-white/10 rounded-xl select-none touch-none">
          <div className="flex items-center gap-2.5 flex-1 max-w-[260px]">
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture?.(e.pointerId);
                touchRef.current.left = true;
              }}
              onPointerUp={(e) => {
                e.currentTarget.releasePointerCapture?.(e.pointerId);
                touchRef.current.left = false;
              }}
              onPointerCancel={() => (touchRef.current.left = false)}
              className="flex-1 min-h-[54px] px-4 py-3 bg-[#0E1218] active:bg-[#F97316] text-white text-sm font-semibold rounded-xl border border-white/15 select-none touch-none"
            >
              ← Links
            </button>
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture?.(e.pointerId);
                touchRef.current.right = true;
              }}
              onPointerUp={(e) => {
                e.currentTarget.releasePointerCapture?.(e.pointerId);
                touchRef.current.right = false;
              }}
              onPointerCancel={() => (touchRef.current.right = false)}
              className="flex-1 min-h-[54px] px-4 py-3 bg-[#0E1218] active:bg-[#F97316] text-white text-sm font-semibold rounded-xl border border-white/15 select-none touch-none"
            >
              Rechts →
            </button>
          </div>
          <button
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture?.(e.pointerId);
              touchRef.current.boost = true;
            }}
            onPointerUp={(e) => {
              e.currentTarget.releasePointerCapture?.(e.pointerId);
              touchRef.current.boost = false;
            }}
            onPointerCancel={() => (touchRef.current.boost = false)}
            className="min-h-[54px] px-7 py-3 bg-[#F97316] active:bg-[#EA580C] text-white text-sm font-bold rounded-xl select-none touch-none"
          >
            Nitro
          </button>
        </div>
      )}
    </div>
  );
};
