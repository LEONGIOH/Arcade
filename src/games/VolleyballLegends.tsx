import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Camera,
  Check,
  Coins,
  Copy,
  Gamepad2,
  Gift,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Ticket,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { soundFX } from '../utils/sound';
import { saveGameResult } from '../utils/scores';
import {
  addAdminLuckySpins,
  addGachaCoins,
  AdminGiftEntry,
  assignStyleToSlot,
  createAdminGiftCode,
  GACHA_BANNERS,
  GachaBannerId,
  GachaProfile,
  GachaPullResult,
  getEffectiveStyleConfig,
  getEquippedStyleFromProfile,
  loadAdminGiftHistory,
  loadGachaProfile,
  MEGA_SPIN_COST,
  MULTI_SPIN_COST,
  performGachaRoll,
  PITY_THRESHOLD,
  redeemGiftCode,
  selectActiveSlot,
  STANDARD_SPIN_COST,
  verifyAdminCode,
} from '../utils/gacha';
import { MobileJoystick } from '../components/MobileJoystick';
import { SkillActionCard } from '../components/SkillActionCard';
import {
  createShadowBlobTexture,
  createStudioRenderer,
  createVolleyballTexture,
  disposeSceneResources,
  isSoftwareWebGL,
  scheduleNextFrame,
} from '../utils/threeSetup';
import {
  ARENA_THEMES,
  ArenaTheme,
  BALL_RADIUS,
  build3DStadium,
  buildAthleteMesh,
  CameraPreset,
  COURT_HALF_X,
  COURT_HALF_Z,
  createCourtThemeTexture,
  createScoreboardTexture,
  Difficulty,
  MatchMode,
  NET_HEIGHT,
  PlayerStyle,
  StyleConfig,
  STYLES,
  updateScoreboardCanvas,
} from './volleyball3dAssets';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

const GRAVITY = 22.5;
const BALL_GRAVITY = 11.8;

interface PlayerEntity {
  id: string;
  team: 'left' | 'right';
  role: 'human' | 'ai' | 'human2';
  style: StyleConfig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  prevVx: number;
  prevVz: number;
  prevY: number;
  facingX: 1 | -1;
  diveTimer: number;
  diveCooldown: number;
  swingTimer: number;
  stridePhase: number;
  squash: number;
  squashVel: number;
  twistY: number;
  twistVel: number;
  bankX: number;
  leanZ: number;
  actionPose: 'none' | 'spike' | 'bump' | 'set' | 'block';
  actionPoseTimer: number;
  color: number;
  mesh: THREE.Group;
  shadow: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  bodyGroup: THREE.Group;
  head: THREE.Mesh;
  auraRing: THREE.Mesh;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface VolleyballLegendsProps {
  onScoreRecorded?: () => void;
  onExit?: () => void;
}

// Reusable math temporaries (Zero-GC render loop)
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _currentLook = new THREE.Vector3(0, 1.5, 0);
const _fanDummy = new THREE.Object3D();

export const VolleyballLegends: React.FC<VolleyballLegendsProps> = ({ onScoreRecorded, onExit }) => {
  const [gachaProfile, setGachaProfile] = useState<GachaProfile>(() => loadGachaProfile());
  const [menuTab, setMenuTab] = useState<'setup' | 'gacha' | 'admin'>('setup');
  const [gachaBanner, setGachaBanner] = useState<GachaBannerId>('all');
  const [targetSlot, setTargetSlot] = useState<0 | 1>(() => (loadGachaProfile().slots[1] === null ? 1 : 0));
  const [gachaSpinning, setGachaSpinning] = useState(false);
  const [gachaRollingStyle, setGachaRollingStyle] = useState<StyleConfig | null>(null);
  const [gachaResults, setGachaResults] = useState<GachaPullResult[]>([]);
  const [giftCodeInput, setGiftCodeInput] = useState('');
  const [giftRedeemFeedback, setGiftRedeemFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [adminCodeInput, setAdminCodeInput] = useState('');
  const [adminError, setAdminError] = useState('');
  const [giftType, setGiftType] = useState<'lucky' | 'normal'>('lucky');
  const [giftAmount, setGiftAmount] = useState<number>(5);
  const [giftRecipient, setGiftRecipient] = useState('');
  const [giftHistory, setGiftHistory] = useState<AdminGiftEntry[]>(() => loadAdminGiftHistory());
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [mode, setMode] = useState<MatchMode>('2v2');
  const [playerStyle, setPlayerStyle] = useState<PlayerStyle>(() =>
    getEquippedStyleFromProfile(loadGachaProfile())
  );
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [targetPoints, setTargetPoints] = useState<number>(7);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('behind');
  const [arenaTheme, setArenaTheme] = useState<ArenaTheme>('hall');
  const [muted, setMuted] = useState<boolean>(soundFX.isMuted());
  const [isNativeFullscreen, setIsNativeFullscreen] = useState<boolean>(false);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 1024
      : false
  );
  const [bannerText, setBannerText] = useState<{ text: string; color: string } | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [isAirborne, setIsAirborne] = useState(false);

  const [hud, setHud] = useState({
    leftScore: 0,
    rightScore: 0,
    leftTouches: 0,
    rightTouches: 0,
    flow: 0,
    meteorFlowActive: false,
    meteorFlowSeconds: 0,
    spikesLanded: 0,
    blocks: 0,
    dives: 0,
    coinsEarned: 0,
    winner: '' as '' | 'left' | 'right',
    endReason: '',
  });

  const mountRef = useRef<HTMLDivElement | null>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const touchMoveRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const camOrbitRef = useRef<{ pointerId: number | null; lastX: number; lastY: number; yaw: number; pitch: number }>({
    pointerId: null,
    lastX: 0,
    lastY: 0,
    yaw: 0,
    pitch: -0.16,
  });

  const cameraPresetRef = useRef<CameraPreset>('behind');
  const modeRef = useRef<MatchMode>('2v2');
  const difficultyRef = useRef<Difficulty>('medium');
  const targetPointsRef = useRef<number>(7);
  const arenaThemeRef = useRef<ArenaTheme>('hall');
  const gachaProfileRef = useRef<GachaProfile>(gachaProfile);
  const gachaTimerRef = useRef<number | null>(null);

  useEffect(() => {
    gachaProfileRef.current = gachaProfile;
  }, [gachaProfile]);

  useEffect(() => {
    return () => {
      if (gachaTimerRef.current !== null) window.clearTimeout(gachaTimerRef.current);
    };
  }, []);

  useEffect(() => {
    cameraPresetRef.current = cameraPreset;
    camOrbitRef.current.yaw = 0;
    camOrbitRef.current.pitch = -0.16;
  }, [cameraPreset]);

  useEffect(() => {
    modeRef.current = mode;
    if (mode === 'local2p' && cameraPresetRef.current === 'behind') {
      setCameraPreset('broadcast');
    }
  }, [mode]);

  useEffect(() => {
    difficultyRef.current = difficulty;
  }, [difficulty]);

  useEffect(() => {
    targetPointsRef.current = targetPoints;
  }, [targetPoints]);

  const engineRef = useRef<{
    scene: THREE.Scene;
    renderer: THREE.WebGLRenderer;
    players: PlayerEntity[];
    ballPos: THREE.Vector3;
    ballVel: THREE.Vector3;
    ballMesh: THREE.Mesh;
    ballShadow: THREE.Mesh;
    ballRing: THREE.Mesh;
    ballSpin: number;
    isMeteor: boolean;
    lastTouchTeam: 'left' | 'right' | null;
    trailMeshes: THREE.Mesh[];
    trailPositions: THREE.Vector3[];
    sparks: SparkParticle[];
    shockwave: THREE.Mesh;
    shockwaveLife: number;
    netShake: number;
    crowdCheerTimer: number;
    state: GameState;
    leftScore: number;
    rightScore: number;
    leftTouches: number;
    rightTouches: number;
    touchCooldown: number;
    flow: number;
    meteorFlowTimer: number;
    meteorFlowDuration: number;
    spikesLanded: number;
    blocks: number;
    dives: number;
    serveTeam: 'left' | 'right';
    waitingServe: boolean;
    serveTossed: boolean;
    serveTimer: number;
    pointPauseTimer: number;
    shakeTimer: number;
    hitStopTimer: number;
    spikeBufferTimer: number;
    shadowTex: THREE.CanvasTexture;
    spawnBurst: (x: number, y: number, z: number, colorHex: number, count?: number, withWave?: boolean) => void;
    applyArenaTheme: (theme: ArenaTheme) => void;
    refreshScoreboard: () => void;
    rebuildMatch: (m: MatchMode, s: PlayerStyle) => void;
    triggerAction: (action: 'jump' | 'spike' | 'set' | 'dive', playerId?: string) => void;
    activateMeteorFlow: () => void;
  } | null>(null);

  useEffect(() => {
    arenaThemeRef.current = arenaTheme;
    engineRef.current?.applyArenaTheme(arenaTheme);
  }, [arenaTheme]);

  const showBanner = useCallback((text: string, color: string) => {
    setBannerText({ text, color });
    window.setTimeout(() => {
      setBannerText((curr) => (curr?.text === text ? null : curr));
    }, 1450);
  }, []);

  const awardPoint = useCallback(
    (scoringTeam: 'left' | 'right', reason: string) => {
      const eng = engineRef.current;
      if (!eng || eng.pointPauseTimer > 0) return;

      if (scoringTeam === 'left') {
        eng.leftScore += 1;
        soundFX.score();
      } else {
        eng.rightScore += 1;
        soundFX.miss();
      }

      eng.serveTeam = scoringTeam;
      eng.leftTouches = 0;
      eng.rightTouches = 0;
      eng.isMeteor = false;
      eng.pointPauseTimer = 1.05;
      eng.crowdCheerTimer = 1.5;
      eng.refreshScoreboard();
      eng.spawnBurst(
        eng.ballPos.x,
        BALL_RADIUS + 0.1,
        eng.ballPos.z,
        scoringTeam === 'left' ? 0x38bdf8 : 0xf87171,
        16,
        true
      );

      showBanner(
        scoringTeam === 'left' ? `PUNKT TEAM BLAU · ${reason}` : `PUNKT TEAM ROT · ${reason}`,
        scoringTeam === 'left' ? '#38BDF8' : '#F87171'
      );

      if (eng.leftScore >= targetPointsRef.current || eng.rightScore >= targetPointsRef.current) {
        const winner: 'left' | 'right' = eng.leftScore >= targetPointsRef.current ? 'left' : 'right';
        eng.state = 'GAME_OVER';
        soundFX.whistle();
        const totalScore = eng.leftScore * 120 + eng.spikesLanded * 40 + eng.blocks * 55 + eng.dives * 25;
        const diffBonus = difficultyRef.current === 'legend' ? 85 : difficultyRef.current === 'medium' ? 35 : 0;
        // Coins for Normal Spins are earned strictly on Wins!
        const coinsEarned =
          winner === 'left'
            ? 150 + diffBonus + eng.leftScore * 14 + eng.spikesLanded * 8 + eng.blocks * 12
            : 0;
        if (coinsEarned > 0) {
          setGachaProfile((prev) => addGachaCoins(prev, coinsEarned));
        }

        saveGameResult('volleyball-legends', totalScore, {
          won: winner === 'left',
          bestMetricLabel: `${eng.leftScore}:${eng.rightScore} (3D ${modeRef.current.toUpperCase()})`,
        });
        onScoreRecorded?.();
        setHud({
          leftScore: eng.leftScore,
          rightScore: eng.rightScore,
          leftTouches: 0,
          rightTouches: 0,
          flow: Math.round(eng.flow),
          meteorFlowActive: eng.meteorFlowTimer > 0,
          meteorFlowSeconds: Number(eng.meteorFlowTimer.toFixed(1)),
          spikesLanded: eng.spikesLanded,
          blocks: eng.blocks,
          dives: eng.dives,
          coinsEarned,
          winner,
          endReason: reason,
        });
        setGameState('GAME_OVER');
      }
    },
    [onScoreRecorded, showBanner]
  );

  // Setup Three.js 3D Arena Scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createStudioRenderer(container);
    const { renderer, envTexture } = bundle;
    const canvasEl = renderer.domElement;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    canvasEl.addEventListener('webglcontextlost', onContextLost);
    canvasEl.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const initTheme = ARENA_THEMES[arenaThemeRef.current];
    scene.background = new THREE.Color(initTheme.bgHex);
    scene.fog = new THREE.FogExp2(initTheme.bgHex, initTheme.fogDensity);
    scene.environment = envTexture;

    const camera = new THREE.PerspectiveCamera(
      58,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      140
    );
    camera.position.set(-10.8, 2.75, 1.0);
    camera.lookAt(1.8, 1.65, 0.6);

    // 3-Point Arena Lighting
    const hemi = new THREE.HemisphereLight(initTheme.ambientSky, initTheme.ambientGround, 0.78);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(initTheme.keyColor, 2.05);
    keyLight.position.set(6, 16, 10);
    keyLight.castShadow = !isSoftwareWebGL;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 12;
    keyLight.shadow.camera.bottom = -12;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 45;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(initTheme.rimColor, 0.85);
    rimLight.position.set(-10, 8, -10);
    scene.add(rimLight);

    // Outer Arena Floor
    const outerFloorMat = new THREE.MeshStandardMaterial({
      color: initTheme.outerFloorHex,
      roughness: 0.9,
      metalness: 0.05,
    });
    const outerFloor = new THREE.Mesh(new THREE.PlaneGeometry(110, 90), outerFloorMat);
    outerFloor.rotation.x = -Math.PI / 2;
    outerFloor.position.y = -0.02;
    outerFloor.receiveShadow = true;
    scene.add(outerFloor);

    // Selectable Theme Court Floor
    let courtTex = createCourtThemeTexture(renderer, arenaThemeRef.current);
    const courtMat = new THREE.MeshStandardMaterial({
      map: courtTex,
      roughness: initTheme.courtRoughness,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const courtFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(COURT_HALF_X * 2 + 2.2, COURT_HALF_Z * 2 + 2.0),
      courtMat
    );
    courtFloor.rotation.x = -Math.PI / 2;
    courtFloor.position.y = 0;
    courtFloor.receiveShadow = true;
    scene.add(courtFloor);

    // 3D Stadium (3-Sided Bleachers, Instanced Crowd, Truss, Palms, Ref Stand)
    const stadium = build3DStadium();
    scene.add(stadium.group);

    // 3D Overhead Stadium Scoreboard
    const scoreboardTex = createScoreboardTexture(0, 0, arenaThemeRef.current);
    const scoreboardFrame = new THREE.Group();
    const boardBacking = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 2.2, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 })
    );
    scoreboardFrame.add(boardBacking);
    const boardFace = new THREE.Mesh(
      new THREE.PlaneGeometry(6.2, 1.9),
      new THREE.MeshBasicMaterial({ map: scoreboardTex })
    );
    boardFace.position.z = 0.16;
    scoreboardFrame.add(boardFace);
    scoreboardFrame.position.set(0, 5.8, -COURT_HALF_Z - 6.8);
    scene.add(scoreboardFrame);

    // 3D Net Assembly + Red/White Antennas
    const netGroup = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55, metalness: 0.1 });
    const antennaWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    const antennaRed = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });

    [-COURT_HALF_Z - 0.55, COURT_HALF_Z + 0.55].forEach((pz) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, NET_HEIGHT + 0.35, 12), poleMat);
      pole.position.set(0, (NET_HEIGHT + 0.35) / 2, pz);
      pole.castShadow = true;
      netGroup.add(pole);

      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.5, 12), padMat);
      pad.position.set(0, 0.75, pz);
      netGroup.add(pad);
    });

    // Net sideline antennas
    [-COURT_HALF_Z, COURT_HALF_Z].forEach((az) => {
      for (let seg = 0; seg < 6; seg++) {
        const ant = new THREE.Mesh(
          new THREE.CylinderGeometry(0.02, 0.02, 0.14, 6),
          seg % 2 === 0 ? antennaRed : antennaWhite
        );
        ant.position.set(0, NET_HEIGHT + 0.12 + seg * 0.14, az);
        netGroup.add(ant);
      }
    });

    const tape = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.1, COURT_HALF_Z * 2 + 0.9),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5, metalness: 0.05 })
    );
    tape.position.set(0, NET_HEIGHT, 0);
    tape.castShadow = true;
    netGroup.add(tape);

    const netMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(COURT_HALF_Z * 2 + 0.8, 1.05, 18, 6),
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        wireframe: true,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
      })
    );
    netMesh.rotation.y = Math.PI / 2;
    netMesh.position.set(0, NET_HEIGHT - 0.55, 0);
    netGroup.add(netMesh);
    scene.add(netGroup);

    // 3D Volleyball + Floor Landing Prediction Ring + Ball Shadow
    const ballTex = createVolleyballTexture(renderer);
    const ballMat = new THREE.MeshStandardMaterial({
      map: ballTex,
      roughness: 0.36,
      metalness: 0.06,
      emissive: new THREE.Color(0x000000),
    });
    const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 24, 18), ballMat);
    ballMesh.castShadow = true;
    scene.add(ballMesh);

    const shadowTex = createShadowBlobTexture();
    const ballShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.58 })
    );
    ballShadow.rotation.x = -Math.PI / 2;
    ballShadow.position.y = 0.02;
    scene.add(ballShadow);

    const ballRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.46, 28),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
    );
    ballRing.rotation.x = -Math.PI / 2;
    ballRing.position.y = 0.025;
    scene.add(ballRing);

    // Meteor Trail Pool
    const trailMeshes: THREE.Mesh[] = [];
    const trailPositions: THREE.Vector3[] = [];
    for (let i = 0; i < 10; i++) {
      const tm = new THREE.Mesh(
        new THREE.SphereGeometry(BALL_RADIUS * (1 - i * 0.07), 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0 })
      );
      tm.visible = false;
      scene.add(tm);
      trailMeshes.push(tm);
      trailPositions.push(new THREE.Vector3());
    }

    // Pooled 3D Sparks + Impact Shockwave Ring
    const sparks: SparkParticle[] = [];
    const sparkGeo = new THREE.SphereGeometry(0.075, 6, 6);
    for (let i = 0; i < 28; i++) {
      const sm = new THREE.Mesh(
        sparkGeo,
        new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0 })
      );
      sm.visible = false;
      scene.add(sm);
      sparks.push({ mesh: sm, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.4 });
    }

    const shockwave = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.55, 28),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0, side: THREE.DoubleSide })
    );
    shockwave.rotation.x = -Math.PI / 2;
    shockwave.visible = false;
    scene.add(shockwave);

    if (!isSoftwareWebGL) {
      renderer.compile(scene, camera);
    }

    const spawnBurst = (
      x: number,
      y: number,
      z: number,
      colorHex: number,
      count = 14,
      withWave = false
    ) => {
      const eng = engineRef.current;
      if (!eng) return;
      let spawned = 0;
      for (const sp of eng.sparks) {
        if (sp.life <= 0 && spawned < count) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 2.6 + Math.random() * 5.2;
          sp.vx = Math.cos(angle) * speed;
          sp.vy = 2.0 + Math.random() * 4.5;
          sp.vz = Math.sin(angle) * speed;
          sp.maxLife = 0.3 + Math.random() * 0.25;
          sp.life = sp.maxLife;
          sp.mesh.position.set(x, y, z);
          (sp.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
          sp.mesh.visible = true;
          spawned++;
        }
      }
      if (withWave) {
        eng.shockwave.position.set(x, Math.max(0.03, y * 0.2), z);
        eng.shockwave.scale.set(0.5, 0.5, 1);
        (eng.shockwave.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
        eng.shockwave.visible = true;
        eng.shockwaveLife = 0.35;
      }
    };

    const refreshScoreboard = () => {
      const eng = engineRef.current;
      const canvas = scoreboardTex.image as HTMLCanvasElement;
      const ctx = canvas.getContext('2d');
      if (!ctx || !eng) return;
      updateScoreboardCanvas(ctx, canvas.width, canvas.height, eng.leftScore, eng.rightScore, arenaThemeRef.current);
      scoreboardTex.needsUpdate = true;
    };

    const applyArenaTheme = (themeId: ArenaTheme) => {
      const cfg = ARENA_THEMES[themeId];
      scene.background = new THREE.Color(cfg.bgHex);
      scene.fog = new THREE.FogExp2(cfg.bgHex, cfg.fogDensity);
      outerFloorMat.color.setHex(cfg.outerFloorHex);
      stadium.bleacherMat.color.setHex(cfg.bleacherHex);
      stadium.palmGroup.visible = themeId === 'beach';
      hemi.color.setHex(cfg.ambientSky);
      hemi.groundColor.setHex(cfg.ambientGround);
      keyLight.color.setHex(cfg.keyColor);
      rimLight.color.setHex(cfg.rimColor);
      courtMat.roughness = cfg.courtRoughness;

      const oldTex = courtTex;
      courtTex = createCourtThemeTexture(renderer, themeId);
      courtMat.map = courtTex;
      courtMat.needsUpdate = true;
      oldTex.dispose();
      refreshScoreboard();
    };

    const rebuildMatch = (selectedMode: MatchMode, styleId: PlayerStyle) => {
      const eng = engineRef.current;
      if (!eng) return;

      eng.players.forEach((p) => {
        scene.remove(p.mesh);
        scene.remove(p.shadow);
      });
      eng.players = [];

      const addPlayer = (
        id: string,
        team: 'left' | 'right',
        role: 'human' | 'ai' | 'human2',
        style: StyleConfig,
        x: number,
        z: number,
        color: number
      ) => {
        const built = buildAthleteMesh(
          color,
          style.accent,
          role !== 'ai',
          role === 'human' ? 0x38bdf8 : 0xf87171
        );
        built.root.position.set(x, 0, z);
        if (team === 'right') built.root.rotation.y = Math.PI;
        scene.add(built.root);

        const sh = new THREE.Mesh(
          new THREE.PlaneGeometry(1.15, 1.15),
          new THREE.MeshBasicMaterial({ map: eng.shadowTex, transparent: true, depthWrite: false, opacity: 0.5 })
        );
        sh.rotation.x = -Math.PI / 2;
        sh.position.set(x, 0.018, z);
        scene.add(sh);

        eng.players.push({
          id,
          team,
          role,
          style,
          x,
          y: 0,
          z,
          vx: 0,
          vy: 0,
          vz: 0,
          prevVx: 0,
          prevVz: 0,
          prevY: 0,
          facingX: team === 'left' ? 1 : -1,
          diveTimer: 0,
          diveCooldown: 0,
          swingTimer: 0,
          stridePhase: 0,
          squash: 0,
          squashVel: 0,
          twistY: 0,
          twistVel: 0,
          bankX: 0,
          leanZ: 0,
          actionPose: 'none',
          actionPoseTimer: 0,
          color,
          mesh: built.root,
          shadow: sh,
          leftArm: built.leftArm,
          rightArm: built.rightArm,
          leftLeg: built.leftLeg,
          rightLeg: built.rightLeg,
          bodyGroup: built.bodyGroup,
          head: built.head,
          auraRing: built.auraRing,
        });
      };

      const masteryLv = gachaProfileRef.current.mastery[styleId] ?? 0;
      const chosenStyle = getEffectiveStyleConfig(styleId, masteryLv);
      addPlayer('p1', 'left', 'human', chosenStyle, -6.2, 1.0, 0x1d4ed8);

      if (selectedMode === '2v2') {
        addPlayer('p1_ally', 'left', 'ai', STYLES.libero, -2.8, -1.8, 0x2563eb);
      }

      if (selectedMode === 'local2p') {
        addPlayer('p2_local', 'right', 'human2', STYLES.spiker, 6.2, 0.0, 0xdc2626);
      } else {
        addPlayer('ai_1', 'right', 'ai', STYLES.spiker, 6.2, 1.0, 0xdc2626);
        if (selectedMode === '2v2') {
          addPlayer('ai_2', 'right', 'ai', STYLES.blocker, 2.8, -1.8, 0xb91c1c);
        }
      }

      eng.leftScore = 0;
      eng.rightScore = 0;
      eng.leftTouches = 0;
      eng.rightTouches = 0;
      eng.touchCooldown = 0;
      eng.flow = 0;
      eng.meteorFlowTimer = 0;
      eng.meteorFlowDuration = 8.0;
      eng.spikesLanded = 0;
      eng.blocks = 0;
      eng.dives = 0;
      eng.serveTeam = 'left';
      eng.waitingServe = true;
      eng.serveTossed = false;
      eng.serveTimer = 0.8;
      eng.pointPauseTimer = 0;
      eng.isMeteor = false;
      eng.lastTouchTeam = null;
      eng.ballPos.set(-5.65, 2.05, 1.0);
      eng.ballVel.set(0, 0, 0);
      refreshScoreboard();
    };

    // Helper: Convert camera-space input (left/right & up/down) into court-world (vx, vz)
    const mapInputToWorld = (inX: number, inY: number): { wx: number; wz: number } => {
      if (cameraPresetRef.current === 'behind') {
        const yaw = camOrbitRef.current.yaw;
        const forward = -inY;
        const right = inX;
        return {
          wx: forward * Math.cos(yaw) - right * Math.sin(yaw),
          wz: forward * Math.sin(yaw) + right * Math.cos(yaw),
        };
      }
      // Side cameras ('broadcast' / 'net'): Right => +X, Down => +Z
      return { wx: inX, wz: inY };
    };

    const getPlayerRawInput = (playerId: string): { inX: number; inY: number } => {
      if (playerId === 'p1') {
        const kx =
          (keysRef.current['KeyD'] ? 1 : 0) - (keysRef.current['KeyA'] ? 1 : 0);
        const ky =
          (keysRef.current['KeyS'] ? 1 : 0) - (keysRef.current['KeyW'] ? 1 : 0);
        const tx = touchMoveRef.current.x;
        const ty = touchMoveRef.current.z;
        return {
          inX: kx !== 0 ? kx : tx,
          inY: ky !== 0 ? ky : ty,
        };
      }
      return {
        inX: (keysRef.current['ArrowRight'] ? 1 : 0) - (keysRef.current['ArrowLeft'] ? 1 : 0),
        inY: (keysRef.current['ArrowDown'] ? 1 : 0) - (keysRef.current['ArrowUp'] ? 1 : 0),
      };
    };

    const triggerAction = (action: 'jump' | 'spike' | 'set' | 'dive', playerId = 'p1') => {
      const eng = engineRef.current;
      if (!eng || eng.state !== 'PLAYING') return;
      const p = eng.players.find((pl) => pl.id === playerId);
      if (!p) return;

      // Volleyball Legends Jump-Serve Toss OR Direct Serve
      if (eng.waitingServe && p.team === eng.serveTeam && p.role !== 'ai') {
        const jumpBoost = p.id === 'p1' && eng.meteorFlowTimer > 0 ? 1.14 : 1.0;
        const servePower = p.style.id === 'server' ? 1.32 : 1.0;
        if (!eng.serveTossed && action === 'jump') {
          eng.serveTossed = true;
          eng.waitingServe = false;
          eng.ballVel.set((p.team === 'left' ? 1 : -1) * 1.15, 8.4, 0);
          p.vy = p.style.jumpVel * jumpBoost;
          p.y = 0.04;
          p.squashVel = -3.8;
          p.swingTimer = 0.16;
          soundFX.set();
          showBanner('SPRUNG-AUFSCHLAG · JETZT SPIKE!', '#38BDF8');
          return;
        }
        eng.waitingServe = false;
        eng.serveTossed = false;
        const dirX = p.team === 'left' ? 1 : -1;
        eng.ballVel.set(dirX * 6.4 * servePower, 8.6, -p.z * 0.32);
        eng.lastTouchTeam = p.team;
        eng.leftTouches = 0;
        eng.rightTouches = 0;
        p.swingTimer = 0.2;
        p.actionPose = 'bump';
        p.actionPoseTimer = 0.24;
        p.twistVel = dirX * 4.5;
        if (p.style.id === 'server') {
          spawnBurst(eng.ballPos.x, eng.ballPos.y, eng.ballPos.z, p.style.trailHex, 10, true);
        }
        soundFX.bump();
        return;
      }

      const onGround = p.y <= 0.12 && p.vy <= 1.0;
      const isJumpingOrAir = !onGround;
      const dist = Math.hypot(eng.ballPos.x - p.x, eng.ballPos.y - (p.y + 1.35), eng.ballPos.z - p.z);

      if (action === 'jump' && p.y <= 0.05 && p.diveTimer <= 0) {
        const jumpBoost = p.id === 'p1' && eng.meteorFlowTimer > 0 ? 1.14 : 1.0;
        p.vy = p.style.jumpVel * jumpBoost;
        p.y = 0.04;
        p.vx *= 1.06;
        p.vz *= 1.06;
        p.squashVel = -4.2;
        spawnBurst(p.x, 0.08, p.z, p.id === 'p1' && eng.meteorFlowTimer > 0 ? 0xfbbf24 : 0xe2e8f0, 6, false);
        return;
      }

      if (action === 'dive' && p.y <= 0.08 && p.diveCooldown <= 0) {
        const raw = getPlayerRawInput(playerId);
        const mapped =
          playerId === 'p1' ? mapInputToWorld(raw.inX, raw.inY) : { wx: raw.inX, wz: raw.inY };
        const len = Math.hypot(mapped.wx, mapped.wz);
        const dirX = len > 0.05 ? mapped.wx / len : p.facingX;
        const dirZ = len > 0.05 ? mapped.wz / len : 0;
        const flowSpeedMult = p.id === 'p1' && eng.meteorFlowTimer > 0 ? 1.18 : 1.0;
        p.diveTimer = 0.34;
        p.diveCooldown = 0.62 * p.style.diveCooldownMult;
        p.vx = dirX * 11.2 * p.style.diveDist * flowSpeedMult;
        p.vz = dirZ * 9.0 * p.style.diveDist * flowSpeedMult;
        p.vy = 3.8;
        p.squashVel = -3.4;
        if (playerId === 'p1') eng.dives += 1;
        spawnBurst(p.x, 0.2, p.z, p.style.trailHex, 8, false);
        soundFX.bump();
        return;
      }

      const guardianBonus = p.style.id === 'guardian' && !isJumpingOrAir ? 0.3 : 0;
      const flowReachBonus = p.id === 'p1' && eng.meteorFlowTimer > 0 ? 0.25 : 0;
      const hitReach = 2.65 + p.style.reachBonus + guardianBonus + flowReachBonus;

      // Only buffer Spike when already jumping/airborne — standing BUMP never turns into delayed spike
      if (action === 'spike' && playerId === 'p1' && isJumpingOrAir && dist >= hitReach) {
        eng.spikeBufferTimer = 0.22;
      }

      if ((action === 'spike' || action === 'set') && dist < hitReach && eng.touchCooldown <= 0) {
        p.swingTimer = 0.28;
        eng.touchCooldown = 0.16;
        const isLeft = p.team === 'left';

        if (eng.lastTouchTeam !== p.team) {
          if (isLeft) {
            eng.leftTouches = 1;
            eng.rightTouches = 0;
          } else {
            eng.rightTouches = 1;
            eng.leftTouches = 0;
          }
        } else {
          if (isLeft) eng.leftTouches += 1;
          else eng.rightTouches += 1;
        }
        eng.lastTouchTeam = p.team;

        const touches = isLeft ? eng.leftTouches : eng.rightTouches;
        if (touches > 3) {
          awardPoint(isLeft ? 'right' : 'left', '4 Kontakte (Regelfehler)');
          return;
        }

        if (action === 'set') {
          // Straight upward set right above the player
          eng.ballVel.set(0, 9.2 * p.style.setPowerBoost, 0);
          eng.isMeteor = isLeft && eng.meteorFlowTimer > 0;
          p.actionPose = 'set';
          p.actionPoseTimer = 0.26;
          p.squashVel = 2.8;
          if (isLeft && eng.meteorFlowTimer <= 0) {
            const setFlow =
              (p.style.id === 'setter' || p.style.id === 'twins' || p.style.id === 'chronos' ? 24 : 15) *
              p.style.flowGain;
            eng.flow = Math.min(100, eng.flow + setFlow);
          }
          spawnBurst(eng.ballPos.x, eng.ballPos.y, eng.ballPos.z, p.style.trailHex, 9, false);
          soundFX.set();
        } else if (isJumpingOrAir) {
          // Spike is strictly airborne — drives the ball strongly FORWARD and DOWNWARD
          const isMeteor = isLeft && eng.meteorFlowTimer > 0;
          const styleMult =
            p.style.id === 'timeskip'
              ? 1.08
              : p.style.id === 'twins'
              ? 1.1
              : p.style.id === 'godspeed'
              ? 1.12
              : p.style.id === 'chronos'
              ? 1.14
              : 1.0;
          const power =
            (isMeteor ? (p.style.id === 'godspeed' || p.style.id === 'chronos' ? 1.46 : 1.35) : 1.0) *
            p.style.spikePower *
            styleMult;
          const dirX = isLeft ? 1 : -1;
          const raw = getPlayerRawInput(playerId);
          const mapped =
            playerId === 'p1' ? mapInputToWorld(raw.inX, raw.inY) : { wx: raw.inX, wz: raw.inY };
          const aimZ = THREE.MathUtils.clamp(mapped.wz, -1, 1);
          const curveMult = p.style.id === 'phantom' ? 6.4 : p.style.id === 'mirage' ? 5.2 : 3.8;
          const distToNet = Math.abs(eng.ballPos.x);
          const forwardSpeed = (11.6 + Math.min(2.6, distToNet * 0.25)) * power;
          const tNet = distToNet / Math.max(8, forwardSpeed);
          const maxSafeDropVy =
            (NET_HEIGHT + BALL_RADIUS * 0.55 - eng.ballPos.y + 0.5 * BALL_GRAVITY * tNet * tNet) /
            Math.max(0.08, tNet);
          const steepMult = p.style.id === 'gravity' ? 1.32 : 1.0;
          const spikeVy = THREE.MathUtils.clamp(
            Math.min(-2.4 * power * steepMult, maxSafeDropVy - (p.style.id === 'gravity' ? 0.12 : 0.35)),
            -7.6 * power,
            -2.0 * power
          );

          eng.ballVel.set(dirX * forwardSpeed, spikeVy, aimZ * curveMult - eng.ballPos.z * 0.16);
          eng.ballSpin = dirX * (p.style.id === 'phantom' ? 24 : 18);
          eng.isMeteor = isMeteor || p.style.id === 'godspeed' || p.style.id === 'chronos';

          // Physical spike follow-through recoil & torso twist
          p.actionPose = 'spike';
          p.actionPoseTimer = 0.3;
          p.vx -= dirX * (isMeteor ? 3.2 : 1.7);
          p.vy = Math.min(p.vy, 1.5);
          p.twistVel = dirX * (isMeteor ? 11.5 : 8.5);
          p.squashVel = -3.0;

          if (isLeft) {
            eng.spikesLanded += 1;
            const bonusFlow = p.style.id === 'spiker' ? 8 : p.style.id === 'godspeed' || p.style.id === 'chronos' ? 12 : 0;
            if (isMeteor) {
              eng.hitStopTimer = p.style.id === 'godspeed' || p.style.id === 'chronos' ? 0.08 : 0.06;
              eng.shakeTimer = p.style.id === 'godspeed' || p.style.id === 'chronos' ? 0.34 : 0.28;
              spawnBurst(eng.ballPos.x, eng.ballPos.y, eng.ballPos.z, p.style.trailHex, 24, true);
              showBanner(
                p.style.id === 'chronos'
                  ? 'VOID-METEOR SPIKE!'
                  : p.style.id === 'godspeed'
                  ? 'HYPER-METEOR SPIKE!'
                  : 'METEOR SPIKE!',
                p.style.accent
              );
              soundFX.meteorSpike();
            } else {
              eng.flow = Math.min(100, eng.flow + (24 + bonusFlow) * p.style.flowGain);
              const waveHit =
                p.style.id === 'timeskip' ||
                p.style.id === 'phantom' ||
                p.style.id === 'gravity' ||
                p.style.id === 'chronos';
              eng.shakeTimer = p.style.id === 'timeskip' || p.style.id === 'gravity' ? 0.18 : 0.12;
              spawnBurst(
                eng.ballPos.x,
                eng.ballPos.y,
                eng.ballPos.z,
                p.style.trailHex,
                p.style.id === 'timeskip' || p.style.id === 'godspeed' || p.style.id === 'chronos' ? 16 : 12,
                waveHit
              );
              if (p.style.id === 'timeskip') showBanner('DONNER-SPIKE!', p.style.accent);
              else if (p.style.id === 'phantom') showBanner('PHANTOM-KURVE!', p.style.accent);
              else if (p.style.id === 'gravity') showBanner('SCHWERKRAFT-SMASH!', p.style.accent);
              else if (p.style.id === 'chronos') showBanner('VOID-SINGULARITY!', p.style.accent);
              soundFX.spike();
            }
          } else {
            spawnBurst(eng.ballPos.x, eng.ballPos.y, eng.ballPos.z, 0xf87171, 12, false);
            soundFX.spike();
          }
        } else {
          // Ground BUMP: passes cleanly forward toward attack line
          const targetX = isLeft ? -2.2 : 2.2;
          const bumpMult = p.style.id === 'server' ? 1.18 : 1.0;
          const bumpVx = THREE.MathUtils.clamp(((targetX - eng.ballPos.x) / 1.45) * bumpMult, -5.8, 5.8);
          eng.ballVel.set(bumpVx, p.style.id === 'guardian' ? 9.4 : 8.9, -eng.ballPos.z * 0.35);
          eng.isMeteor = false;
          p.actionPose = 'bump';
          p.actionPoseTimer = 0.26;
          p.squashVel = 3.2;
          p.twistVel = (isLeft ? 1 : -1) * 3.5;
          if (isLeft && eng.meteorFlowTimer <= 0) {
            const bumpFlow = p.style.id === 'guardian' || p.style.id === 'server' ? 18 : 12;
            eng.flow = Math.min(100, eng.flow + bumpFlow * p.style.flowGain);
          }
          spawnBurst(eng.ballPos.x, eng.ballPos.y, eng.ballPos.z, p.style.trailHex, 6, false);
          soundFX.bump();
        }
      }
    };

    const activateMeteorFlow = () => {
      const eng = engineRef.current;
      if (!eng || eng.state !== 'PLAYING') return;
      if (eng.meteorFlowTimer > 0) return;
      if (eng.flow < 100) {
        soundFX.miss();
        showBanner('METEOR FLOW ERST BEI 100% BEREIT!', '#94A3B8');
        return;
      }
      const p1 = eng.players.find((pl) => pl.id === 'p1');
      const dur = p1 && (p1.style.id === 'hydra' || p1.style.id === 'chronos') ? 10.0 : 8.0;
      eng.meteorFlowDuration = dur;
      eng.meteorFlowTimer = dur;
      eng.hitStopTimer = 0.08;
      eng.shakeTimer = 0.34;
      if (p1) {
        p1.squashVel = -4.2;
        spawnBurst(p1.x, p1.y + 0.9, p1.z, 0xfacc15, 26, true);
      }
      soundFX.meteorSpike();
      showBanner(`METEOR FLOW AKTIVIERT! (${dur}s POWER)`, '#FACC15');
    };

    engineRef.current = {
      scene,
      renderer,
      players: [],
      ballPos: new THREE.Vector3(-5.65, 2.05, 1.0),
      ballVel: new THREE.Vector3(),
      ballMesh,
      ballShadow,
      ballRing,
      ballSpin: 0,
      isMeteor: false,
      lastTouchTeam: null,
      trailMeshes,
      trailPositions,
      sparks,
      shockwave,
      shockwaveLife: 0,
      netShake: 0,
      crowdCheerTimer: 0,
      state: 'TITLE_MENU',
      leftScore: 0,
      rightScore: 0,
      leftTouches: 0,
      rightTouches: 0,
      touchCooldown: 0,
      flow: 0,
      meteorFlowTimer: 0,
      meteorFlowDuration: 8.0,
      spikesLanded: 0,
      blocks: 0,
      dives: 0,
      serveTeam: 'left',
      waitingServe: true,
      serveTossed: false,
      serveTimer: 0.8,
      pointPauseTimer: 0,
      shakeTimer: 0,
      hitStopTimer: 0,
      spikeBufferTimer: 0,
      shadowTex,
      spawnBurst,
      applyArenaTheme,
      refreshScoreboard,
      rebuildMatch,
      triggerAction,
      activateMeteorFlow,
    };

    rebuildMatch('2v2', 'spiker');

    const clock = new THREE.Clock();
    let timerId = 0;
    let timerIsTimeout = false;
    let hudAcc = 0;
    let prevAirborne = false;
    let disposed = false;

    const resetServe = (eng: NonNullable<typeof engineRef.current>) => {
      eng.waitingServe = true;
      eng.serveTossed = false;
      eng.serveTimer = 0.85;
      eng.leftTouches = 0;
      eng.rightTouches = 0;
      eng.isMeteor = false;
      eng.lastTouchTeam = null;
      eng.ballVel.set(0, 0, 0);
      eng.players.forEach((p) => {
        p.vx = 0;
        p.vy = 0;
        p.vz = 0;
        p.prevVx = 0;
        p.prevVz = 0;
        p.prevY = 0;
        p.y = 0;
        p.diveTimer = 0;
        p.squash = 0;
        p.squashVel = 0;
        p.twistY = 0;
        p.twistVel = 0;
        p.bankX = 0;
        p.leanZ = 0;
        p.actionPose = 'none';
        p.actionPoseTimer = 0;
        p.bodyGroup.scale.set(1, 1, 1);
        p.bodyGroup.rotation.set(0, 0, 0);
        if (p.id === 'p1') {
          p.x = -6.2;
          p.z = 1.0;
        } else if (p.id === 'p1_ally') {
          p.x = -2.8;
          p.z = -1.8;
        } else if (p.id === 'ai_1' || p.id === 'p2_local') {
          p.x = 6.2;
          p.z = 1.0;
        } else if (p.id === 'ai_2') {
          p.x = 2.8;
          p.z = -1.8;
        }
      });
      const srv = eng.players.find((p) => p.team === eng.serveTeam);
      if (srv) {
        eng.ballPos.set(srv.x + (srv.team === 'left' ? 0.55 : -0.55), 2.05, srv.z);
      }
    };

    const updateAI = (p: PlayerEntity, eng: NonNullable<typeof engineRef.current>) => {
      const diffMult = difficultyRef.current === 'easy' ? 0.72 : difficultyRef.current === 'medium' ? 0.94 : 1.16;
      const isLeft = p.team === 'left';
      const ballOnSide = isLeft ? eng.ballPos.x < 0 : eng.ballPos.x >= 0;

      const mates = eng.players.filter((pl) => pl.team === p.team);
      const myDist = Math.hypot(eng.ballPos.x - p.x, eng.ballPos.z - p.z);
      const isCloser =
        mates.length === 1 ||
        myDist <= Math.min(...mates.map((m) => Math.hypot(eng.ballPos.x - m.x, eng.ballPos.z - m.z))) + 0.35;

      let tx = p.id === 'p1_ally' ? -3.0 : p.id === 'ai_2' ? 2.8 : 6.4;
      let tz = p.id === 'p1_ally' || p.id === 'ai_2' ? -1.8 : 1.0;

      if (ballOnSide && (isCloser || p.team === 'right')) {
        const timePred = Math.min(0.45, Math.max(0.05, eng.ballPos.y / 6.8));
        tx = eng.ballPos.x + eng.ballVel.x * timePred;
        tz = eng.ballPos.z + eng.ballVel.z * timePred;
        tx = isLeft
          ? Math.max(-COURT_HALF_X + 0.5, Math.min(-0.55, tx))
          : Math.max(0.55, Math.min(COURT_HALF_X - 0.5, tx));
        tz = Math.max(-COURT_HALF_Z + 0.4, Math.min(COURT_HALF_Z - 0.4, tz));

        const touches = isLeft ? eng.leftTouches : eng.rightTouches;
        const dist3D = Math.hypot(eng.ballPos.x - p.x, eng.ballPos.z - p.z);
        if (
          p.y <= 0.02 &&
          eng.ballPos.y > 2.2 &&
          dist3D < 1.35 &&
          (touches >= 1 || Math.abs(p.x) < 3.6) &&
          Math.random() < 0.14 * diffMult
        ) {
          p.vy = p.style.jumpVel;
          p.y = 0.04;
          p.squashVel = -3.8;
        }

        if (
          p.y > 0.45 &&
          dist3D < 1.45 &&
          Math.abs(eng.ballPos.y - (p.y + 1.45)) < 1.15 &&
          eng.touchCooldown <= 0
        ) {
          eng.touchCooldown = 0.18;
          p.swingTimer = 0.26;
          p.actionPose = 'spike';
          p.actionPoseTimer = 0.28;
          if (eng.lastTouchTeam !== p.team) {
            if (isLeft) {
              eng.leftTouches = 1;
              eng.rightTouches = 0;
            } else {
              eng.rightTouches = 1;
              eng.leftTouches = 0;
            }
          } else {
            if (isLeft) eng.leftTouches += 1;
            else eng.rightTouches += 1;
          }
          eng.lastTouchTeam = p.team;
          const dirX = isLeft ? 1 : -1;
          const distToNet = Math.abs(eng.ballPos.x);
          const aiSpeed = (8.8 + Math.random() * 2.0) * diffMult;
          const tNet = distToNet / Math.max(7, aiSpeed);
          const maxDrop =
            (NET_HEIGHT + BALL_RADIUS * 0.55 - eng.ballPos.y + 0.5 * BALL_GRAVITY * tNet * tNet) /
            Math.max(0.08, tNet);
          const aiVy = THREE.MathUtils.clamp(Math.min(-1.8 * diffMult, maxDrop - 0.3), -4.8 * diffMult, -1.5 * diffMult);
          eng.ballVel.set(dirX * aiSpeed, aiVy, (Math.random() - 0.5) * 3.0);
          eng.isMeteor = false;
          p.vx -= dirX * 1.4;
          p.twistVel = dirX * 7.5;
          spawnBurst(eng.ballPos.x, eng.ballPos.y, eng.ballPos.z, isLeft ? 0x38bdf8 : 0xf87171, 8, false);
          soundFX.spike();
        }
      }

      if (p.diveTimer <= 0) {
        const dx = tx - p.x;
        const dz = tz - p.z;
        const dist = Math.hypot(dx, dz);
        const aiGain = p.y > 0.05 ? 0.08 : 0.32;
        if (dist > 0.22) {
          const desiredVx = (dx / dist) * p.style.speed * 0.86 * diffMult;
          const desiredVz = (dz / dist) * p.style.speed * 0.86 * diffMult;
          p.vx += (desiredVx - p.vx) * aiGain;
          p.vz += (desiredVz - p.vz) * aiGain;
        } else {
          p.vx *= 1 - aiGain;
          p.vz *= 1 - aiGain;
        }
      }
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.033, clock.getDelta());
      const elapsed = clock.elapsedTime;
      const eng = engineRef.current;

      if (eng) {
        // Animate 3D Stadium Crowd (gentle idle wave, excited bounce on point!)
        if (eng.crowdCheerTimer > 0) eng.crowdCheerTimer = Math.max(0, eng.crowdCheerTimer - dt);
        const cheerAmp = eng.crowdCheerTimer > 0 ? 0.28 : 0.04;
        const cheerSpeed = eng.crowdCheerTimer > 0 ? 14.0 : 2.2;
        stadium.crowdBasePositions.forEach((cp, idx) => {
          _fanDummy.position.set(cp.x, cp.y + Math.abs(Math.sin(elapsed * cheerSpeed + cp.phase)) * cheerAmp, cp.z);
          _fanDummy.scale.set(1, 0.9 + ((idx * 17) % 24) * 0.01, 1);
          _fanDummy.updateMatrix();
          stadium.crowdMesh.setMatrixAt(idx, _fanDummy.matrix);
        });
        stadium.crowdMesh.instanceMatrix.needsUpdate = true;

        // Net ripple recovery
        if (eng.netShake > 0) {
          eng.netShake = Math.max(0, eng.netShake - dt * 3.5);
          netMesh.position.x = Math.sin(elapsed * 45) * eng.netShake * 0.14;
        } else {
          netMesh.position.x = 0;
        }

        // Update pooled 3D spark particles & shockwave ring
        for (const sp of eng.sparks) {
          if (sp.life > 0) {
            sp.life -= dt;
            if (sp.life <= 0) {
              sp.mesh.visible = false;
            } else {
              sp.vy -= 14 * dt;
              sp.mesh.position.x += sp.vx * dt;
              sp.mesh.position.y += sp.vy * dt;
              sp.mesh.position.z += sp.vz * dt;
              const ratio = sp.life / sp.maxLife;
              (sp.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
              sp.mesh.scale.setScalar(ratio);
            }
          }
        }
        if (eng.shockwaveLife > 0) {
          eng.shockwaveLife -= dt;
          if (eng.shockwaveLife <= 0) {
            eng.shockwave.visible = false;
          } else {
            const p = 1 - eng.shockwaveLife / 0.35;
            const sc = 0.6 + p * 3.2;
            eng.shockwave.scale.set(sc, sc, 1);
            (eng.shockwave.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
          }
        }

        if (eng.state === 'PLAYING') {
          if (eng.hitStopTimer > 0) {
            eng.hitStopTimer -= dt;
          } else {
            if (eng.shakeTimer > 0) eng.shakeTimer = Math.max(0, eng.shakeTimer - dt);
            if (eng.touchCooldown > 0) eng.touchCooldown = Math.max(0, eng.touchCooldown - dt);
            if (eng.meteorFlowTimer > 0) {
              eng.meteorFlowTimer = Math.max(0, eng.meteorFlowTimer - dt);
              eng.flow = Math.max(0, (eng.meteorFlowTimer / Math.max(0.1, eng.meteorFlowDuration)) * 100);
            }
            if (eng.spikeBufferTimer > 0) {
              eng.spikeBufferTimer = Math.max(0, eng.spikeBufferTimer - dt);
              const p1 = eng.players.find((pl) => pl.id === 'p1');
              if (p1 && p1.y > 0.12 && eng.touchCooldown <= 0) {
                const distP1 = Math.hypot(eng.ballPos.x - p1.x, eng.ballPos.y - (p1.y + 1.35), eng.ballPos.z - p1.z);
                if (distP1 < 2.65) {
                  eng.spikeBufferTimer = 0;
                  eng.triggerAction('spike', 'p1');
                }
              }
            }

            if (eng.pointPauseTimer > 0) {
              eng.pointPauseTimer -= dt;
              if (eng.pointPauseTimer <= 0) resetServe(eng);
            } else if (eng.waitingServe) {
              const srv = eng.players.find((p) => p.team === eng.serveTeam);
              if (srv) {
                eng.ballPos.set(
                  srv.x + (srv.team === 'left' ? 0.55 : -0.55),
                  2.05 + Math.sin(elapsed * 8) * 0.08,
                  srv.z
                );
                if (srv.role === 'ai') {
                  eng.serveTimer -= dt;
                  if (eng.serveTimer <= 0) {
                    eng.waitingServe = false;
                    eng.ballVel.set(srv.team === 'left' ? 6.2 : -6.2, 8.6, -srv.z * 0.32);
                    eng.lastTouchTeam = srv.team;
                    soundFX.bump();
                  }
                }
              }
            }

            // Players movement, momentum, collision physics & articulated 3D kinematics
            for (const p of eng.players) {
              if (p.diveTimer > 0) p.diveTimer -= dt;
              if (p.diveCooldown > 0) p.diveCooldown -= dt;
              if (p.swingTimer > 0) p.swingTimer -= dt;
              if (p.actionPoseTimer > 0) {
                p.actionPoseTimer -= dt;
                if (p.actionPoseTimer <= 0) p.actionPose = 'none';
              }

              p.prevVx = p.vx;
              p.prevVz = p.vz;
              p.prevY = p.y;

              if (p.role === 'human' && p.diveTimer <= 0) {
                const raw = getPlayerRawInput('p1');
                const mapped = mapInputToWorld(raw.inX, raw.inY);
                const mag = Math.hypot(mapped.wx, mapped.wz);
                const clamped = Math.min(1, mag);
                const flowSpeedBoost = eng.meteorFlowTimer > 0 ? 1.24 : 1.0;
                const tvx = mag > 0.01 ? (mapped.wx / mag) * clamped * p.style.speed * flowSpeedBoost : 0;
                const tvz = mag > 0.01 ? (mapped.wz / mag) * clamped * p.style.speed * flowSpeedBoost : 0;
                const hasInput = mag > 0.02;
                const resp = p.y <= 0.05 ? (hasInput ? 18 : 13) : hasInput ? 5.5 : 1.4;
                p.vx = THREE.MathUtils.damp(p.vx, tvx, resp, dt);
                p.vz = THREE.MathUtils.damp(p.vz, tvz, resp, dt);
                if (Math.abs(p.vx) > 0.2) p.facingX = p.vx > 0 ? 1 : -1;
                if (eng.meteorFlowTimer > 0 && Math.random() < 0.32) {
                  spawnBurst(
                    p.x + (Math.random() - 0.5) * 0.5,
                    p.y + 0.35 + Math.random() * 0.7,
                    p.z + (Math.random() - 0.5) * 0.5,
                    0xfacc15,
                    1,
                    false
                  );
                }
              } else if (p.role === 'human2' && p.diveTimer <= 0) {
                const mx = (keysRef.current['ArrowRight'] ? 1 : 0) - (keysRef.current['ArrowLeft'] ? 1 : 0);
                const mz = (keysRef.current['ArrowDown'] ? 1 : 0) - (keysRef.current['ArrowUp'] ? 1 : 0);
                const mag = Math.hypot(mx, mz) || 1;
                const hasInput = mx !== 0 || mz !== 0;
                const tvx = hasInput ? (mx / mag) * p.style.speed : 0;
                const tvz = hasInput ? (mz / mag) * p.style.speed : 0;
                const resp = p.y <= 0.05 ? (hasInput ? 18 : 13) : hasInput ? 5.5 : 1.4;
                p.vx = THREE.MathUtils.damp(p.vx, tvx, resp, dt);
                p.vz = THREE.MathUtils.damp(p.vz, tvz, resp, dt);
              } else if (p.role === 'ai') {
                updateAI(p, eng);
              } else if (p.diveTimer > 0) {
                // Belly-slide floor friction & dust sparks
                const slideDrag = p.y <= 0.08 ? 4.6 : 0.8;
                p.vx = THREE.MathUtils.damp(p.vx, 0, slideDrag, dt);
                p.vz = THREE.MathUtils.damp(p.vz, 0, slideDrag, dt);
                if (p.y <= 0.08 && Math.hypot(p.vx, p.vz) > 3.5 && Math.random() < 0.35) {
                  spawnBurst(p.x, 0.06, p.z, 0xe2e8f0, 2, false);
                }
              }

              p.x += p.vx * dt;
              p.z += p.vz * dt;
              p.vy -= GRAVITY * dt;
              p.y += p.vy * dt;
              if (p.y <= 0) {
                if (p.prevY > 0.14 && p.vy < -2.0) {
                  const impact = Math.abs(p.vy);
                  p.squashVel = Math.min(6.0, impact * 0.45);
                  spawnBurst(p.x, 0.08, p.z, 0xe2e8f0, 5, false);
                }
                p.y = 0;
                p.vy = 0;
              }
            }

            // Player-to-Player elastic collision physics
            for (let i = 0; i < eng.players.length; i++) {
              for (let j = i + 1; j < eng.players.length; j++) {
                const a = eng.players[i];
                const b = eng.players[j];
                if (Math.abs(a.y - b.y) > 1.55) continue;
                const dx = b.x - a.x;
                const dz = b.z - a.z;
                const d = Math.hypot(dx, dz);
                const minSep = 0.86;
                if (d > 0.001 && d < minSep) {
                  const nx = dx / d;
                  const nz = dz / d;
                  const overlap = (minSep - d) * 0.5;
                  a.x -= nx * overlap;
                  a.z -= nz * overlap;
                  b.x += nx * overlap;
                  b.z += nz * overlap;
                  const rvx = b.vx - a.vx;
                  const rvz = b.vz - a.vz;
                  const vn = rvx * nx + rvz * nz;
                  if (vn < 0) {
                    const jImp = -0.82 * vn;
                    a.vx -= nx * jImp;
                    a.vz -= nz * jImp;
                    b.vx += nx * jImp;
                    b.vz += nz * jImp;
                    a.squashVel += 1.2;
                    b.squashVel += 1.2;
                  }
                }
              }
            }

            for (const p of eng.players) {
              const minX = p.team === 'left' ? -COURT_HALF_X + 0.45 : 0.55;
              const maxX = p.team === 'left' ? -0.55 : COURT_HALF_X - 0.45;
              p.x = THREE.MathUtils.clamp(p.x, minX, maxX);
              p.z = THREE.MathUtils.clamp(p.z, -COURT_HALF_Z + 0.4, COURT_HALF_Z - 0.4);

              p.mesh.position.set(p.x, p.y, p.z);
              p.shadow.position.set(p.x, 0.018, p.z);
              const sScale = Math.max(0.45, 1 - p.y * 0.14);
              p.shadow.scale.set(sScale, sScale, 1);

              // Facing & sprint rotation (keep facing net when backpedaling in Third Person)
              const speed2D = Math.hypot(p.vx, p.vz);
              const baseYaw = p.team === 'left' ? 0 : Math.PI;
              const isBackpedaling =
                cameraPresetRef.current === 'behind' &&
                p.id === 'p1' &&
                p.vx < -0.5 &&
                Math.abs(p.vz) < Math.abs(p.vx) * 1.15;
              const targetYaw =
                speed2D > 0.8 && p.y <= 0.1 && !isBackpedaling
                  ? Math.atan2(-p.vz, p.vx)
                  : baseYaw;
              let diffYaw = targetYaw - p.mesh.rotation.y;
              while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
              while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
              p.mesh.rotation.y += diffYaw * Math.min(1, 12 * dt);

              // Spring-damper squash & stretch (volume-preserving)
              p.squashVel += (-190 * p.squash - 15 * p.squashVel) * dt;
              p.squash = THREE.MathUtils.clamp(p.squash + p.squashVel * dt, -0.22, 0.34);
              p.bodyGroup.scale.set(1 + p.squash * 0.42, 1 - p.squash, 1 + p.squash * 0.42);

              // Spring-damper torso twist follow-through
              p.twistVel += (-140 * p.twistY - 12 * p.twistVel) * dt;
              p.twistY = THREE.MathUtils.clamp(p.twistY + p.twistVel * dt, -0.95, 0.95);
              p.bodyGroup.rotation.y = p.twistY;

              // Dynamic acceleration lean & lateral turn banking
              const safeDt = Math.max(0.008, dt);
              const ax = (p.vx - p.prevVx) / safeDt;
              const az = (p.vz - p.prevVz) / safeDt;
              const sinY = Math.sin(p.mesh.rotation.y);
              const cosY = Math.cos(p.mesh.rotation.y);
              const localSideAcc = ax * sinY + az * cosY;

              let targetLean = speed2D > 0.6 && p.y <= 0.05 ? -THREE.MathUtils.clamp(speed2D * 0.032, 0.06, 0.24) : 0;
              if (p.diveTimer > 0) targetLean = -1.24;
              else if (p.actionPose === 'spike') targetLean = -0.46;
              else if (p.actionPose === 'bump') targetLean = -0.32;
              else if (p.actionPose === 'set') targetLean = 0.14;
              else if (p.y > 0.2 && p.vy > 1.2) targetLean = 0.2;

              p.leanZ = THREE.MathUtils.damp(p.leanZ, targetLean, 16, dt);
              p.bodyGroup.rotation.z = p.leanZ;

              const targetBank = p.diveTimer > 0 ? 0 : THREE.MathUtils.clamp(localSideAcc * 0.012, -0.26, 0.26);
              p.bankX = THREE.MathUtils.damp(p.bankX, targetBank, 12, dt);
              p.bodyGroup.rotation.x = p.bankX;

              // Secondary head stabilization & bob
              p.head.rotation.z = THREE.MathUtils.damp(
                p.head.rotation.z,
                -p.leanZ * 0.42 + (p.vy > 1.5 ? 0.12 : 0),
                14,
                dt
              );
              p.head.position.y = 1.69 - p.squash * 0.12;

              // Articulated Stride Legs & Action-Specific Arm Kinematics
              if (p.diveTimer > 0) {
                p.leftLeg.rotation.z = THREE.MathUtils.damp(p.leftLeg.rotation.z, -0.48, 16, dt);
                p.rightLeg.rotation.z = THREE.MathUtils.damp(p.rightLeg.rotation.z, -0.36, 16, dt);
              } else if (p.actionPose === 'spike') {
                p.leftLeg.rotation.z = THREE.MathUtils.damp(p.leftLeg.rotation.z, 0.45, 18, dt);
                p.rightLeg.rotation.z = THREE.MathUtils.damp(p.rightLeg.rotation.z, -0.38, 18, dt);
              } else if (p.y > 0.15) {
                const tuck = THREE.MathUtils.clamp(p.vy * 0.06, -0.35, 0.48);
                p.leftLeg.rotation.z = THREE.MathUtils.damp(p.leftLeg.rotation.z, -0.32 - tuck * 0.5, 14, dt);
                p.rightLeg.rotation.z = THREE.MathUtils.damp(p.rightLeg.rotation.z, 0.28 + tuck * 0.4, 14, dt);
              } else if (speed2D > 0.5) {
                p.stridePhase += speed2D * dt * 2.4;
                const strideAmp = THREE.MathUtils.clamp(speed2D * 0.09, 0.2, 0.68);
                p.leftLeg.rotation.z = Math.sin(p.stridePhase) * strideAmp;
                p.rightLeg.rotation.z = -Math.sin(p.stridePhase) * strideAmp;
              } else {
                p.leftLeg.rotation.z = THREE.MathUtils.damp(p.leftLeg.rotation.z, 0, 14, dt);
                p.rightLeg.rotation.z = THREE.MathUtils.damp(p.rightLeg.rotation.z, 0, 14, dt);
              }

              let targetLArmZ = 0.15;
              let targetRArmZ = 0.15;
              let targetLArmX = 0;
              let targetRArmX = 0;

              if (p.actionPose === 'spike') {
                const whip = 1 - Math.max(0, p.actionPoseTimer) / 0.3;
                targetRArmZ = THREE.MathUtils.lerp(2.85, 0.45, whip);
                targetLArmZ = 0.35;
              } else if (p.actionPose === 'bump') {
                targetLArmZ = 1.15;
                targetRArmZ = 1.15;
                targetLArmX = -0.26;
                targetRArmX = 0.26;
              } else if (p.actionPose === 'set') {
                targetLArmZ = 2.65;
                targetRArmZ = 2.65;
                targetLArmX = -0.14;
                targetRArmX = 0.14;
              } else if (p.diveTimer > 0) {
                targetLArmZ = 2.1;
                targetRArmZ = 2.1;
                targetLArmX = -0.15;
                targetRArmX = 0.15;
              } else if (p.y > 0.2) {
                targetLArmZ = 2.1;
                targetRArmZ = 2.35;
              } else if (speed2D > 0.5) {
                const swing = Math.sin(p.stridePhase) * THREE.MathUtils.clamp(speed2D * 0.07, 0.15, 0.55);
                targetLArmZ = swing;
                targetRArmZ = -swing;
              }

              p.leftArm.rotation.z = THREE.MathUtils.damp(p.leftArm.rotation.z, targetLArmZ, 20, dt);
              p.rightArm.rotation.z = THREE.MathUtils.damp(p.rightArm.rotation.z, targetRArmZ, 20, dt);
              p.leftArm.rotation.x = THREE.MathUtils.damp(p.leftArm.rotation.x, targetLArmX, 18, dt);
              p.rightArm.rotation.x = THREE.MathUtils.damp(p.rightArm.rotation.x, targetRArmX, 18, dt);

              // 3D Flow Aura Ring under Player 1 (tinted by Equipped Style & Meteor Flow!)
              if (p.id === 'p1') {
                const auraMat = p.auraRing.material as THREE.MeshBasicMaterial;
                if (eng.meteorFlowTimer > 0) {
                  auraMat.color.setHex(0xfacc15);
                  auraMat.opacity = 0.85 + Math.sin(elapsed * 14) * 0.15;
                  const pulseSc = 1.42 + Math.sin(elapsed * 12) * 0.2;
                  p.auraRing.scale.set(pulseSc, pulseSc, 1);
                } else if (eng.flow >= 100) {
                  auraMat.color.setHex(p.style.id === 'godspeed' || p.style.id === 'chronos' ? 0xec4899 : 0xf59e0b);
                  auraMat.opacity = 0.7 + Math.sin(elapsed * 10) * 0.25;
                  const pulseSc = 1.18 + Math.sin(elapsed * 8) * 0.14;
                  p.auraRing.scale.set(pulseSc, pulseSc, 1);
                } else {
                  auraMat.color.setHex(p.style.trailHex);
                  auraMat.opacity = 0.2 + (eng.flow / 100) * 0.4;
                  p.auraRing.scale.set(1, 1, 1);
                }
              }
            }

            if (!eng.waitingServe && eng.pointPauseTimer <= 0) {
              eng.ballVel.y -= BALL_GRAVITY * dt;
              eng.ballPos.addScaledVector(eng.ballVel, dt);
              eng.ballMesh.rotation.z -= (eng.ballVel.x * 0.35 + eng.ballSpin) * dt;
              eng.ballMesh.rotation.x += eng.ballVel.z * 0.35 * dt;

              // Side / Back arena boundary bounce
              if (eng.ballPos.x < -COURT_HALF_X - 0.9) {
                eng.ballPos.x = -COURT_HALF_X - 0.9;
                eng.ballVel.x = Math.abs(eng.ballVel.x) * 0.78;
                soundFX.bounce();
              } else if (eng.ballPos.x > COURT_HALF_X + 0.9) {
                eng.ballPos.x = COURT_HALF_X + 0.9;
                eng.ballVel.x = -Math.abs(eng.ballVel.x) * 0.78;
                soundFX.bounce();
              }
              if (eng.ballPos.z < -COURT_HALF_Z - 0.8) {
                eng.ballPos.z = -COURT_HALF_Z - 0.8;
                eng.ballVel.z = Math.abs(eng.ballVel.z) * 0.78;
                soundFX.bounce();
              } else if (eng.ballPos.z > COURT_HALF_Z + 0.8) {
                eng.ballPos.z = COURT_HALF_Z + 0.8;
                eng.ballVel.z = -Math.abs(eng.ballVel.z) * 0.78;
                soundFX.bounce();
              }

              // Net collision + ripple
              if (
                eng.ballPos.y - BALL_RADIUS < NET_HEIGHT &&
                Math.abs(eng.ballPos.x) < BALL_RADIUS + 0.08 &&
                Math.abs(eng.ballPos.z) < COURT_HALF_Z + 0.6
              ) {
                if (eng.ballPos.y > NET_HEIGHT - 0.18 && eng.ballVel.y < 0) {
                  eng.ballPos.y = NET_HEIGHT + BALL_RADIUS;
                  eng.ballVel.y = Math.abs(eng.ballVel.y) * 0.6 + 2.2;
                  eng.ballVel.x *= 0.82;
                } else {
                  eng.ballVel.x = -Math.sign(eng.ballVel.x || 1) * Math.max(2.5, Math.abs(eng.ballVel.x) * 0.62);
                  eng.ballPos.x = Math.sign(eng.ballVel.x) * (BALL_RADIUS + 0.1);
                }
                eng.netShake = 1.0;
                eng.isMeteor = false;
                soundFX.bounce();
              }

              // Player auto-bump / block
              for (const p of eng.players) {
                const hitY = p.y + (p.diveTimer > 0 ? 0.55 : 1.25);
                const dx = eng.ballPos.x - p.x;
                const dy = eng.ballPos.y - hitY;
                const dz = eng.ballPos.z - p.z;
                const dist = Math.hypot(dx, dy, dz);
                const hitR =
                  (p.y > 0.35 ? 0.92 + p.style.reachBonus : 0.88 + p.style.reachBonus * 0.5) +
                  BALL_RADIUS;

                if (dist < hitR && eng.touchCooldown <= 0) {
                  eng.touchCooldown = 0.16;
                  const isLeft = p.team === 'left';
                  const prevTeam = eng.lastTouchTeam;
                  if (prevTeam !== p.team) {
                    if (isLeft) {
                      eng.leftTouches = 1;
                      eng.rightTouches = 0;
                    } else {
                      eng.rightTouches = 1;
                      eng.leftTouches = 0;
                    }
                  } else {
                    if (isLeft) eng.leftTouches += 1;
                    else eng.rightTouches += 1;
                  }
                  eng.lastTouchTeam = p.team;

                  const touches = isLeft ? eng.leftTouches : eng.rightTouches;
                  if (touches > 3) {
                    awardPoint(isLeft ? 'right' : 'left', '4 Kontakte (Regelfehler)');
                    break;
                  }

                  const isBlock = p.y > 0.65 && Math.abs(p.x) < 1.65 && prevTeam !== p.team;
                  if (isBlock) {
                    const dir = isLeft ? 1 : -1;
                    const titanBlock =
                      p.style.id === 'blocker' ||
                      p.style.id === 'hydra' ||
                      p.style.id === 'godspeed' ||
                      p.style.id === 'chronos';
                    eng.ballVel.set(dir * (titanBlock ? 7.6 : 5.2), titanBlock ? 2.4 : 4.6, (Math.random() - 0.5) * 2.2);
                    eng.isMeteor = false;
                    p.actionPose = 'set';
                    p.actionPoseTimer = 0.24;
                    p.vx -= dir * 2.4;
                    p.squashVel = 3.8;
                    if (isLeft) {
                      eng.blocks += 1;
                      if (eng.meteorFlowTimer <= 0) {
                        eng.flow = Math.min(100, eng.flow + (titanBlock ? 34 : 25));
                      }
                    }
                    spawnBurst(eng.ballPos.x, eng.ballPos.y, eng.ballPos.z, p.style.trailHex, 16, true);
                    showBanner(titanBlock ? 'TITAN-BLOCK!' : 'MONSTER BLOCK!', p.style.accent);
                    soundFX.spike();
                  } else {
                    const ally = eng.players.find((o) => o.team === p.team && o.id !== p.id);
                    if (ally && touches === 1 && p.role === 'ai') {
                      const human = eng.players.find((h) => h.id === 'p1');
                      const tx = human ? Math.min(-2.0, human.x + 1.2) : -2.6;
                      const tz = human ? human.z : 0;
                      eng.ballVel.set(
                        THREE.MathUtils.clamp((tx - eng.ballPos.x) / 1.45, -4.8, 4.8),
                        8.9,
                        THREE.MathUtils.clamp((tz - eng.ballPos.z) / 1.45, -3.5, 3.5)
                      );
                      p.actionPose = 'set';
                      p.actionPoseTimer = 0.22;
                      soundFX.set();
                    } else {
                      const towardNet = isLeft ? 1 : -1;
                      eng.ballVel.set(
                        towardNet * 3.1 + p.vx * 0.3,
                        p.diveTimer > 0 ? 9.4 : 8.6,
                        -eng.ballPos.z * 0.32 + p.vz * 0.3
                      );
                      p.actionPose = 'bump';
                      p.actionPoseTimer = 0.22;
                      soundFX.bump();
                    }
                    p.squashVel = 2.6;
                    eng.isMeteor = false;
                    if (isLeft && eng.meteorFlowTimer <= 0) {
                      eng.flow = Math.min(100, eng.flow + 12 * p.style.flowGain);
                    }
                  }

                  const push = hitR - dist + 0.08;
                  if (dist > 0.001) {
                    eng.ballPos.x += (dx / dist) * push;
                    eng.ballPos.y += (dy / dist) * push;
                    eng.ballPos.z += (dz / dist) * push;
                  }
                  break;
                }
              }

              // Floor hit
              if (eng.ballPos.y <= BALL_RADIUS) {
                eng.ballPos.y = BALL_RADIUS;
                const landedLeft = eng.ballPos.x < 0;
                awardPoint(landedLeft ? 'right' : 'left', eng.isMeteor ? 'Meteor-Treffer!' : 'Bodenkontakt');
              }
            }
          }
        }

        // Sync Ball Mesh, Ballistic Landing Prediction Ring, Shadow & Meteor Trail
        eng.ballMesh.position.copy(eng.ballPos);
        (eng.ballMesh.material as THREE.MeshStandardMaterial).emissive.setHex(
          eng.isMeteor ? 0xf97316 : 0x000000
        );
        eng.ballShadow.position.set(eng.ballPos.x, 0.02, eng.ballPos.z);
        const bScale = Math.max(0.35, 1.1 - eng.ballPos.y * 0.11);
        eng.ballShadow.scale.set(bScale, bScale, 1);

        // Predictive landing position (x, z)
        const hAbove = Math.max(0, eng.ballPos.y - BALL_RADIUS);
        const disc = eng.ballVel.y * eng.ballVel.y + 2 * BALL_GRAVITY * hAbove;
        const tLand = eng.waitingServe ? 0 : Math.min(2.2, (eng.ballVel.y + Math.sqrt(disc)) / BALL_GRAVITY);
        const landX = THREE.MathUtils.clamp(eng.ballPos.x + eng.ballVel.x * tLand, -COURT_HALF_X - 0.5, COURT_HALF_X + 0.5);
        const landZ = THREE.MathUtils.clamp(eng.ballPos.z + eng.ballVel.z * tLand, -COURT_HALF_Z - 0.4, COURT_HALF_Z + 0.4);
        eng.ballRing.position.set(landX, 0.025, landZ);
        const ringScale = eng.waitingServe ? 0.8 : Math.max(0.55, 1.45 - tLand * 0.45);
        eng.ballRing.scale.set(ringScale, ringScale, 1);
        (eng.ballRing.material as THREE.MeshBasicMaterial).color.setHex(landX < 0 ? 0x38bdf8 : 0xf97316);

        for (let i = eng.trailPositions.length - 1; i > 0; i--) {
          eng.trailPositions[i].copy(eng.trailPositions[i - 1]);
        }
        eng.trailPositions[0].copy(eng.ballPos);
        const p1Style = eng.players.find((pl) => pl.id === 'p1')?.style;
        eng.trailMeshes.forEach((tm, idx) => {
          if (eng.isMeteor && idx > 0) {
            tm.visible = true;
            tm.position.copy(eng.trailPositions[idx]);
            const tmMat = tm.material as THREE.MeshBasicMaterial;
            tmMat.color.setHex(p1Style ? p1Style.trailHex : 0xf97316);
            tmMat.opacity = (1 - idx / eng.trailMeshes.length) * 0.55;
          } else {
            tm.visible = false;
          }
        });

        // Desktop Arrow-Key 360° Free-Look when not in Local 2P
        if (modeRef.current !== 'local2p') {
          const lookYawDelta =
            (keysRef.current['ArrowRight'] ? 1 : 0) - (keysRef.current['ArrowLeft'] ? 1 : 0);
          const lookPitchDelta =
            (keysRef.current['ArrowUp'] ? 1 : 0) - (keysRef.current['ArrowDown'] ? 1 : 0);
          if (lookYawDelta !== 0) camOrbitRef.current.yaw += lookYawDelta * 2.2 * dt;
          if (lookPitchDelta !== 0) {
            camOrbitRef.current.pitch = THREE.MathUtils.clamp(
              camOrbitRef.current.pitch + lookPitchDelta * 1.5 * dt,
              -0.82,
              0.72
            );
          }
        }

        // Smooth 3D Camera Preset + True 360° Spherical Third-Person Orbit Camera
        const yawOff = camOrbitRef.current.yaw;
        const pitchOff = camOrbitRef.current.pitch;
        const p1 = eng.players.find((pl) => pl.id === 'p1');
        const p1Air = Boolean(p1 && (p1.y > 0.12 || p1.vy > 1.0));
        if (p1Air !== prevAirborne) {
          prevAirborne = p1Air;
          setIsAirborne(p1Air);
        }
        let targetFov = 58;

        if (cameraPresetRef.current === 'behind' && p1) {
          const followDist = 4.9;
          const anchorX = p1.x;
          const anchorY = p1.y + 1.7;
          const anchorZ = p1.z;
          const cosP = Math.cos(pitchOff);
          const sinP = Math.sin(pitchOff);
          const cosY = Math.cos(yawOff);
          const sinY = Math.sin(yawOff);

          _camTargetPos.set(
            anchorX - followDist * cosP * cosY,
            Math.max(0.45, anchorY - followDist * sinP),
            anchorZ - followDist * cosP * sinY
          );
          _camLookTarget.set(
            anchorX + 6.5 * cosP * cosY,
            anchorY + 6.5 * sinP,
            anchorZ + 6.5 * cosP * sinY
          );
          targetFov = 60;
        } else if (cameraPresetRef.current === 'broadcast') {
          const arenaDist = 19.8;
          const arenaYaw = yawOff;
          _camTargetPos.set(
            eng.ballPos.x * 0.16 + Math.sin(arenaYaw) * arenaDist,
            THREE.MathUtils.clamp(9.2 - pitchOff * 5.0, 2.5, 16.0),
            Math.cos(arenaYaw) * arenaDist
          );
          _camLookTarget.set(eng.ballPos.x * 0.22, 1.5, eng.ballPos.z * 0.2);
          targetFov = 48;
        } else {
          const netDist = 14.4;
          _camTargetPos.set(
            eng.ballPos.x * 0.12 + Math.sin(yawOff) * netDist,
            THREE.MathUtils.clamp(5.2 - pitchOff * 3.5, 1.6, 11.0),
            Math.cos(yawOff) * netDist
          );
          _camLookTarget.set(0, 2.2, 0);
          targetFov = 50;
        }

        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 7, dt);
          camera.updateProjectionMatrix();
        }

        const camDamp = cameraPresetRef.current === 'behind' ? 12.0 : 6.0;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, camDamp, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, camDamp, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, camDamp, dt);
        if (eng.shakeTimer > 0) {
          camera.position.x += (Math.random() - 0.5) * 0.25;
          camera.position.y += (Math.random() - 0.5) * 0.25;
        }
        _currentLook.x = THREE.MathUtils.damp(_currentLook.x, _camLookTarget.x, camDamp + 1, dt);
        _currentLook.y = THREE.MathUtils.damp(_currentLook.y, _camLookTarget.y, camDamp + 1, dt);
        _currentLook.z = THREE.MathUtils.damp(_currentLook.z, _camLookTarget.z, camDamp + 1, dt);
        camera.lookAt(_currentLook);

        hudAcc += dt;
        if (hudAcc >= 0.08 && eng.state === 'PLAYING') {
          hudAcc = 0;
          setHud((prev) => ({
            ...prev,
            leftScore: eng.leftScore,
            rightScore: eng.rightScore,
            leftTouches: eng.leftTouches,
            rightTouches: eng.rightTouches,
            flow: Math.round(eng.flow),
            meteorFlowActive: eng.meteorFlowTimer > 0,
            meteorFlowSeconds: Number(eng.meteorFlowTimer.toFixed(1)),
            spikesLanded: eng.spikesLanded,
            blocks: eng.blocks,
            dives: eng.dives,
          }));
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
    const resizeObs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    resizeObs?.observe(container);

    return () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      resizeObs?.disconnect();
      canvasEl.removeEventListener('webglcontextlost', onContextLost);
      canvasEl.removeEventListener('webglcontextrestored', onContextRestored);
      if (timerIsTimeout) clearTimeout(timerId);
      else cancelAnimationFrame(timerId);
      shadowTex.dispose();
      scoreboardTex.dispose();
      disposeSceneResources(scene, bundle);
    };
  }, [awardPoint, showBanner]);

  useEffect(() => {
    const onFsChange = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleNativeFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const handleSelectSlot = useCallback((slotIndex: 0 | 1) => {
    const next = selectActiveSlot(gachaProfileRef.current, slotIndex);
    if (next === gachaProfileRef.current && gachaProfileRef.current.activeSlot !== slotIndex) return;
    soundFX.click();
    setGachaProfile(next);
    setPlayerStyle(getEquippedStyleFromProfile(next));
  }, []);

  const handleAssignToSlot = useCallback((styleId: PlayerStyle, slotIndex: 0 | 1) => {
    soundFX.score();
    const next = assignStyleToSlot(gachaProfileRef.current, styleId, slotIndex);
    setGachaProfile(next);
    setPlayerStyle(getEquippedStyleFromProfile(next));
    setTargetSlot(slotIndex);
  }, []);

  const handleCopyCode = useCallback((code: string) => {
    soundFX.click();
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    window.setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev));
    }, 1800);
  }, []);

  const handleRedeemCode = useCallback(
    (rawCode?: string) => {
      const code = (rawCode ?? giftCodeInput).trim();
      const { nextProfile, message, error } = redeemGiftCode(gachaProfileRef.current, code);
      if (error) {
        soundFX.miss();
        setGiftRedeemFeedback({ ok: false, msg: error });
        return;
      }
      soundFX.score();
      setGachaProfile(nextProfile);
      setGiftCodeInput('');
      setGiftRedeemFeedback({ ok: true, msg: message ?? 'Geschenk-Code eingelöst!' });
    },
    [giftCodeInput]
  );

  const handleGachaPull = useCallback(
    (count: number, luckyMode = false) => {
      if (gachaSpinning) return;
      const { nextProfile, results, error } = performGachaRoll(
        gachaProfileRef.current,
        count,
        luckyMode,
        targetSlot,
        gachaBanner
      );
      if (error || results.length === 0) {
        soundFX.miss();
        return;
      }

      setGachaSpinning(true);
      setGachaResults([]);
      const allStyles = Object.values(STYLES);
      const totalSteps = 12;
      let step = 0;

      const advanceRoulette = () => {
        step += 1;
        setGachaRollingStyle(allStyles[(step * 3 + Math.floor(Math.random() * allStyles.length)) % allStyles.length]);
        soundFX.gachaTick(step);

        if (step < totalSteps) {
          const delay = 55 + step * 12;
          gachaTimerRef.current = window.setTimeout(advanceRoulette, delay);
        } else {
          const best = results.reduce((acc, cur) =>
            cur.style.dropChancePct < acc.style.dropChancePct ? cur : acc
          );
          setGachaRollingStyle(null);
          setGachaSpinning(false);
          setGachaResults(results);
          setGachaProfile(nextProfile);
          setPlayerStyle(getEquippedStyleFromProfile(nextProfile));
          soundFX.gachaReveal(
            best.style.rarity === 'epic' || best.style.rarity === 'mythic' || best.style.rarity === 'secret'
          );
        }
      };

      advanceRoulette();
    },
    [gachaBanner, gachaSpinning, targetSlot]
  );

  const startMatch = useCallback(() => {
    soundFX.whistle();
    const eng = engineRef.current;
    if (eng) {
      eng.rebuildMatch(mode, playerStyle);
      eng.state = 'PLAYING';
    }
    setHud({
      leftScore: 0,
      rightScore: 0,
      leftTouches: 0,
      rightTouches: 0,
      flow: 0,
      meteorFlowActive: false,
      meteorFlowSeconds: 0,
      spikesLanded: 0,
      blocks: 0,
      dives: 0,
      coinsEarned: 0,
      winner: '',
      endReason: '',
    });
    setIsAirborne(false);
    setGameState('PLAYING');
    showBanner(`${STYLES[playerStyle].name.toUpperCase()} · POWER: ${STYLES[playerStyle].powerName.toUpperCase()}`, STYLES[playerStyle].accent);
  }, [mode, playerStyle, showBanner]);

  const togglePause = useCallback(() => {
    setGameState((prev) => {
      const eng = engineRef.current;
      if (prev === 'PLAYING') {
        if (eng) eng.state = 'PAUSED';
        return 'PAUSED';
      }
      if (prev === 'PAUSED') {
        if (eng) eng.state = 'PLAYING';
        return 'PLAYING';
      }
      return prev;
    });
  }, []);

  // Keyboard input bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        if (gameState === 'PLAYING') e.preventDefault();
      }
      if (keysRef.current[e.code]) return;
      keysRef.current[e.code] = true;

      if (e.code === 'Escape' && (gameState === 'PLAYING' || gameState === 'PAUSED')) {
        togglePause();
        return;
      }
      if (gameState !== 'PLAYING' || !engineRef.current) return;

      const eng = engineRef.current;
      const p1 = eng.players.find((pl) => pl.id === 'p1');

      if (e.code === 'Space') {
        if (eng.waitingServe && eng.serveTeam === 'left') {
          eng.triggerAction('jump', 'p1');
        } else if (p1 && p1.y > 0.2) {
          eng.triggerAction('spike', 'p1');
        } else {
          eng.triggerAction('jump', 'p1');
        }
      }
      if (e.code === 'KeyF' || e.code === 'KeyJ') {
        eng.triggerAction('spike', 'p1');
      }
      if (e.code === 'KeyQ' || e.code === 'KeyE' || e.code === 'KeyK') {
        eng.triggerAction('set', 'p1');
      }
      if (e.code === 'ShiftLeft') {
        eng.triggerAction('dive', 'p1');
      }
      if (e.code === 'KeyR' || e.code === 'KeyC') {
        eng.activateMeteorFlow();
      }

      if (mode === 'local2p') {
        const p2 = eng.players.find((pl) => pl.id === 'p2_local');
        if (e.code === 'Enter') {
          if (eng.waitingServe && eng.serveTeam === 'right') {
            eng.triggerAction('jump', 'p2_local');
          } else if (p2 && p2.y > 0.2) {
            eng.triggerAction('spike', 'p2_local');
          } else {
            eng.triggerAction('jump', 'p2_local');
          }
        }
        if (e.code === 'KeyM') eng.triggerAction('spike', 'p2_local');
        if (e.code === 'KeyN' || e.code === 'Slash') eng.triggerAction('set', 'p2_local');
        if (e.code === 'ShiftRight') eng.triggerAction('dive', 'p2_local');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [gameState, mode, togglePause]);

  const handleJumpOrServe = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const p1 = eng.players.find((pl) => pl.id === 'p1');
    if (eng.waitingServe && eng.serveTeam === 'left') {
      eng.triggerAction('jump', 'p1');
    } else if (p1 && p1.y > 0.2) {
      eng.triggerAction('spike', 'p1');
    } else {
      eng.triggerAction('jump', 'p1');
    }
  };

  return (
    <div className="fixed inset-0 z-50 w-screen h-screen bg-[#0B111C] overflow-hidden select-none">
      {/* Fullscreen 3D WebGL Canvas with pointerId-isolated 360° Free-Look */}
      <div
        ref={mountRef}
        className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => {
          if (camOrbitRef.current.pointerId !== null) return;
          camOrbitRef.current.pointerId = e.pointerId;
          camOrbitRef.current.lastX = e.clientX;
          camOrbitRef.current.lastY = e.clientY;
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (camOrbitRef.current.pointerId !== e.pointerId) return;
          const dx = e.clientX - camOrbitRef.current.lastX;
          const dy = e.clientY - camOrbitRef.current.lastY;
          camOrbitRef.current.lastX = e.clientX;
          camOrbitRef.current.lastY = e.clientY;
          camOrbitRef.current.yaw += dx * 0.0085;
          camOrbitRef.current.pitch = THREE.MathUtils.clamp(
            camOrbitRef.current.pitch - dy * 0.007,
            -0.82,
            0.72
          );
        }}
        onPointerUp={(e) => {
          if (camOrbitRef.current.pointerId !== e.pointerId) return;
          if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          camOrbitRef.current.pointerId = null;
        }}
        onPointerCancel={(e) => {
          if (camOrbitRef.current.pointerId !== e.pointerId) return;
          camOrbitRef.current.pointerId = null;
        }}
      />

      {/* TOP SCOREBOARD & UTILITY HUD OVERLAY (solid rgba, zero backdrop-blur) */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-20 flex items-start justify-between px-2.5 sm:px-5 gap-2">
        {/* Top-Left Exit & Native Fullscreen */}
        <div className="pointer-events-auto flex items-center gap-1.5 pt-2.5">
          <button
            onClick={() => {
              if (document.fullscreenElement) {
                document.exitFullscreen?.().catch(() => {});
              }
              if (onExit) onExit();
              else window.location.hash = '#/';
            }}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold bg-[#0E1218]/90 hover:bg-[#1E293B] text-white border border-white/15 rounded-lg transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Spiele</span>
          </button>
          <button
            onClick={toggleNativeFullscreen}
            aria-label="Vollbild umschalten"
            className="p-1.5 bg-[#0E1218]/90 hover:bg-[#1E293B] text-slate-200 border border-white/15 rounded-lg transition-colors cursor-pointer"
          >
            {isNativeFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Center Top Scoreboard Banner (Screenshot Inspired: Team Blau | Score | Team Rot) */}
        <div className="pointer-events-auto flex flex-col items-center">
          <div className="flex items-stretch bg-[#0B111C]/95 border-x border-b border-white/15 rounded-b-xl overflow-hidden shadow-lg">
            <div className="px-2.5 sm:px-4 py-1.5 bg-gradient-to-r from-[#1D4ED8]/85 to-[#0EA5E9]/70 flex items-center">
              <span className="font-display font-black italic tracking-wide text-[11px] sm:text-sm text-white">
                BLAU
              </span>
            </div>
            <div className="px-3 sm:px-5 py-1.5 bg-[#090D16] flex items-center gap-2 sm:gap-3">
              <span className="font-mono text-lg sm:text-2xl font-black tabular-nums text-white leading-none">
                {hud.leftScore}
              </span>
              <span className="font-mono text-sm sm:text-base font-bold text-[#F97316] leading-none">-</span>
              <span className="font-mono text-lg sm:text-2xl font-black tabular-nums text-white leading-none">
                {hud.rightScore}
              </span>
            </div>
            <div className="px-2.5 sm:px-4 py-1.5 bg-gradient-to-l from-[#DC2626]/85 to-[#F97316]/70 flex items-center">
              <span className="font-display font-black italic tracking-wide text-[11px] sm:text-sm text-white">
                ROT
              </span>
            </div>
          </div>
          {gameState === 'PLAYING' && (
            <div className="mt-1 px-2.5 py-0.5 rounded bg-[#0E1218]/85 border border-white/10 font-mono text-[10px] sm:text-xs font-bold tabular-nums text-slate-300">
              Ballkontakte {hud.leftTouches}/3 : {hud.rightTouches}/3
            </div>
          )}
        </div>

        {/* Top-Right Compact Controls & Camera Switcher */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5 pt-2.5">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setShowTouchControls((v) => !v)}
              aria-label="Touch-Steuerung umschalten"
              className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold border rounded-lg transition-colors cursor-pointer ${
                showTouchControls
                  ? 'bg-[#F97316]/25 border-[#F97316] text-white'
                  : 'bg-[#0E1218]/90 border-white/15 text-slate-300 hover:text-white'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Touch</span>
            </button>

            {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
              <>
                <button
                  onClick={togglePause}
                  aria-label="Pause"
                  className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold bg-[#0E1218]/90 hover:bg-slate-800 text-slate-200 border border-white/15 rounded-lg transition-colors cursor-pointer"
                >
                  {gameState === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  <span className="hidden md:inline">{gameState === 'PAUSED' ? 'Weiter' : 'Pause'}</span>
                </button>
                <button
                  onClick={() => {
                    if (engineRef.current) engineRef.current.state = 'TITLE_MENU';
                    setGameState('TITLE_MENU');
                  }}
                  aria-label="Setup"
                  className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold bg-[#0E1218]/90 hover:bg-slate-800 text-slate-200 border border-white/15 rounded-lg transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Setup</span>
                </button>
              </>
            )}

            <button
              onClick={() => setMuted(soundFX.toggleMute())}
              aria-label={muted ? 'Ton einschalten' : 'Ton stummschalten'}
              className="p-1.5 bg-[#0E1218]/90 hover:bg-slate-800 text-slate-200 border border-white/15 rounded-lg transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Compact Camera Switcher */}
          <div className="flex items-center gap-0.5 p-0.5 bg-[#0E1218]/90 border border-white/15 rounded-lg">
            <Camera className="w-3 h-3 text-slate-400 mx-1 hidden sm:block" />
            {(
              [
                { id: 'behind', label: '3rd' },
                { id: 'broadcast', label: 'Arena' },
                { id: 'net', label: 'Netz' },
              ] as const
            ).map((cam) => (
              <button
                key={cam.id}
                onClick={() => {
                  camOrbitRef.current.yaw = 0;
                  camOrbitRef.current.pitch = -0.16;
                  setCameraPreset(cam.id);
                }}
                className={`px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                  cameraPreset === cam.id ? 'bg-[#F97316] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Action Callout Banner */}
      {bannerText && gameState === 'PLAYING' && (
        <div className="pointer-events-none absolute top-16 sm:top-20 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-lg bg-[#0E1218]/90 border border-[#F97316] text-white font-display font-bold text-xs sm:text-sm whitespace-nowrap">
          {bannerText.text}
        </div>
      )}

      {/* RAISED IN-GAME CONTROLS OVERLAY (Joystick + Screenshot-Style Flow Bar & Skill Cards) */}
      {gameState === 'PLAYING' && (
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-10 sm:bottom-14 z-20 px-3 sm:px-8 flex items-end ${
            showTouchControls ? 'justify-between gap-2 sm:gap-6' : 'justify-center'
          }`}
        >
          {showTouchControls && (
            <div className="pointer-events-auto">
              <MobileJoystick
                size={92}
                label="Laufen"
                onChange={(x, y) => {
                  touchMoveRef.current.x = x;
                  touchMoveRef.current.z = y;
                }}
              />
            </div>
          )}

          {/* Flow Bar + Horizontal Row of Volleyball Legends Skill Cards */}
          <div
            className={`pointer-events-auto flex flex-col gap-2 ${
              showTouchControls ? 'items-end' : 'items-center'
            }`}
          >
            {/* Screenshot-Style Activatable Meteor Flow Progress Bar right above Skill Cards */}
            <button
              type="button"
              onClick={() => engineRef.current?.activateMeteorFlow()}
              className={`w-full max-w-[290px] sm:max-w-[360px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg border shadow-md transition-all cursor-pointer ${
                hud.meteorFlowActive
                  ? 'bg-[#2B1206]/95 border-[#FACC15] shadow-[0_0_16px_rgba(250,204,21,0.55)]'
                  : hud.flow >= 100
                  ? 'bg-[#28120B]/95 border-[#F59E0B] animate-pulse shadow-[0_0_14px_rgba(245,158,11,0.5)]'
                  : 'bg-[#140E0B]/90 border-[#F59E0B]/60'
              }`}
            >
              <span className="font-display font-black italic uppercase tracking-wide text-[10px] sm:text-xs text-white whitespace-nowrap inline-flex items-center gap-1">
                <Zap className="w-3 h-3 text-amber-300" />
                {hud.meteorFlowActive
                  ? `METEOR AKTIV (${hud.meteorFlowSeconds}s)`
                  : hud.flow >= 100
                  ? 'METEOR FLOW [R]'
                  : 'FLOW'}
              </span>
              <div className="flex-1 h-2 bg-[#090D16] rounded-full overflow-hidden border border-white/10">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${hud.flow}%`,
                    background: hud.meteorFlowActive
                      ? 'linear-gradient(90deg, #FACC15, #EC4899)'
                      : hud.flow >= 100
                      ? 'linear-gradient(90deg, #F59E0B, #FDE047)'
                      : 'linear-gradient(90deg, #EA580C, #EC4899)',
                  }}
                />
              </div>
              <span className="font-mono font-extrabold tabular-nums text-[10px] sm:text-xs text-white whitespace-nowrap">
                {hud.flow >= 100 && !hud.meteorFlowActive ? 'AKTIVIEREN' : `${hud.flow}%`}
              </span>
            </button>

            {/* Horizontal Row of Stylized Skill Cards (BUMP on ground -> SPIKE in air) */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 select-none touch-none">
              <SkillActionCard
                kind={isAirborne ? 'spike' : 'bump'}
                label={isAirborne ? 'SPIKE' : 'BUMP'}
                keyBadge="F"
                activeGlow={isAirborne || hud.flow >= 100}
                onTrigger={() => engineRef.current?.triggerAction('spike', 'p1')}
              />
              <SkillActionCard
                kind="set"
                label="SET"
                keyBadge="Q"
                onTrigger={() => engineRef.current?.triggerAction('set', 'p1')}
              />
              <SkillActionCard
                kind="dive"
                label="DIVE"
                keyBadge="⇧"
                onTrigger={() => engineRef.current?.triggerAction('dive', 'p1')}
              />
              <SkillActionCard
                kind="jump"
                label="JUMP"
                keyBadge="␣"
                onTrigger={handleJumpOrServe}
              />
            </div>
          </div>
        </div>
      )}

      {contextLost && (
        <div className="absolute inset-0 z-30 bg-[#0E1218]/95 flex items-center justify-center p-6 text-center">
          <p className="text-sm text-slate-300">WebGL-Kontext wird wiederhergestellt…</p>
        </div>
      )}

      {/* TITLE MENU + 2-SLOT STYLE GACHA + ADMIN MENU OVERLAY (solid rgba surface, no backdrop-filter over WebGL) */}
      {gameState === 'TITLE_MENU' && (
        <div className="absolute inset-0 z-30 bg-[#0E1218]/86 flex items-start sm:items-center justify-center p-3 sm:p-6 pt-16 sm:pt-6 overflow-y-auto">
          <div className="w-full max-w-4xl bg-[#171D26] border border-white/15 rounded-xl p-4 sm:p-6 flex flex-col gap-4 my-auto">
            {/* Header + Currency + Menu Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                  Volleyball Legends 3D
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                  Slot {gachaProfile.activeSlot + 1} aktiv:{' '}
                  <span className="font-semibold" style={{ color: STYLES[playerStyle].rarityColor }}>
                    {STYLES[playerStyle].name} ({STYLES[playerStyle].rarityLabel})
                  </span>{' '}
                  · Power: <span className="text-slate-200">{STYLES[playerStyle].powerName}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  title="Münzen für Normal-Spins (durch Siege)"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E1218] border border-amber-500/40 text-amber-400 font-mono text-xs sm:text-sm font-bold tabular-nums"
                >
                  <Coins className="w-4 h-4" />
                  <span>{gachaProfile.coins}</span>
                </div>

                <div
                  title="Lucky Spins (nur durch Admin)"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E1218] border border-purple-500/45 text-purple-300 font-mono text-xs sm:text-sm font-bold tabular-nums"
                >
                  <Ticket className="w-4 h-4" />
                  <span>{gachaProfile.luckySpins}</span>
                </div>

                <div className="grid grid-cols-3 gap-1 bg-[#0E1218] p-1 rounded-lg border border-white/10">
                  <button
                    onClick={() => {
                      soundFX.click();
                      setMenuTab('setup');
                    }}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      menuTab === 'setup' ? 'bg-[#F97316] text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Match-Setup
                  </button>
                  <button
                    onClick={() => {
                      soundFX.click();
                      setMenuTab('gacha');
                    }}
                    className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      menuTab === 'gacha'
                        ? 'bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Style-Gacha
                  </button>
                  <button
                    onClick={() => {
                      soundFX.click();
                      setMenuTab('admin');
                      setAdminError('');
                    }}
                    className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      menuTab === 'admin'
                        ? 'bg-[#7C3AED] text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5" />
                    Admin
                  </button>
                </div>
              </div>
            </div>

            {menuTab === 'setup' ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <div className="text-xs font-medium text-slate-400 mb-1.5">Spielmodus</div>
                    <div className="grid grid-cols-3 gap-1 bg-[#0E1218] p-1 rounded-lg border border-white/10">
                      {(
                        [
                          { id: '2v2', label: '2v2' },
                          { id: '1v1', label: '1v1' },
                          { id: 'local2p', label: '2P' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          onClick={() => {
                            soundFX.click();
                            setMode(m.id);
                          }}
                          className={`py-2 px-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                            mode === m.id ? 'bg-[#F97316] text-white' : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-400 mb-1.5">3D-Stadion</div>
                    <div className="grid grid-cols-3 gap-1 bg-[#0E1218] p-1 rounded-lg border border-white/10">
                      {Object.values(ARENA_THEMES).map((th) => (
                        <button
                          key={th.id}
                          onClick={() => {
                            soundFX.click();
                            setArenaTheme(th.id);
                          }}
                          className={`py-2 px-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                            arenaTheme === th.id ? 'bg-[#F97316] text-white' : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {th.label.split('-')[0]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-400 mb-1.5">KI-Stärke</div>
                    <div className="grid grid-cols-3 gap-1 bg-[#0E1218] p-1 rounded-lg border border-white/10">
                      {(
                        [
                          { id: 'easy', label: 'Leicht' },
                          { id: 'medium', label: 'Mittel' },
                          { id: 'legend', label: 'Pro' },
                        ] as const
                      ).map((d) => (
                        <button
                          key={d.id}
                          onClick={() => {
                            soundFX.click();
                            setDifficulty(d.id);
                          }}
                          disabled={mode === 'local2p'}
                          className={`py-2 px-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                            difficulty === d.id && mode !== 'local2p'
                              ? 'bg-slate-700 text-white'
                              : 'text-slate-400 hover:text-white disabled:opacity-40'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-400 mb-1.5">Satz bis</div>
                    <div className="grid grid-cols-2 gap-1 bg-[#0E1218] p-1 rounded-lg border border-white/10">
                      {[7, 15].map((pts) => (
                        <button
                          key={pts}
                          onClick={() => {
                            soundFX.click();
                            setTargetPoints(pts);
                          }}
                          className={`py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                            targetPoints === pts ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {pts} Pkt
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Strictly 2 Usable Style Slots */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-slate-400">
                      Deine 2 Style-Slots (nur diese 2 Slots sind im Match nutzbar)
                    </span>
                    <button
                      onClick={() => {
                        soundFX.click();
                        setMenuTab('gacha');
                      }}
                      className="text-xs font-semibold text-purple-400 hover:text-purple-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Im Gacha neuen Style ziehen
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {([0, 1] as const).map((slotIdx) => {
                      const slotStyleId = gachaProfile.slots[slotIdx];
                      const st = slotStyleId ? STYLES[slotStyleId] : null;
                      const isActive = gachaProfile.activeSlot === slotIdx && st !== null;
                      const masteryLv = st ? gachaProfile.mastery[st.id] ?? 0 : 0;

                      if (!st) {
                        return (
                          <button
                            key={slotIdx}
                            onClick={() => {
                              soundFX.click();
                              setTargetSlot(slotIdx);
                              setMenuTab('gacha');
                            }}
                            className="p-4 rounded-xl border border-dashed border-white/15 bg-[#0E1218]/65 hover:border-purple-400/50 text-left flex flex-col justify-between gap-2 transition-colors cursor-pointer min-h-[142px]"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-mono font-bold uppercase text-slate-400">
                                Slot {slotIdx + 1} · Leer
                              </span>
                              <span className="text-[11px] font-semibold text-purple-400 inline-flex items-center gap-1">
                                <Sparkles className="w-3.5 h-3.5" /> Gacha öffnen
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 leading-relaxed">
                              Dieser Slot ist noch leer. Ziehe im Style-Gacha einen Style direkt in Slot {slotIdx + 1}!
                            </p>
                          </button>
                        );
                      }

                      return (
                        <div
                          key={slotIdx}
                          onClick={() => handleSelectSlot(slotIdx)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleSelectSlot(slotIdx);
                            }
                          }}
                          className={`p-4 rounded-xl border text-left flex flex-col justify-between gap-2.5 transition-colors cursor-pointer min-h-[142px] ${
                            isActive
                              ? 'bg-[#0E1218] border-[#F97316]'
                              : 'bg-[#0E1218]/80 border-white/10 hover:border-white/30'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-mono font-bold uppercase text-slate-400">
                                Slot {slotIdx + 1}
                              </span>
                              <span
                                className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-white/5"
                                style={{ color: isActive ? '#F97316' : st.rarityColor }}
                              >
                                {isActive ? 'AKTIV' : st.rarityLabel}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 mt-1.5">
                              <span
                                className="w-3 h-3 rounded-full shrink-0"
                                style={{ backgroundColor: st.rarityColor }}
                              />
                              <span className="font-display font-bold text-base text-white">{st.name}</span>
                              {masteryLv > 0 && (
                                <span className="text-[10px] font-mono text-emerald-400 ml-auto">
                                  +{masteryLv * 2}% Boost
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2.5 mt-1 text-[11px] font-mono text-slate-300">
                              <span>Tempo {st.speed}</span>
                              <span>Sprung {st.jumpVel}</span>
                              <span>Spike {Math.round(st.spikePower * 100)}%</span>
                            </div>

                            <div className="text-xs text-amber-300 font-semibold mt-1.5 inline-flex items-center gap-1">
                              <Zap className="w-3.5 h-3.5" />
                              {st.powerName}
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{st.powerDesc}</p>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                            <span className="text-[11px] font-semibold text-slate-300">
                              {isActive ? 'Wird im Match gespielt' : 'Klicken zum Aktivieren'}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                soundFX.click();
                                setTargetSlot(slotIdx);
                                setMenuTab('gacha');
                              }}
                              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-purple-600 text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer"
                            >
                              Ersetzen
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-2 border-t border-white/10">
                  <div className="text-xs text-slate-400 leading-relaxed">
                    {mode === 'local2p'
                      ? 'P1: WASD · Leertaste Sprung/Spike · F Bump/Spike · Q Set · Shift Dive · R Meteor Flow — P2: Pfeile · Enter'
                      : 'Steuerung: WASD / Joystick · Leertaste Sprung · F Bump/Spike · Q Set · Shift Dive · R Meteor Flow'}
                  </div>
                  <button
                    onClick={startMatch}
                    className="px-6 py-2.5 bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    3D-Match starten
                  </button>
                </div>
              </>
            ) : menuTab === 'gacha' ? (
              /* RNG STYLE GACHA SCREEN */
              <div className="flex flex-col gap-3.5">
                {/* RNG Pull Showcase & Controls */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 bg-[#0E1218] border border-white/10 rounded-xl p-4">
                  <div className="lg:col-span-5 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-purple-400">
                          RNG Style-Automat
                        </span>
                        <span className="text-[11px] font-mono text-slate-400">
                          Episch+ Garantie: {gachaProfile.pityCount}/{PITY_THRESHOLD}
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-[#171D26] rounded-full overflow-hidden mt-1.5 border border-white/10">
                        <div
                          className="h-full bg-gradient-to-r from-[#A855F7] to-[#EC4899] transition-all duration-200"
                          style={{ width: `${(gachaProfile.pityCount / PITY_THRESHOLD) * 100}%` }}
                        />
                      </div>
                    </div>

                    {/* Gacha Banner Selector */}
                    <div>
                      <div className="text-[11px] font-medium text-slate-400 mb-1">
                        Banner wählen (14 Styles im Pool):
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {GACHA_BANNERS.map((b) => {
                          const activeB = gachaBanner === b.id;
                          return (
                            <button
                              key={b.id}
                              onClick={() => {
                                soundFX.click();
                                setGachaBanner(b.id);
                              }}
                              className={`p-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                                activeB
                                  ? 'bg-[#141A24] text-white'
                                  : 'bg-[#141A24]/50 border-white/10 text-slate-400 hover:text-white'
                              }`}
                              style={{ borderColor: activeB ? b.accent : undefined }}
                            >
                              <div className="text-[9px] font-mono font-bold uppercase" style={{ color: b.accent }}>
                                {b.tag}
                              </div>
                              <div className="text-[11px] font-semibold truncate">{b.name}</div>
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1">
                        {GACHA_BANNERS.find((b) => b.id === gachaBanner)?.desc}
                      </p>
                    </div>

                    {/* Target Slot Selector */}
                    <div>
                      <div className="text-[11px] font-medium text-slate-400 mb-1">
                        Ziel-Slot für deinen Spin (max. 2 Slots):
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {([0, 1] as const).map((idx) => {
                          const sId = gachaProfile.slots[idx];
                          const sCfg = sId ? STYLES[sId] : null;
                          const selected = targetSlot === idx;
                          return (
                            <button
                              key={idx}
                              onClick={() => {
                                soundFX.click();
                                setTargetSlot(idx);
                              }}
                              className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-[#F97316]/15 border-[#F97316] text-white'
                                  : 'bg-[#141A24] border-white/10 text-slate-300 hover:border-white/25'
                              }`}
                            >
                              <div className="text-[10px] font-mono uppercase text-slate-400">Slot {idx + 1}</div>
                              <div className="text-xs font-semibold truncate">
                                {sCfg ? sCfg.name : 'Leer (frei)'}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          disabled={gachaSpinning || gachaProfile.coins < STANDARD_SPIN_COST}
                          onClick={() => handleGachaPull(1, false)}
                          className="py-2 px-3 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-40 text-white font-semibold text-xs flex items-center justify-between transition-colors cursor-pointer"
                        >
                          <span>1x Spin</span>
                          <span className="font-mono inline-flex items-center gap-1">
                            <Coins className="w-3 h-3" /> {STANDARD_SPIN_COST}
                          </span>
                        </button>

                        <button
                          disabled={gachaSpinning || gachaProfile.coins < MULTI_SPIN_COST}
                          onClick={() => handleGachaPull(5, false)}
                          className="py-2 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-white font-semibold text-xs flex items-center justify-between transition-colors cursor-pointer"
                        >
                          <span>5x Multi</span>
                          <span className="font-mono inline-flex items-center gap-1">
                            <Coins className="w-3 h-3" /> {MULTI_SPIN_COST}
                          </span>
                        </button>
                      </div>

                      <button
                        disabled={gachaSpinning || gachaProfile.coins < MEGA_SPIN_COST}
                        onClick={() => handleGachaPull(10, false)}
                        className="w-full py-2 px-3 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] disabled:opacity-40 text-white font-semibold text-xs flex items-center justify-between transition-colors cursor-pointer"
                      >
                        <span>10x Mega-Spin (15% Rabatt!)</span>
                        <span className="font-mono inline-flex items-center gap-1">
                          <Coins className="w-3.5 h-3.5" /> {MEGA_SPIN_COST}
                        </span>
                      </button>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          disabled={gachaSpinning || gachaProfile.luckySpins < 1}
                          onClick={() => handleGachaPull(1, true)}
                          className="py-2 px-3 rounded-lg bg-gradient-to-r from-[#A855F7] to-[#EC4899] hover:brightness-110 disabled:opacity-40 text-white font-semibold text-xs flex items-center justify-between transition-all cursor-pointer"
                        >
                          <span>1x Lucky</span>
                          <span className="font-mono inline-flex items-center gap-1">
                            <Ticket className="w-3 h-3" /> 1
                          </span>
                        </button>
                        <button
                          disabled={gachaSpinning || gachaProfile.luckySpins < 3}
                          onClick={() => handleGachaPull(3, true)}
                          className="py-2 px-3 rounded-lg bg-gradient-to-r from-[#EC4899] to-[#F59E0B] hover:brightness-110 disabled:opacity-40 text-white font-semibold text-xs flex items-center justify-between transition-all cursor-pointer"
                        >
                          <span>3x Lucky</span>
                          <span className="font-mono inline-flex items-center gap-1">
                            <Ticket className="w-3 h-3" /> 3
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Gift Code Redeem Bar */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleRedeemCode();
                      }}
                      className="p-2.5 rounded-lg bg-[#141A24] border border-white/10 flex flex-col gap-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-purple-300 inline-flex items-center gap-1">
                          <Gift className="w-3.5 h-3.5" /> Geschenk-Code einlösen
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            soundFX.click();
                            setMenuTab('admin');
                          }}
                          className="text-[10px] text-slate-400 hover:text-purple-300 cursor-pointer"
                        >
                          Admin-Menü →
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={giftCodeInput}
                          onChange={(e) => setGiftCodeInput(e.target.value)}
                          placeholder="z.B. VL-L5-..."
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-[#0E1218] border border-white/15 text-xs font-mono text-white uppercase focus:outline-none focus:border-purple-400"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded bg-purple-600 hover:bg-purple-500 text-xs font-semibold text-white cursor-pointer"
                        >
                          Einlösen
                        </button>
                      </div>
                      {giftRedeemFeedback && (
                        <span
                          className={`text-[10px] font-medium ${
                            giftRedeemFeedback.ok ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {giftRedeemFeedback.msg}
                        </span>
                      )}
                    </form>
                  </div>

                  {/* Live Roulette / Pull Results Display */}
                  <div className="lg:col-span-7 bg-[#141A24] border border-white/10 rounded-xl p-4 flex flex-col justify-center min-h-[240px]">
                    {gachaSpinning && gachaRollingStyle ? (
                      <div
                        className="flex flex-col items-center justify-center text-center gap-2 p-4 rounded-lg border-2 animate-pulse"
                        style={{ borderColor: gachaRollingStyle.rarityColor }}
                      >
                        <span
                          className="text-xs font-mono font-bold uppercase tracking-widest"
                          style={{ color: gachaRollingStyle.rarityColor }}
                        >
                          {gachaRollingStyle.rarityLabel}
                        </span>
                        <span className="font-display text-2xl font-black text-white">
                          {gachaRollingStyle.name}
                        </span>
                        <span className="text-xs text-slate-400">RNG zieht für Slot {targetSlot + 1}…</span>
                      </div>
                    ) : gachaResults.length > 0 ? (
                      <div className="flex flex-col gap-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                            Ziehungs-Ergebnis ({gachaResults.length}x)
                          </span>
                          <span className="text-[11px] text-slate-400">
                            Slot 1 oder Slot 2 wählen
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                          {gachaResults.map((res, idx) => {
                            const inSlot1 = gachaProfile.slots[0] === res.style.id;
                            const inSlot2 = gachaProfile.slots[1] === res.style.id;
                            return (
                              <div
                                key={`${res.style.id}-${idx}`}
                                className="p-3 rounded-lg bg-[#0E1218] border flex flex-col justify-between gap-2"
                                style={{ borderColor: res.style.rarityColor }}
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-display font-bold text-sm text-white">
                                      {res.style.name}
                                    </span>
                                    <span
                                      className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-white/5"
                                      style={{ color: res.style.rarityColor }}
                                    >
                                      {res.style.rarityLabel}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-amber-300 font-semibold mt-1">
                                    Power: {res.style.powerName}
                                  </div>
                                  <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                                    {res.style.powerDesc}
                                  </p>
                                </div>
                                <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-white/10">
                                  <span className="text-[10px] font-mono text-emerald-400">
                                    {res.wasInSlot
                                      ? `+${res.duplicateCoins} Münzen · Lv.${res.newMastery}`
                                      : 'NEU GEZOGEN!'}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <button
                                      onClick={() => handleAssignToSlot(res.style.id, 0)}
                                      className={`px-2 py-0.5 text-[10px] font-semibold rounded cursor-pointer ${
                                        inSlot1
                                          ? 'bg-emerald-500/20 text-emerald-300'
                                          : 'bg-slate-700 hover:bg-[#F97316] text-white'
                                      }`}
                                    >
                                      {inSlot1 ? 'Slot 1 ✓' : '→ Slot 1'}
                                    </button>
                                    <button
                                      onClick={() => handleAssignToSlot(res.style.id, 1)}
                                      className={`px-2 py-0.5 text-[10px] font-semibold rounded cursor-pointer ${
                                        inSlot2
                                          ? 'bg-emerald-500/20 text-emerald-300'
                                          : 'bg-slate-700 hover:bg-[#F97316] text-white'
                                      }`}
                                    >
                                      {inSlot2 ? 'Slot 2 ✓' : '→ Slot 2'}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center text-center gap-2 text-slate-400">
                        <Sparkles className="w-8 h-8 text-purple-400" />
                        <div className="font-display font-semibold text-white text-base">
                          Bereit für Slot {targetSlot + 1}!
                        </div>
                        <p className="text-xs max-w-sm leading-relaxed">
                          Du kannst maximal 2 Style-Slots besitzen. Wähle oben Slot 1 oder Slot 2 als Ziel für deinen Spin.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* All Styles + Drop Rates + Strengths Matrix */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-slate-400">
                      Alle 14 Gacha-Styles, Seltenheiten, Chancen & Powers
                    </span>
                    <span className="text-[11px] font-mono text-purple-300">
                      {GACHA_BANNERS.find((b) => b.id === gachaBanner)?.name}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                    {(Object.values(STYLES) as StyleConfig[]).map((st) => {
                      const slotIdx =
                        gachaProfile.slots[0] === st.id ? 0 : gachaProfile.slots[1] === st.id ? 1 : -1;
                      const inSlot = slotIdx !== -1;
                      const active = inSlot && gachaProfile.activeSlot === slotIdx;
                      const masteryLv = gachaProfile.mastery[st.id] ?? 0;
                      const isFeatured =
                        GACHA_BANNERS.find((b) => b.id === gachaBanner)?.featured.includes(st.id) ?? false;
                      return (
                        <div
                          key={st.id}
                          className="p-2.5 rounded-lg bg-[#0E1218] border flex flex-col justify-between gap-1.5"
                          style={{ borderColor: active ? '#F97316' : isFeatured ? '#A855F7' : 'rgba(255,255,255,0.09)' }}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1 min-w-0">
                                <span className="font-display font-bold text-xs text-white truncate">{st.name}</span>
                                {isFeatured && (
                                  <span className="text-[9px] font-mono font-bold px-1 rounded bg-purple-500/25 text-purple-300 shrink-0">
                                    RATE-UP
                                  </span>
                                )}
                              </div>
                              <span
                                className="text-[10px] font-mono font-bold shrink-0"
                                style={{ color: st.rarityColor }}
                              >
                                {st.rarityLabel} · {st.dropChancePct}%
                              </span>
                            </div>
                            <div className="flex items-center gap-2 mt-1 text-[10px] font-mono text-slate-300">
                              <span>Tempo {st.speed}</span>
                              <span>Sprung {st.jumpVel}</span>
                              <span>Spike {Math.round(st.spikePower * 100)}%</span>
                            </div>
                            <div className="text-[10px] text-amber-300 mt-1 font-semibold">
                              {st.powerName}: <span className="text-slate-400 font-normal">{st.powerDesc}</span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-1 border-t border-white/5">
                            {inSlot ? (
                              <>
                                <span className="text-[10px] font-mono text-emerald-400">
                                  In Slot {slotIdx + 1}
                                  {masteryLv > 0 ? ` · Lv.${masteryLv}` : ''}
                                </span>
                                <button
                                  onClick={() => handleSelectSlot(slotIdx as 0 | 1)}
                                  className={`px-2 py-0.5 text-[10px] font-semibold rounded cursor-pointer ${
                                    active
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : 'bg-slate-700 hover:bg-[#F97316] text-white'
                                  }`}
                                >
                                  {active ? 'Aktiv' : `Slot ${slotIdx + 1} wählen`}
                                </button>
                              </>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 font-mono">
                                <Lock className="w-3 h-3" /> Nur über Gacha in Slot 1/2
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <button
                    onClick={() => {
                      soundFX.click();
                      setMenuTab('setup');
                    }}
                    className="px-4 py-2 text-xs font-semibold bg-[#0E1218] hover:bg-slate-800 text-slate-200 border border-white/10 rounded-lg transition-colors cursor-pointer"
                  >
                    Zurück zum Match-Setup
                  </button>
                  <button
                    onClick={startMatch}
                    className="px-6 py-2.5 bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm rounded-lg transition-colors cursor-pointer"
                  >
                    Mit {STYLES[playerStyle].name} spielen
                  </button>
                </div>
              </div>
            ) : (
              /* DEDICATED ADMIN GIFT MENU */
              <div className="flex flex-col gap-4">
                {!adminUnlocked ? (
                  <div className="bg-[#0E1218] border border-purple-500/35 rounded-xl p-6 max-w-md mx-auto w-full flex flex-col gap-3 text-center my-4">
                    <div className="w-11 h-11 rounded-xl bg-purple-600/20 border border-purple-400/40 flex items-center justify-center text-purple-300 mx-auto">
                      <Shield className="w-5 h-5" />
                    </div>
                    <h3 className="font-display text-lg font-bold text-white">Admin-Menü</h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Gib den Admin-Code ein, um Lucky Spins & Normal-Spins zu vergeben oder Geschenk-Codes zu erstellen.
                    </p>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (verifyAdminCode(adminCodeInput)) {
                          soundFX.score();
                          setAdminUnlocked(true);
                          setAdminError('');
                          setAdminCodeInput('');
                        } else {
                          soundFX.miss();
                          setAdminError('Falscher Admin-Code');
                        }
                      }}
                      className="flex flex-col gap-2 mt-1"
                    >
                      <input
                        type="password"
                        value={adminCodeInput}
                        onChange={(e) => setAdminCodeInput(e.target.value)}
                        placeholder="Admin-Code eingeben"
                        className="w-full px-3 py-2 rounded-lg bg-[#141A24] border border-white/15 text-sm text-white text-center focus:outline-none focus:border-purple-400"
                      />
                      {adminError && <span className="text-xs text-rose-400">{adminError}</span>}
                      <button
                        type="submit"
                        className="w-full py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-sm font-semibold text-white transition-colors cursor-pointer"
                      >
                        Admin-Menü entsperren
                      </button>
                    </form>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between bg-[#0E1218] border border-purple-500/35 rounded-xl px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <Shield className="w-4 h-4 text-purple-400" />
                        <span className="text-xs font-bold uppercase tracking-wider text-purple-300">
                          Admin-Menü aktiv · Spins verschenken & vergeben
                        </span>
                      </div>
                      <button
                        onClick={() => {
                          soundFX.click();
                          setAdminUnlocked(false);
                        }}
                        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-300 cursor-pointer"
                      >
                        Sperren
                      </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      {/* Direct Self Grant */}
                      <div className="lg:col-span-5 bg-[#0E1218] border border-white/10 rounded-xl p-4 flex flex-col gap-3">
                        <div>
                          <h4 className="font-display font-bold text-sm text-white">
                            Direkt gutschreiben (Dein Konto)
                          </h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Gib dir direkt Lucky Spins oder Münzen für Normal-Spins.
                          </p>
                        </div>

                        <div>
                          <div className="text-[11px] font-semibold text-purple-300 mb-1.5 inline-flex items-center gap-1">
                            <Ticket className="w-3.5 h-3.5" /> Lucky Spins hinzufügen
                          </div>
                          <div className="grid grid-cols-4 gap-1.5">
                            {[1, 5, 10, 25].map((amt) => (
                              <button
                                key={amt}
                                onClick={() => {
                                  soundFX.score();
                                  setGachaProfile((prev) => addAdminLuckySpins(prev, amt));
                                }}
                                className="py-2 rounded-lg bg-purple-600/20 hover:bg-purple-600/35 border border-purple-400/40 text-purple-200 text-xs font-mono font-bold cursor-pointer"
                              >
                                +{amt}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <div className="text-[11px] font-semibold text-amber-300 mb-1.5 inline-flex items-center gap-1">
                            <Coins className="w-3.5 h-3.5" /> Normal-Spins / Münzen hinzufügen
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {[
                              { label: '+1 Spin', coins: STANDARD_SPIN_COST },
                              { label: '+5 Spins', coins: MULTI_SPIN_COST },
                              { label: '+10 Spins', coins: STANDARD_SPIN_COST * 10 },
                            ].map((opt) => (
                              <button
                                key={opt.label}
                                onClick={() => {
                                  soundFX.score();
                                  setGachaProfile((prev) => addGachaCoins(prev, opt.coins));
                                }}
                                className="py-2 px-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-xs font-mono font-bold cursor-pointer"
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="mt-auto pt-2 border-t border-white/10 flex items-center justify-between text-xs text-slate-300 font-mono">
                          <span>Lucky: {gachaProfile.luckySpins}</span>
                          <span>Münzen: {gachaProfile.coins}</span>
                        </div>
                      </div>

                      {/* Gift Code Generator */}
                      <div className="lg:col-span-7 bg-[#0E1218] border border-white/10 rounded-xl p-4 flex flex-col gap-3">
                        <div>
                          <h4 className="font-display font-bold text-sm text-white inline-flex items-center gap-1.5">
                            <Gift className="w-4 h-4 text-purple-400" />
                            Spins verschenken (Geschenk-Code generieren)
                          </h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Erstelle einen Geschenk-Code für andere Spieler – einlösbar im Style-Gacha.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <div className="text-[10px] text-slate-400 mb-1">Spin-Art</div>
                            <div className="grid grid-cols-2 gap-1 bg-[#141A24] p-1 rounded-lg border border-white/10">
                              <button
                                onClick={() => {
                                  soundFX.click();
                                  setGiftType('lucky');
                                }}
                                className={`py-1.5 text-[11px] font-semibold rounded cursor-pointer ${
                                  giftType === 'lucky' ? 'bg-purple-600 text-white' : 'text-slate-300'
                                }`}
                              >
                                Lucky
                              </button>
                              <button
                                onClick={() => {
                                  soundFX.click();
                                  setGiftType('normal');
                                }}
                                className={`py-1.5 text-[11px] font-semibold rounded cursor-pointer ${
                                  giftType === 'normal' ? 'bg-[#F97316] text-white' : 'text-slate-300'
                                }`}
                              >
                                Normal
                              </button>
                            </div>
                          </div>

                          <div>
                            <div className="text-[10px] text-slate-400 mb-1">Anzahl (1–99)</div>
                            <input
                              type="number"
                              min={1}
                              max={99}
                              value={giftAmount}
                              onChange={(e) =>
                                setGiftAmount(Math.max(1, Math.min(99, Number(e.target.value) || 1)))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#141A24] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-purple-400"
                            />
                          </div>

                          <div>
                            <div className="text-[10px] text-slate-400 mb-1">Empfänger</div>
                            <input
                              type="text"
                              value={giftRecipient}
                              onChange={(e) => setGiftRecipient(e.target.value)}
                              placeholder="z.B. Alex"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#141A24] border border-white/15 text-xs text-white focus:outline-none focus:border-purple-400"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            {[1, 3, 5, 10, 25].map((preset) => (
                              <button
                                key={preset}
                                onClick={() => {
                                  soundFX.click();
                                  setGiftAmount(preset);
                                }}
                                className={`px-2 py-1 rounded text-[10px] font-mono font-bold cursor-pointer ${
                                  giftAmount === preset
                                    ? 'bg-purple-600 text-white'
                                    : 'bg-[#141A24] text-slate-400 hover:text-white'
                                }`}
                              >
                                {preset}x
                              </button>
                            ))}
                          </div>
                          <button
                            onClick={() => {
                              soundFX.score();
                              const { history } = createAdminGiftCode(giftType, giftAmount, giftRecipient);
                              setGiftHistory(history);
                            }}
                            className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#A855F7] to-[#EC4899] hover:brightness-110 text-xs font-semibold text-white cursor-pointer"
                          >
                            Geschenk-Code generieren
                          </button>
                        </div>

                        {giftHistory.length > 0 && (
                          <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto pr-1 pt-1 border-t border-white/10">
                            {giftHistory.map((item) => (
                              <div
                                key={item.code}
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#141A24] border border-white/10"
                              >
                                <div className="min-w-0">
                                  <div className="font-mono text-xs font-bold text-white truncate">
                                    {item.code}
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    Für <span className="text-slate-200">{item.recipient}</span> ·{' '}
                                    <span
                                      className={
                                        item.type === 'lucky' ? 'text-purple-300 font-semibold' : 'text-amber-300 font-semibold'
                                      }
                                    >
                                      +{item.amount} {item.type === 'lucky' ? 'Lucky' : 'Normal'}
                                    </span>{' '}
                                    · {item.createdAt}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    onClick={() => handleCopyCode(item.code)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-200 cursor-pointer"
                                  >
                                    {copiedCode === item.code ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-400" /> Kopiert
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" /> Kopieren
                                      </>
                                    )}
                                  </button>
                                  <button
                                    onClick={() => handleRedeemCode(item.code)}
                                    className="px-2 py-1 rounded bg-purple-600/25 hover:bg-purple-600/45 border border-purple-400/35 text-[10px] font-semibold text-purple-200 cursor-pointer"
                                  >
                                    Einlösen
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <button
                    onClick={() => {
                      soundFX.click();
                      setMenuTab('gacha');
                    }}
                    className="px-4 py-2 text-xs font-semibold bg-[#0E1218] hover:bg-slate-800 text-slate-200 border border-white/10 rounded-lg transition-colors cursor-pointer"
                  >
                    Zum Style-Gacha
                  </button>
                  <button
                    onClick={startMatch}
                    className="px-6 py-2.5 bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm rounded-lg transition-colors cursor-pointer"
                  >
                    3D-Match starten
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {gameState === 'PAUSED' && (
        <div className="absolute inset-0 z-30 bg-[#0E1218]/85 flex items-center justify-center p-6">
          <div className="bg-[#171D26] border border-white/10 rounded-xl p-6 max-w-sm w-full text-center flex flex-col gap-4">
            <h3 className="font-display text-xl font-bold text-white">Spiel pausiert</h3>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={togglePause}
                className="px-5 py-2 bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Weiter
              </button>
              <button
                onClick={() => {
                  if (engineRef.current) engineRef.current.state = 'TITLE_MENU';
                  setGameState('TITLE_MENU');
                }}
                className="px-5 py-2 bg-[#0E1218] hover:bg-slate-800 text-slate-200 border border-white/10 text-sm font-medium rounded-lg transition-colors"
              >
                Menü
              </button>
            </div>
          </div>
        </div>
      )}

      {gameState === 'GAME_OVER' && (
        <div className="absolute inset-0 z-30 bg-[#0E1218]/88 flex items-center justify-center p-6">
          <div className="bg-[#171D26] border border-white/10 rounded-xl p-6 sm:p-8 max-w-md w-full flex flex-col gap-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-lg bg-[#F97316]/15 border border-[#F97316]/30 flex items-center justify-center text-[#F97316]">
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-2xl font-bold text-white">
                  {hud.winner === 'left' ? 'Team Blau gewinnt!' : 'Team Rot gewinnt!'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Endstand {hud.leftScore} : {hud.rightScore} · {hud.endReason}
                </p>
              </div>
            </div>

            {hud.coinsEarned > 0 ? (
              <div className="flex items-center justify-between px-4 py-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold">
                <span>Sieg-Belohnung für Normal-Spins</span>
                <span className="font-mono font-bold inline-flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5" /> +{hud.coinsEarned} Münzen
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-between px-4 py-2.5 rounded-lg bg-[#0E1218] border border-white/10 text-slate-400 text-xs">
                <span>Niederlage – nur Siege geben Münzen für Normal-Spins</span>
                <span className="font-mono font-bold text-slate-500">+0</span>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 bg-[#0E1218] p-4 rounded-lg border border-white/10">
              <div>
                <div className="text-xs text-slate-400">Spikes</div>
                <div className="font-mono text-xl font-bold tabular-nums text-white">{hud.spikesLanded}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Blocks</div>
                <div className="font-mono text-xl font-bold tabular-nums text-white">{hud.blocks}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Hechtsprünge</div>
                <div className="font-mono text-xl font-bold tabular-nums text-white">{hud.dives}</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={startMatch}
                className="flex-1 py-2.5 px-4 bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Nochmal spielen
              </button>
              <button
                onClick={() => {
                  setMenuTab('gacha');
                  setGameState('TITLE_MENU');
                }}
                className="py-2.5 px-4 bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-white text-sm font-semibold rounded-lg transition-all cursor-pointer"
              >
                Zum Gacha
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
