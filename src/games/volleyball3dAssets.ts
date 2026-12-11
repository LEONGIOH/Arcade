import * as THREE from 'three';
import { createHardwoodCourtTexture } from '../utils/threeSetup';

export type MatchMode = '1v1' | '2v2' | 'local2p';
export type PlayerStyle =
  | 'spiker'
  | 'libero'
  | 'server'
  | 'blocker'
  | 'setter'
  | 'guardian'
  | 'phantom'
  | 'gravity'
  | 'mirage'
  | 'timeskip'
  | 'twins'
  | 'hydra'
  | 'godspeed'
  | 'chronos';
export type StyleRarity = 'common' | 'rare' | 'epic' | 'mythic' | 'secret';
export type Difficulty = 'easy' | 'medium' | 'legend';
export type CameraPreset = 'behind' | 'broadcast' | 'net';
export type ArenaTheme = 'hall' | 'neon' | 'beach';

export interface StyleConfig {
  id: PlayerStyle;
  name: string;
  rarity: StyleRarity;
  rarityLabel: string;
  rarityColor: string;
  dropChancePct: number;
  powerName: string;
  powerDesc: string;
  shortDesc: string;
  speed: number;
  jumpVel: number;
  spikePower: number;
  diveDist: number;
  flowGain: number;
  reachBonus: number;
  diveCooldownMult: number;
  setPowerBoost: number;
  accent: string;
  trailHex: number;
}

export const STYLES: Record<PlayerStyle, StyleConfig> = {
  spiker: {
    id: 'spiker',
    name: 'Ace Spiker',
    rarity: 'common',
    rarityLabel: 'Gewöhnlich',
    rarityColor: '#94A3B8',
    dropChancePct: 16,
    powerName: 'Kraft-Schmetter',
    powerDesc: 'Spikes laden zusätzlich +20% Flow auf und treffen härter.',
    shortDesc: 'Ausgewogener Angreifer · Power: Kraft-Schmetter',
    speed: 7.5,
    jumpVel: 10.3,
    spikePower: 1.22,
    diveDist: 1.1,
    flowGain: 1.2,
    reachBonus: 0,
    diveCooldownMult: 1,
    setPowerBoost: 1,
    accent: '#F97316',
    trailHex: 0xf97316,
  },
  libero: {
    id: 'libero',
    name: 'Speed Libero',
    rarity: 'common',
    rarityLabel: 'Gewöhnlich',
    rarityColor: '#38BDF8',
    dropChancePct: 15,
    powerName: 'Blitz-Abwehr',
    powerDesc: 'Schnellerer Lauf, extrem weiter Dive & halbierte Dive-Abklingzeit.',
    shortDesc: 'Abwehr-Spezialist · Power: Blitz-Abwehr',
    speed: 9.1,
    jumpVel: 9.7,
    spikePower: 0.98,
    diveDist: 1.52,
    flowGain: 1.15,
    reachBonus: 0.15,
    diveCooldownMult: 0.52,
    setPowerBoost: 1.04,
    accent: '#38BDF8',
    trailHex: 0x38bdf8,
  },
  server: {
    id: 'server',
    name: 'Jump Server',
    rarity: 'common',
    rarityLabel: 'Gewöhnlich',
    rarityColor: '#60A5FA',
    dropChancePct: 13,
    powerName: 'Raketen-Aufschlag',
    powerDesc: 'Aufschläge & Bumps fliegen schneller zum Netz und laden extra Flow auf.',
    shortDesc: 'Aufschlag-Spezialist · Power: Raketen-Aufschlag',
    speed: 8.1,
    jumpVel: 10.8,
    spikePower: 1.16,
    diveDist: 1.15,
    flowGain: 1.22,
    reachBonus: 0.08,
    diveCooldownMult: 0.92,
    setPowerBoost: 1.02,
    accent: '#60A5FA',
    trailHex: 0x60a5fa,
  },
  blocker: {
    id: 'blocker',
    name: 'Sky Blocker',
    rarity: 'rare',
    rarityLabel: 'Selten',
    rarityColor: '#10B981',
    dropChancePct: 10,
    powerName: 'Titan-Mauer',
    powerDesc: 'Riesige Block-Hitbox am Netz & schmettert geblockte Bälle aktiv zurück.',
    shortDesc: 'Netz-Gigant · Power: Titan-Mauer',
    speed: 7.1,
    jumpVel: 11.7,
    spikePower: 1.12,
    diveDist: 1.0,
    flowGain: 1.08,
    reachBonus: 0.25,
    diveCooldownMult: 1,
    setPowerBoost: 1,
    accent: '#10B981',
    trailHex: 0x10b981,
  },
  setter: {
    id: 'setter',
    name: 'Curve Setter',
    rarity: 'rare',
    rarityLabel: 'Selten',
    rarityColor: '#06B6D4',
    dropChancePct: 9,
    powerName: 'Schwebe-Set',
    powerDesc: 'Set steigt extra hoch & kontrolliert, +35% Reichweite & extra Flow-Gewinn.',
    shortDesc: 'Spielmacher · Power: Schwebe-Set',
    speed: 8.2,
    jumpVel: 10.6,
    spikePower: 1.08,
    diveDist: 1.24,
    flowGain: 1.42,
    reachBonus: 0.35,
    diveCooldownMult: 0.85,
    setPowerBoost: 1.18,
    accent: '#06B6D4',
    trailHex: 0x06b6d4,
  },
  guardian: {
    id: 'guardian',
    name: 'Iron Guardian',
    rarity: 'rare',
    rarityLabel: 'Selten',
    rarityColor: '#22C55E',
    dropChancePct: 9,
    powerName: 'Magnet-Rettung',
    powerDesc: 'Erhöhter Rettungs-Radius beim Hechtsprung & sichere Bumps mit extra Flow.',
    shortDesc: 'Abwehr-Fels · Power: Magnet-Rettung',
    speed: 8.5,
    jumpVel: 10.1,
    spikePower: 1.05,
    diveDist: 1.44,
    flowGain: 1.32,
    reachBonus: 0.38,
    diveCooldownMult: 0.65,
    setPowerBoost: 1.08,
    accent: '#22C55E',
    trailHex: 0x22c55e,
  },
  phantom: {
    id: 'phantom',
    name: 'Shadow Phantom',
    rarity: 'epic',
    rarityLabel: 'Episch',
    rarityColor: '#A855F7',
    dropChancePct: 7,
    powerName: 'Phantom-Kurve',
    powerDesc: 'Spikes schneiden extrem scharf seitlich ab & Dive hat kaum Abklingzeit.',
    shortDesc: 'Blitz-Angreifer · Power: Phantom-Kurve',
    speed: 9.4,
    jumpVel: 11.3,
    spikePower: 1.3,
    diveDist: 1.42,
    flowGain: 1.35,
    reachBonus: 0.22,
    diveCooldownMult: 0.45,
    setPowerBoost: 1.06,
    accent: '#A855F7',
    trailHex: 0xa855f7,
  },
  gravity: {
    id: 'gravity',
    name: 'Gravity Crusher',
    rarity: 'epic',
    rarityLabel: 'Episch',
    rarityColor: '#C084FC',
    dropChancePct: 6,
    powerName: 'Schwerkraft-Smash',
    powerDesc: 'Spikes knallen extrem steil & schwer nach unten direkt ins gegnerische Feld.',
    shortDesc: 'Steil-Schmetterer · Power: Schwerkraft-Smash',
    speed: 8.4,
    jumpVel: 11.8,
    spikePower: 1.36,
    diveDist: 1.18,
    flowGain: 1.32,
    reachBonus: 0.2,
    diveCooldownMult: 0.78,
    setPowerBoost: 1.0,
    accent: '#C084FC',
    trailHex: 0xc084fc,
  },
  mirage: {
    id: 'mirage',
    name: 'Mirage Dasher',
    rarity: 'epic',
    rarityLabel: 'Episch',
    rarityColor: '#34D399',
    dropChancePct: 5,
    powerName: 'Spiegel-Sprint',
    powerDesc: 'Blitzschneller Antritt, sofortige Dive-Bereitschaft & präzise Set-Kontrolle.',
    shortDesc: 'Tempo-Finte · Power: Spiegel-Sprint',
    speed: 9.8,
    jumpVel: 10.9,
    spikePower: 1.24,
    diveDist: 1.56,
    flowGain: 1.38,
    reachBonus: 0.28,
    diveCooldownMult: 0.36,
    setPowerBoost: 1.14,
    accent: '#34D399',
    trailHex: 0x34d399,
  },
  timeskip: {
    id: 'timeskip',
    name: 'Timeskip Ace',
    rarity: 'mythic',
    rarityLabel: 'Mythisch',
    rarityColor: '#F59E0B',
    dropChancePct: 3,
    powerName: 'Donner-Sprung',
    powerDesc: 'Enorme Sprunghöhe + jeder Spike zündet eine goldene Schockwelle.',
    shortDesc: 'Elite-Legende · Power: Donner-Sprung',
    speed: 9.2,
    jumpVel: 12.2,
    spikePower: 1.42,
    diveDist: 1.36,
    flowGain: 1.55,
    reachBonus: 0.3,
    diveCooldownMult: 0.65,
    setPowerBoost: 1.1,
    accent: '#F59E0B',
    trailHex: 0xf59e0b,
  },
  twins: {
    id: 'twins',
    name: 'Twin Ace',
    rarity: 'mythic',
    rarityLabel: 'Mythisch',
    rarityColor: '#FB923C',
    dropChancePct: 2.5,
    powerName: 'Doppel-Tempo',
    powerDesc: 'Superschnelle Sets & Spikes mit extrem hohem Flow-Aufbau bei jedem Kontakt.',
    shortDesc: 'Allround-Mythos · Power: Doppel-Tempo',
    speed: 9.6,
    jumpVel: 11.9,
    spikePower: 1.39,
    diveDist: 1.44,
    flowGain: 1.65,
    reachBonus: 0.34,
    diveCooldownMult: 0.52,
    setPowerBoost: 1.2,
    accent: '#FB923C',
    trailHex: 0xfb923c,
  },
  hydra: {
    id: 'hydra',
    name: 'Hydra Wall',
    rarity: 'mythic',
    rarityLabel: 'Mythisch',
    rarityColor: '#14B8A6',
    dropChancePct: 2,
    powerName: 'Hydra-Domäne',
    powerDesc: 'Gigantische Netz-Reichweite, zerstörerische Blocks & extra langer Meteor Flow.',
    shortDesc: 'Festungs-Mythos · Power: Hydra-Domäne',
    speed: 8.6,
    jumpVel: 12.4,
    spikePower: 1.34,
    diveDist: 1.34,
    flowGain: 1.5,
    reachBonus: 0.46,
    diveCooldownMult: 0.58,
    setPowerBoost: 1.12,
    accent: '#14B8A6',
    trailHex: 0x14b8a6,
  },
  godspeed: {
    id: 'godspeed',
    name: 'Sanu God',
    rarity: 'secret',
    rarityLabel: 'Geheim',
    rarityColor: '#EC4899',
    dropChancePct: 1.3,
    powerName: 'Hyper-Meteor',
    powerDesc: 'Maximale Tempo- & Sprungkraft, extremer Flow-Boost & Hyper-Meteor-Spikes.',
    shortDesc: 'Ultime-Seltenheit · Power: Hyper-Meteor',
    speed: 10.0,
    jumpVel: 12.7,
    spikePower: 1.54,
    diveDist: 1.5,
    flowGain: 1.85,
    reachBonus: 0.42,
    diveCooldownMult: 0.42,
    setPowerBoost: 1.15,
    accent: '#EC4899',
    trailHex: 0xec4899,
  },
  chronos: {
    id: 'chronos',
    name: 'Void Kaiser',
    rarity: 'secret',
    rarityLabel: 'Geheim',
    rarityColor: '#E879F9',
    dropChancePct: 1.2,
    powerName: 'Void-Singularity',
    powerDesc: 'Maximale Reichweite, rasender Meteor-Flow & violette Schockwellen-Spikes.',
    shortDesc: 'Geheim-Legende · Power: Void-Singularity',
    speed: 9.8,
    jumpVel: 12.6,
    spikePower: 1.56,
    diveDist: 1.55,
    flowGain: 2.0,
    reachBonus: 0.52,
    diveCooldownMult: 0.4,
    setPowerBoost: 1.22,
    accent: '#E879F9',
    trailHex: 0xe879f9,
  },
};

export interface ArenaThemeConfig {
  id: ArenaTheme;
  label: string;
  bgHex: number;
  fogDensity: number;
  outerFloorHex: number;
  bleacherHex: number;
  ambientSky: number;
  ambientGround: number;
  keyColor: number;
  rimColor: number;
  courtRoughness: number;
}

export const ARENA_THEMES: Record<ArenaTheme, ArenaThemeConfig> = {
  hall: {
    id: 'hall',
    label: 'Pro-Halle',
    bgHex: 0x0b111c,
    fogDensity: 0.015,
    outerFloorHex: 0x0f1623,
    bleacherHex: 0x172030,
    ambientSky: 0x93c5fd,
    ambientGround: 0x3f2412,
    keyColor: 0xfff1d6,
    rimColor: 0x38bdf8,
    courtRoughness: 0.42,
  },
  neon: {
    id: 'neon',
    label: 'Cyber-Arena',
    bgHex: 0x070814,
    fogDensity: 0.017,
    outerFloorHex: 0x090b1a,
    bleacherHex: 0x12152a,
    ambientSky: 0x818cf8,
    ambientGround: 0x1e1b4b,
    keyColor: 0xe0f2fe,
    rimColor: 0xf43f5e,
    courtRoughness: 0.25,
  },
  beach: {
    id: 'beach',
    label: 'Beach-Stadion',
    bgHex: 0x1c2841,
    fogDensity: 0.012,
    outerFloorHex: 0xd4a359,
    bleacherHex: 0x7c4a26,
    ambientSky: 0xfde68a,
    ambientGround: 0x92400e,
    keyColor: 0xffedd5,
    rimColor: 0x38bdf8,
    courtRoughness: 0.88,
  },
};

export const COURT_HALF_X = 12.0;
export const COURT_HALF_Z = 6.2;
export const NET_HEIGHT = 2.55;
export const BALL_RADIUS = 0.36;

export interface BuiltAthlete {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  head: THREE.Mesh;
  auraRing: THREE.Mesh;
}

export function buildAthleteMesh(
  teamColor: number,
  accentHex: string,
  showMarker: boolean,
  markerColor: number
): BuiltAthlete {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.65, metalness: 0.02 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.36, metalness: 0.1 });
  const soleMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.55, metalness: 0.1 });
  const shortMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.82, metalness: 0.04 });
  const jerseyMat = new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.5, metalness: 0.08 });
  const bandMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.32, metalness: 0.2 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.05 });

  // Pivoted Legs at hip (y = 0.72) so athletes stride, jump-tuck, and dive naturally
  const makeLeg = (zOffset: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(0, 0.72, zOffset);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.082, 0.34, 10), shortMat);
    thigh.position.set(0, -0.15, 0);
    thigh.castShadow = true;
    legPivot.add(thigh);

    const kneepad = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.12, 10), bandMat);
    kneepad.position.set(0, -0.34, 0);
    legPivot.add(kneepad);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.062, 0.28, 10), skinMat);
    shin.position.set(0, -0.49, 0);
    shin.castShadow = true;
    legPivot.add(shin);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.17), shoeMat);
    shoe.position.set(0.05, -0.65, 0);
    shoe.castShadow = true;
    legPivot.add(shoe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.03, 0.18), soleMat);
    sole.position.set(0.05, -0.705, 0);
    legPivot.add(sole);

    bodyGroup.add(legPivot);
    return legPivot;
  };

  const leftLeg = makeLeg(-0.16);
  const rightLeg = makeLeg(0.16);

  // Waist / Shorts
  const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.24, 0.52), shortMat);
  shorts.position.set(0, 0.78, 0);
  shorts.castShadow = true;
  bodyGroup.add(shorts);

  // Jersey Torso + Collar + Number Stripe
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.58, 0.54), jerseyMat);
  torso.position.set(0, 1.18, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.09, 0.56), bandMat);
  stripe.position.set(0, 1.38, 0);
  bodyGroup.add(stripe);

  const chestPanel = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.18, 0.24), shoeMat);
  chestPanel.position.set(0, 1.18, 0);
  bodyGroup.add(chestPanel);

  // Back number emblem (visible in Third Person)
  const backBadge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.22), bandMat);
  backBadge.position.set(-0.18, 1.18, 0);
  bodyGroup.add(backBadge);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.07, 12), shoeMat);
  collar.position.set(0, 1.48, 0);
  bodyGroup.add(collar);

  // Pivoted Arms at Shoulder
  const makeArm = (zOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, 1.42, zOffset);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.072, 0.22, 10), jerseyMat);
    sleeve.position.set(0, -0.09, 0);
    pivot.add(sleeve);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.42, 10), skinMat);
    forearm.position.set(0, -0.35, 0);
    forearm.castShadow = true;
    pivot.add(forearm);

    const wristband = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.07, 10), bandMat);
    wristband.position.set(0, -0.5, 0);
    pivot.add(wristband);

    bodyGroup.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-0.34);
  const rightArm = makeArm(0.34);

  // Head + Hair + Headband + Visor Eyes
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 14), skinMat);
  head.position.set(0, 1.69, 0);
  head.castShadow = true;
  bodyGroup.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.222, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hair.position.set(-0.02, 1.72, 0);
  bodyGroup.add(hair);

  const headband = new THREE.Mesh(new THREE.CylinderGeometry(0.224, 0.224, 0.06, 16), bandMat);
  headband.position.set(0, 1.75, 0);
  bodyGroup.add(headband);

  if (showMarker) {
    const marker = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.26, 4),
      new THREE.MeshBasicMaterial({ color: markerColor })
    );
    marker.rotation.x = Math.PI;
    marker.position.set(0, 2.26, 0);
    root.add(marker);
  }

  // 3D Flow Aura Ring under athlete
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.62, 28),
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.set(0, 0.028, 0);
  root.add(auraRing);

  return { root, bodyGroup, leftArm, rightArm, leftLeg, rightLeg, head, auraRing };
}

export function createCourtThemeTexture(
  renderer: THREE.WebGLRenderer,
  theme: ArenaTheme
): THREE.CanvasTexture {
  if (theme === 'hall') {
    return createHardwoodCourtTexture(renderer);
  }

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  if (theme === 'neon') {
    ctx.fillStyle = '#0D1326';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle cyber grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= canvas.width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y <= canvas.height; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Blue half & Red half subtle floor tint
    ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.fillRect(54, 48, canvas.width / 2 - 54, canvas.height - 96);
    ctx.fillStyle = 'rgba(244, 63, 94, 0.08)';
    ctx.fillRect(canvas.width / 2, 48, canvas.width / 2 - 54, canvas.height - 96);

    // Glowing court lines
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 6;
    ctx.strokeRect(54, 48, canvas.width - 108, canvas.height - 96);

    ctx.strokeStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2, 48);
    ctx.lineTo(canvas.width / 2, canvas.height - 48);
    ctx.stroke();

    ctx.strokeStyle = '#A855F7';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2 - 150, 48);
    ctx.lineTo(canvas.width / 2 - 150, canvas.height - 48);
    ctx.moveTo(canvas.width / 2 + 150, 48);
    ctx.lineTo(canvas.width / 2 + 150, canvas.height - 48);
    ctx.stroke();
  } else {
    // Beach sand court
    ctx.fillStyle = '#E0B268';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < 4200; i++) {
      const gx = (i * 73) % canvas.width;
      const gy = (i * 137) % canvas.height;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(120,70,20,0.09)';
      ctx.fillRect(gx, gy, 3, 2);
    }

    // Tape boundary lines (bright coral/white)
    ctx.strokeStyle = '#FFFBEB';
    ctx.lineWidth = 7;
    ctx.strokeRect(54, 48, canvas.width - 108, canvas.height - 96);

    ctx.strokeStyle = '#F97316';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2, 48);
    ctx.lineTo(canvas.width / 2, canvas.height - 48);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

export function createScoreboardTexture(
  leftScore: number,
  rightScore: number,
  theme: ArenaTheme
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  updateScoreboardCanvas(ctx, canvas.width, canvas.height, leftScore, rightScore, theme);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function updateScoreboardCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  leftScore: number,
  rightScore: number,
  theme: ArenaTheme
): void {
  ctx.fillStyle = theme === 'beach' ? '#1E293B' : '#0B111C';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#F97316';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#38BDF8';
  ctx.fillText('TEAM BLAU', 120, 44);
  ctx.fillStyle = '#F87171';
  ctx.fillText('TEAM ROT', w - 120, 44);

  ctx.font = 'bold 68px monospace';
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(String(leftScore), 120, 122);
  ctx.fillText(String(rightScore), w - 120, 122);

  ctx.fillStyle = '#F97316';
  ctx.font = 'bold 54px monospace';
  ctx.fillText(':', w / 2, 118);

  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('VOLLEYBALL LEGENDS 3D', w / 2, 36);
}

export interface StadiumBundle {
  group: THREE.Group;
  crowdMesh: THREE.InstancedMesh;
  crowdBasePositions: Array<{ x: number; y: number; z: number; phase: number }>;
  bleacherMat: THREE.MeshStandardMaterial;
  palmGroup: THREE.Group;
}

export function build3DStadium(): StadiumBundle {
  const group = new THREE.Group();
  const bleacherMat = new THREE.MeshStandardMaterial({ color: 0x172030, roughness: 0.85, metalness: 0.1 });
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.8 });
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff1d6,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  // 3-Sided Bleachers (North + West + East scaled to larger court)
  const crowdBasePositions: Array<{ x: number; y: number; z: number; phase: number }> = [];
  for (let tier = 0; tier < 3; tier++) {
    const tierY = 0.35 + tier * 0.72;
    const northZ = -COURT_HALF_Z - 3.0 - tier * 1.45;
    const northStep = new THREE.Mesh(new THREE.BoxGeometry(31.0, 0.72, 1.45), bleacherMat);
    northStep.position.set(0, tierY, northZ);
    northStep.receiveShadow = true;
    group.add(northStep);

    for (let sx = -13.5; sx <= 13.5; sx += 1.5) {
      crowdBasePositions.push({
        x: sx + (tier % 2 === 0 ? 0.3 : -0.3),
        y: tierY + 0.68,
        z: northZ,
        phase: sx * 0.7 + tier,
      });
    }

    // West & East Endzone Tiers
    [-1, 1].forEach((side) => {
      const endX = side * (COURT_HALF_X + 3.4 + tier * 1.45);
      const endStep = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.72, 17.5), bleacherMat);
      endStep.position.set(endX, tierY, 0);
      endStep.receiveShadow = true;
      group.add(endStep);

      for (let sz = -7.2; sz <= 7.2; sz += 1.6) {
        crowdBasePositions.push({
          x: endX,
          y: tierY + 0.68,
          z: sz + (tier % 2 === 0 ? 0.25 : -0.25),
          phase: sz * 0.9 + side + tier,
        });
      }
    });
  }

  // Instanced 3D Spectator Crowd
  const fanGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.65, 8);
  const fanMat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.05 });
  const crowdMesh = new THREE.InstancedMesh(fanGeo, fanMat, crowdBasePositions.length);
  const dummy = new THREE.Object3D();
  const palette = [0x38bdf8, 0xf87171, 0xf97316, 0xfacc15, 0xe2e8f0, 0x34d399];
  const color = new THREE.Color();

  crowdBasePositions.forEach((pos, idx) => {
    dummy.position.set(pos.x, pos.y, pos.z);
    const scaleY = 0.88 + ((idx * 17) % 24) * 0.01;
    dummy.scale.set(1, scaleY, 1);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(idx, dummy.matrix);
    color.setHex(palette[idx % palette.length]);
    crowdMesh.setColorAt(idx, color);
  });
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();
  group.add(crowdMesh);

  // Overhead 3D Lighting Truss & Spotlights
  [-8.0, 8.0].forEach((lx) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 17.5), trussMat);
    beam.position.set(lx, 8.6, 0);
    group.add(beam);

    [-5.6, 0, 5.6].forEach((lz) => {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 0.8), trussMat);
      pod.position.set(lx, 8.32, lz);
      group.add(pod);

      const bulb = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.65), lampGlowMat);
      bulb.rotation.x = Math.PI / 2;
      bulb.position.set(lx, 8.15, lz);
      group.add(bulb);
    });
  });

  // Referee Stand (Sideline 3D Prop)
  const refTower = new THREE.Group();
  const refLegMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.6 });
  [-0.22, 0.22].forEach((rx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 2.35, 8), refLegMat);
    post.position.set(rx, 1.17, 0);
    refTower.add(post);
  });
  const refPlatform = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.65), bleacherMat);
  refPlatform.position.set(0, 1.65, 0);
  refTower.add(refPlatform);
  refTower.position.set(0, 0, -COURT_HALF_Z - 1.25);
  group.add(refTower);

  // Beach Palm Trees (visible when Beach-Stadion theme is active)
  const palmGroup = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.7, side: THREE.DoubleSide });
  [
    [-14.8, -8.5],
    [14.8, -8.5],
    [-14.8, 8.2],
    [14.8, 8.2],
  ].forEach(([px, pz], idx) => {
    const palm = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 4.8, 8), trunkMat);
    trunk.position.y = 2.4;
    trunk.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.08;
    trunk.castShadow = true;
    palm.add(trunk);

    for (let f = 0; f < 6; f++) {
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.4, 5), leafMat);
      frond.position.set(0, 4.75, 0);
      frond.rotation.z = 1.1;
      frond.rotation.y = (f / 6) * Math.PI * 2;
      palm.add(frond);
    }
    palm.position.set(px, 0, pz);
    palmGroup.add(palm);
  });
  palmGroup.visible = false;
  group.add(palmGroup);

  return { group, crowdMesh, crowdBasePositions, bleacherMat, palmGroup };
}
