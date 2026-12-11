import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { Pause, Play, RotateCcw, Trophy, Volume2, VolumeX, Gamepad2 } from 'lucide-react';
import { soundFX } from '../utils/sound';
import { saveGameResult } from '../utils/scores';
import {
  createStudioRenderer,
  disposeSceneResources,
  isSoftwareWebGL,
  scheduleNextFrame,
} from '../utils/threeSetup';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';
type PowerType = 'wide' | 'multi' | 'fire';

const ARENA_HALF_W = 7.4;
const ARENA_TOP_Z = -6.0;
const ARENA_BOT_Z = 5.6;
const PADDLE_Z = 4.65;
const BALL_R = 0.24;

interface Brick3D {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  w: number;
  d: number;
  hp: number;
  maxHp: number;
}

interface Ball3D {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  fire: boolean;
}

interface Drop3D {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  type: PowerType;
}

interface BrickBlitzProps {
  onScoreRecorded?: () => void;
}

export const BrickBlitz: React.FC<BrickBlitzProps> = ({ onScoreRecorded }) => {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [muted, setMuted] = useState<boolean>(soundFX.isMuted());
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 1024
      : false
  );
  const [hud, setHud] = useState({
    score: 0,
    lives: 3,
    level: 1,
    won: false,
  });

  const mountRef = useRef<HTMLDivElement | null>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const raycasterRef = useRef(new THREE.Raycaster());
  const pointerNdcRef = useRef(new THREE.Vector2());
  const floorPlaneRef = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const hitPointRef = useRef(new THREE.Vector3());

  const engineRef = useRef<{
    state: GameState;
    paddleX: number;
    paddleW: number;
    wideTimer: number;
    fireTimer: number;
    score: number;
    lives: number;
    level: number;
    won: boolean;
    attached: boolean;
    camera: THREE.PerspectiveCamera | null;
    startRun: () => void;
    launchBall: () => void;
  }>({
    state: 'TITLE_MENU',
    paddleX: 0,
    paddleW: 2.5,
    wideTimer: 0,
    fireTimer: 0,
    score: 0,
    lives: 3,
    level: 1,
    won: false,
    attached: true,
    camera: null,
    startRun: () => {},
    launchBall: () => {},
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createStudioRenderer(container);
    const { renderer, envTexture } = bundle;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b111c);
    scene.fog = new THREE.FogExp2(0x0b111c, 0.018);
    scene.environment = envTexture;

    const camera = new THREE.PerspectiveCamera(
      45,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      100
    );
    camera.position.set(0, 13.8, 11.4);
    camera.lookAt(0, 0, 0.35);
    engineRef.current.camera = camera;

    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.72);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.0);
    keyLight.position.set(5, 16, 8);
    keyLight.castShadow = !isSoftwareWebGL;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -9;
    keyLight.shadow.camera.right = 9;
    keyLight.shadow.camera.top = 9;
    keyLight.shadow.camera.bottom = -9;
    scene.add(keyLight);

    // Arena Deck
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(ARENA_HALF_W * 2 + 0.6, 0.4, ARENA_BOT_Z - ARENA_TOP_Z + 1.2),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65, metalness: 0.25 })
    );
    deck.position.set(0, -0.22, (ARENA_TOP_Z + ARENA_BOT_Z) / 2);
    deck.receiveShadow = true;
    scene.add(deck);

    // Perimeter Metal Rails
    const railMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.25, metalness: 0.85 });
    [-ARENA_HALF_W - 0.15, ARENA_HALF_W + 0.15].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.45, ARENA_BOT_Z - ARENA_TOP_Z + 0.6), railMat);
      rail.position.set(rx, 0.22, (ARENA_TOP_Z + ARENA_BOT_Z) / 2);
      rail.castShadow = true;
      scene.add(rail);
    });
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(ARENA_HALF_W * 2 + 0.6, 0.45, 0.28), railMat);
    topRail.position.set(0, 0.22, ARENA_TOP_Z - 0.15);
    scene.add(topRail);

    // Composite 3D Paddle
    const paddleGroup = new THREE.Group();
    const paddleBody = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.34, 0.44),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.5 })
    );
    paddleBody.castShadow = true;
    paddleGroup.add(paddleBody);

    const paddleCore = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.38, 0.48),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.3 })
    );
    paddleGroup.add(paddleCore);
    paddleGroup.position.set(0, 0.22, PADDLE_Z);
    scene.add(paddleGroup);

    let bricks: Brick3D[] = [];
    let balls: Ball3D[] = [];
    let drops: Drop3D[] = [];

    const palette = [0xf97316, 0xf59e0b, 0x38bdf8, 0x10b981, 0xe2e8f0];

    const buildLevel3D = (lvl: number) => {
      bricks.forEach((b) => scene.remove(b.mesh));
      bricks = [];
      const cols = 10;
      const rows = 4 + Math.min(2, lvl - 1);
      const bw = 1.24;
      const bd = 0.56;
      const gap = 0.14;
      const totalW = cols * bw + (cols - 1) * gap;
      const startX = -totalW / 2 + bw / 2;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (lvl % 2 === 0 && (r + c) % 2 === 0 && r > 0) continue;
          const armor = r === 0 && lvl >= 2 ? 2 : 1;
          const mat = new THREE.MeshStandardMaterial({
            color: palette[r % palette.length],
            roughness: armor > 1 ? 0.2 : 0.42,
            metalness: armor > 1 ? 0.8 : 0.25,
          });
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.36, bd), mat);
          const bx = startX + c * (bw + gap);
          const bz = ARENA_TOP_Z + 0.9 + r * (bd + gap);
          mesh.position.set(bx, 0.22, bz);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          scene.add(mesh);
          bricks.push({ mesh, x: bx, z: bz, w: bw, d: bd, hp: armor, maxHp: armor });
        }
      }
    };

    const spawnBall = (x = 0, z = PADDLE_Z - 0.5, vx = 4.6, vz = -7.6, fire = false) => {
      const mat = new THREE.MeshStandardMaterial({
        color: fire ? 0xf97316 : 0xf8fafc,
        emissive: fire ? 0x9a3412 : 0x000000,
        roughness: 0.15,
        metalness: 0.85,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 18, 14), mat);
      mesh.position.set(x, BALL_R + 0.02, z);
      mesh.castShadow = true;
      scene.add(mesh);
      balls.push({ mesh, x, z, vx, vz, fire });
    };

    const startRun = () => {
      balls.forEach((b) => scene.remove(b.mesh));
      drops.forEach((d) => scene.remove(d.mesh));
      balls = [];
      drops = [];
      const eng = engineRef.current;
      eng.state = 'PLAYING';
      eng.paddleX = 0;
      eng.paddleW = 2.5;
      eng.wideTimer = 0;
      eng.fireTimer = 0;
      eng.score = 0;
      eng.lives = 3;
      eng.level = 1;
      eng.won = false;
      eng.attached = true;
      paddleGroup.scale.x = 1;
      buildLevel3D(1);
      spawnBall(0, PADDLE_Z - 0.5, 4.6, -7.6, false);
    };

    engineRef.current.startRun = startRun;
    engineRef.current.launchBall = () => {
      if (engineRef.current.state === 'PLAYING' && engineRef.current.attached) {
        engineRef.current.attached = false;
        soundFX.bump();
      }
    };

    buildLevel3D(1);
    spawnBall(0, PADDLE_Z - 0.5, 4.6, -7.6, false);

    if (!isSoftwareWebGL) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let timerId = 0;
    let timerIsTimeout = false;
    let hudAcc = 0;
    let disposed = false;

    const finishGame = (won: boolean) => {
      const eng = engineRef.current;
      eng.state = 'GAME_OVER';
      eng.won = won;
      if (won) soundFX.score();
      else soundFX.miss();
      saveGameResult('brick-blitz', eng.score, {
        won,
        bestMetricLabel: `${eng.score} Pkt · Level ${eng.level}`,
      });
      onScoreRecorded?.();
      setHud({ score: eng.score, lives: eng.lives, level: eng.level, won });
      setGameState('GAME_OVER');
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.033, clock.getDelta());
      const eng = engineRef.current;

      if (eng.state === 'PLAYING') {
        const move =
          (keysRef.current['KeyD'] || keysRef.current['ArrowRight'] ? 1 : 0) -
          (keysRef.current['KeyA'] || keysRef.current['ArrowLeft'] ? 1 : 0);
        eng.paddleX += move * 11.2 * dt;

        if (eng.wideTimer > 0) {
          eng.wideTimer -= dt;
          if (eng.wideTimer <= 0) {
            eng.paddleW = 2.5;
            paddleGroup.scale.x = 1;
          }
        }
        if (eng.fireTimer > 0) {
          eng.fireTimer -= dt;
          if (eng.fireTimer <= 0) {
            balls.forEach((b) => {
              b.fire = false;
              (b.mesh.material as THREE.MeshStandardMaterial).color.setHex(0xf8fafc);
              (b.mesh.material as THREE.MeshStandardMaterial).emissive.setHex(0x000000);
            });
          }
        }

        eng.paddleX = THREE.MathUtils.clamp(
          eng.paddleX,
          -ARENA_HALF_W + eng.paddleW / 2,
          ARENA_HALF_W - eng.paddleW / 2
        );
        paddleGroup.position.x = eng.paddleX;

        if (eng.attached && balls[0]) {
          balls[0].x = eng.paddleX;
          balls[0].z = PADDLE_Z - 0.5;
          balls[0].mesh.position.set(balls[0].x, BALL_R + 0.02, balls[0].z);
        } else {
          for (const b of balls) {
            b.x += b.vx * dt;
            b.z += b.vz * dt;

            if (b.x - BALL_R < -ARENA_HALF_W) {
              b.x = -ARENA_HALF_W + BALL_R;
              b.vx = Math.abs(b.vx);
              soundFX.bounce();
            } else if (b.x + BALL_R > ARENA_HALF_W) {
              b.x = ARENA_HALF_W - BALL_R;
              b.vx = -Math.abs(b.vx);
              soundFX.bounce();
            }

            if (b.z - BALL_R < ARENA_TOP_Z) {
              b.z = ARENA_TOP_Z + BALL_R;
              b.vz = Math.abs(b.vz);
              soundFX.bounce();
            }

            // Paddle collision
            if (
              b.vz > 0 &&
              b.z + BALL_R >= PADDLE_Z - 0.24 &&
              b.z - BALL_R <= PADDLE_Z + 0.24 &&
              Math.abs(b.x - eng.paddleX) <= eng.paddleW / 2 + BALL_R
            ) {
              const offset = (b.x - eng.paddleX) / (eng.paddleW / 2);
              const speed = Math.min(13.5, Math.hypot(b.vx, b.vz) * 1.015);
              const ang = offset * 1.08;
              b.vx = Math.sin(ang) * speed;
              b.vz = -Math.cos(ang) * speed;
              b.z = PADDLE_Z - 0.24 - BALL_R;
              soundFX.bump();
            }

            // Bricks collision
            for (const br of bricks) {
              if (br.hp <= 0) continue;
              const cx = THREE.MathUtils.clamp(b.x, br.x - br.w / 2, br.x + br.w / 2);
              const cz = THREE.MathUtils.clamp(b.z, br.z - br.d / 2, br.z + br.d / 2);
              const dx = b.x - cx;
              const dz = b.z - cz;
              if (dx * dx + dz * dz <= BALL_R * BALL_R) {
                br.hp -= b.fire ? 2 : 1;
                if (!b.fire) {
                  if (Math.abs(dx) > Math.abs(dz)) b.vx = -b.vx;
                  else b.vz = -b.vz;
                }
                if (br.hp <= 0) {
                  scene.remove(br.mesh);
                  eng.score += br.maxHp * 25;
                  soundFX.brickBreak(1 + (PADDLE_Z - br.z) / 14);
                  if (Math.random() < 0.2) {
                    const types: PowerType[] = ['wide', 'multi', 'fire'];
                    const type = types[Math.floor(Math.random() * types.length)];
                    const dMesh = new THREE.Mesh(
                      new THREE.CapsuleGeometry(0.16, 0.28, 4, 8),
                      new THREE.MeshStandardMaterial({
                        color: type === 'wide' ? 0x38bdf8 : type === 'multi' ? 0x10b981 : 0xf97316,
                        emissive: type === 'wide' ? 0x0284c7 : type === 'multi' ? 0x047857 : 0xc2410c,
                        roughness: 0.3,
                        metalness: 0.6,
                      })
                    );
                    dMesh.rotation.z = Math.PI / 2;
                    dMesh.position.set(br.x, 0.28, br.z);
                    scene.add(dMesh);
                    drops.push({ mesh: dMesh, x: br.x, z: br.z, type });
                  }
                } else {
                  (br.mesh.material as THREE.MeshStandardMaterial).metalness = 0.2;
                  soundFX.bounce();
                }
                if (!b.fire) break;
              }
            }

            b.mesh.position.set(b.x, BALL_R + 0.02, b.z);
          }

          bricks = bricks.filter((br) => br.hp > 0);
          balls = balls.filter((b) => {
            if (b.z > ARENA_BOT_Z + 0.8) {
              scene.remove(b.mesh);
              return false;
            }
            return true;
          });

          if (balls.length === 0) {
            eng.lives -= 1;
            soundFX.miss();
            if (eng.lives <= 0) {
              finishGame(false);
            } else {
              eng.attached = true;
              spawnBall(eng.paddleX, PADDLE_Z - 0.5, 4.6, -7.6, false);
            }
          }

          if (bricks.length === 0) {
            if (eng.level >= 5) {
              eng.score += eng.lives * 250;
              finishGame(true);
            } else {
              eng.level += 1;
              buildLevel3D(eng.level);
              balls.forEach((b) => scene.remove(b.mesh));
              drops.forEach((d) => scene.remove(d.mesh));
              balls = [];
              drops = [];
              eng.attached = true;
              spawnBall(eng.paddleX, PADDLE_Z - 0.5, 4.8 + eng.level * 0.3, -8.0, false);
              soundFX.score();
            }
          }
        }

        // Update Power Drops
        for (const dr of drops) {
          dr.z += 3.6 * dt;
          dr.mesh.position.z = dr.z;
          dr.mesh.rotation.y += 3.5 * dt;
          if (Math.abs(dr.z - PADDLE_Z) < 0.5 && Math.abs(dr.x - eng.paddleX) <= eng.paddleW / 2 + 0.3) {
            soundFX.swish();
            if (dr.type === 'wide') {
              eng.paddleW = 3.7;
              eng.wideTimer = 10;
              paddleGroup.scale.x = 1.48;
            } else if (dr.type === 'fire') {
              eng.fireTimer = 7;
              balls.forEach((b) => {
                b.fire = true;
                (b.mesh.material as THREE.MeshStandardMaterial).color.setHex(0xf97316);
                (b.mesh.material as THREE.MeshStandardMaterial).emissive.setHex(0x9a3412);
              });
            } else if (dr.type === 'multi' && balls.length > 0) {
              const base = balls[0];
              spawnBall(base.x, base.z, -Math.abs(base.vx) - 1.4, -Math.abs(base.vz), base.fire);
              spawnBall(base.x, base.z, Math.abs(base.vx) + 1.4, -Math.abs(base.vz), base.fire);
            }
            dr.z = 999;
          }
        }
        drops = drops.filter((d) => {
          if (d.z > ARENA_BOT_Z + 1) {
            scene.remove(d.mesh);
            return false;
          }
          return true;
        });
      }

      hudAcc += dt;
      if (hudAcc >= 0.08 && eng.state === 'PLAYING') {
        hudAcc = 0;
        setHud({ score: eng.score, lives: eng.lives, level: eng.level, won: eng.won });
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
  }, [onScoreRecorded]);

  const startGame = useCallback(() => {
    soundFX.whistle();
    engineRef.current.startRun();
    setHud({ score: 0, lives: 3, level: 1, won: false });
    setGameState('PLAYING');
  }, []);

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
      keysRef.current[e.code] = true;
      if (e.code === 'Space' && gameState === 'PLAYING') {
        e.preventDefault();
        engineRef.current.launchBall();
      }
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

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const eng = engineRef.current;
    if (eng.state !== 'PLAYING' || !mountRef.current || !eng.camera) return;
    const rect = mountRef.current.getBoundingClientRect();
    pointerNdcRef.current.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycasterRef.current.setFromCamera(pointerNdcRef.current, eng.camera);
    if (raycasterRef.current.ray.intersectPlane(floorPlaneRef.current, hitPointRef.current)) {
      eng.paddleX = THREE.MathUtils.clamp(
        hitPointRef.current.x,
        -ARENA_HALF_W + eng.paddleW / 2,
        ARENA_HALF_W - eng.paddleW / 2
      );
    }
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
            <span className="text-xs text-slate-400 mr-2">Level</span>
            <span className="font-mono text-xl font-bold tabular-nums text-[#F97316]">{hud.level}/5</span>
          </div>
          <div>
            <span className="text-xs text-slate-400 mr-2">Leben</span>
            <span className="font-mono text-xl font-bold tabular-nums text-white">{hud.lives}</span>
          </div>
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
        className="relative w-full aspect-[16/9] bg-[#0B111C] rounded-xl overflow-hidden border border-white/10 touch-none"
        onPointerMove={handlePointerMove}
        onPointerDown={() => engineRef.current.launchBall()}
      >
        <div ref={mountRef} className="w-full h-full" />

        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-[#0E1218]/88 flex items-center justify-center p-6">
            <div className="bg-[#171D26] border border-white/15 rounded-xl p-6 sm:p-8 max-w-md w-full flex flex-col gap-5">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">Brick Blitz 3D</h2>
                <p className="text-sm text-slate-400 mt-1.5">
                  Räume alle 5 dreidimensionalen Block-Formationen ab. Fange Kapseln für breitere Schläger, 3x Multiball und Feuerbälle.
                </p>
              </div>
              <div className="text-xs text-slate-400 bg-[#0E1218] p-3.5 rounded-lg border border-white/10">
                Steuerung: Maus / Touch über das 3D-Feld bewegen oder A / D · Klick oder Leertaste zum Starten
              </div>
              <button
                onClick={startGame}
                className="w-full py-2.5 bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold rounded-lg transition-colors"
              >
                3D-Level 1 starten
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
                  <h3 className="font-display text-2xl font-bold text-white">
                    {hud.won ? 'Alle 5 Level geschafft!' : 'Keine Leben mehr'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Endstand: {hud.score} Punkte · Level {hud.level}
                  </p>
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

      {showTouchControls && (
        <div className="flex items-center gap-3 px-4 py-3.5 bg-[#171D26] border border-white/10 rounded-xl select-none touch-none">
          <div
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = THREE.MathUtils.clamp((e.clientX - rect.left) / rect.width, 0, 1);
              const eng = engineRef.current;
              eng.paddleX = THREE.MathUtils.lerp(
                -ARENA_HALF_W + eng.paddleW / 2,
                ARENA_HALF_W - eng.paddleW / 2,
                ratio
              );
            }}
            onPointerMove={(e) => {
              if (e.buttons === 0 && e.pointerType === 'mouse') return;
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = THREE.MathUtils.clamp((e.clientX - rect.left) / rect.width, 0, 1);
              const eng = engineRef.current;
              eng.paddleX = THREE.MathUtils.lerp(
                -ARENA_HALF_W + eng.paddleW / 2,
                ARENA_HALF_W - eng.paddleW / 2,
                ratio
              );
            }}
            className="flex-1 min-h-[52px] bg-[#0E1218] border border-white/15 rounded-xl flex items-center justify-center text-xs font-medium text-slate-300 touch-none select-none cursor-ew-resize"
          >
            Hier wischen für Schläger
          </div>
          <button
            onPointerDown={(e) => {
              e.preventDefault();
              engineRef.current.launchBall();
            }}
            className="min-h-[52px] px-5 py-3 bg-[#F97316] active:bg-[#EA580C] text-white text-xs font-bold rounded-xl select-none touch-none whitespace-nowrap"
          >
            Ball abfeuern
          </button>
        </div>
      )}
    </div>
  );
};
