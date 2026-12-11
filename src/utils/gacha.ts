import { PlayerStyle, StyleConfig, STYLES } from '../games/volleyball3dAssets';

const GACHA_STORAGE_KEY = 'vl3d_gacha_profile_v2';
const ADMIN_GIFTS_KEY = 'vl3d_admin_gifts_v1';

export const STANDARD_SPIN_COST = 100;
export const MULTI_SPIN_COST = 450;
export const MEGA_SPIN_COST = 850;
export const PITY_THRESHOLD = 10;

export type GachaBannerId = 'all' | 'attack' | 'defense';

export interface GachaBannerConfig {
  id: GachaBannerId;
  name: string;
  tag: string;
  desc: string;
  accent: string;
  featured: PlayerStyle[];
}

export const GACHA_BANNERS: GachaBannerConfig[] = [
  {
    id: 'all',
    name: 'Standard-Pool',
    tag: '14 Styles',
    desc: 'Alle 14 Styles mit regulären Raten',
    accent: '#A855F7',
    featured: [],
  },
  {
    id: 'attack',
    name: 'Angriff & Meteor',
    tag: 'Rate-Up!',
    desc: '+85% Chance auf Angreifer, Gravity, Timeskip & Sanu/Void',
    accent: '#F97316',
    featured: ['phantom', 'gravity', 'timeskip', 'twins', 'godspeed', 'chronos'],
  },
  {
    id: 'defense',
    name: 'Abwehr & Spielmacher',
    tag: 'Rate-Up!',
    desc: '+85% Chance auf Blocker, Setter, Guardian, Mirage & Hydra',
    accent: '#10B981',
    featured: ['blocker', 'setter', 'guardian', 'mirage', 'hydra', 'chronos'],
  },
];

export type StyleSlots = [PlayerStyle | null, PlayerStyle | null];

export interface GachaProfile {
  coins: number;
  luckySpins: number;
  slots: StyleSlots;
  activeSlot: 0 | 1;
  mastery: Record<string, number>;
  pityCount: number;
  totalSpins: number;
  redeemedCodes: string[];
}

export interface GachaPullResult {
  style: StyleConfig;
  wasInSlot: boolean;
  duplicateCoins: number;
  newMastery: number;
  triggeredPity: boolean;
}

export interface AdminGiftEntry {
  code: string;
  type: 'lucky' | 'normal';
  amount: number;
  recipient: string;
  createdAt: string;
}

const DEFAULT_PROFILE: GachaProfile = {
  coins: 300,
  luckySpins: 0,
  slots: ['spiker', null],
  activeSlot: 0,
  mastery: { spiker: 0 },
  pityCount: 0,
  totalSpins: 0,
  redeemedCodes: [],
};

function cloneDefaultProfile(): GachaProfile {
  return {
    ...DEFAULT_PROFILE,
    slots: ['spiker', null],
    mastery: { spiker: 0 },
    redeemedCodes: [],
  };
}

export function loadGachaProfile(): GachaProfile {
  try {
    const raw = localStorage.getItem(GACHA_STORAGE_KEY) || localStorage.getItem('vl3d_gacha_profile_v1');
    if (!raw) return cloneDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<GachaProfile> & { unlocked?: PlayerStyle[]; equipped?: PlayerStyle };

    let slots: StyleSlots = ['spiker', null];
    if (Array.isArray(parsed.slots) && parsed.slots.length === 2) {
      const s0 = parsed.slots[0] && parsed.slots[0] in STYLES ? parsed.slots[0] : null;
      const s1 = parsed.slots[1] && parsed.slots[1] in STYLES ? parsed.slots[1] : null;
      slots = [s0 ?? 'spiker', s1];
    } else if (parsed.equipped && parsed.equipped in STYLES) {
      const second = Array.isArray(parsed.unlocked)
        ? parsed.unlocked.find((id) => id !== parsed.equipped && id in STYLES) ?? null
        : null;
      slots = [parsed.equipped, second];
    }

    let activeSlot: 0 | 1 = parsed.activeSlot === 1 ? 1 : 0;
    if (!slots[activeSlot]) activeSlot = slots[0] ? 0 : 1;
    if (!slots[0] && !slots[1]) {
      slots = ['spiker', null];
      activeSlot = 0;
    }

    return {
      coins: typeof parsed.coins === 'number' && parsed.coins >= 0 ? Math.floor(parsed.coins) : DEFAULT_PROFILE.coins,
      luckySpins:
        typeof parsed.luckySpins === 'number' && parsed.luckySpins >= 0 ? Math.floor(parsed.luckySpins) : 0,
      slots,
      activeSlot,
      mastery: parsed.mastery && typeof parsed.mastery === 'object' ? parsed.mastery : { spiker: 0 },
      pityCount: typeof parsed.pityCount === 'number' ? Math.max(0, Math.floor(parsed.pityCount)) : 0,
      totalSpins: typeof parsed.totalSpins === 'number' ? Math.max(0, Math.floor(parsed.totalSpins)) : 0,
      redeemedCodes: Array.isArray(parsed.redeemedCodes) ? parsed.redeemedCodes : [],
    };
  } catch {
    return cloneDefaultProfile();
  }
}

export function saveGachaProfile(profile: GachaProfile): GachaProfile {
  try {
    localStorage.setItem(GACHA_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
  return profile;
}

export function getEquippedStyleFromProfile(profile: GachaProfile): PlayerStyle {
  return profile.slots[profile.activeSlot] ?? profile.slots[0] ?? profile.slots[1] ?? 'spiker';
}

export function selectActiveSlot(profile: GachaProfile, slotIndex: 0 | 1): GachaProfile {
  if (!profile.slots[slotIndex]) return profile;
  return saveGachaProfile({
    ...profile,
    activeSlot: slotIndex,
  });
}

export function assignStyleToSlot(
  profile: GachaProfile,
  styleId: PlayerStyle,
  slotIndex: 0 | 1
): GachaProfile {
  const nextSlots: StyleSlots = [profile.slots[0], profile.slots[1]];
  nextSlots[slotIndex] = styleId;
  return saveGachaProfile({
    ...profile,
    slots: nextSlots,
    activeSlot: slotIndex,
  });
}

function getDuplicateRefund(style: StyleConfig): number {
  switch (style.rarity) {
    case 'secret':
      return 240;
    case 'mythic':
      return 150;
    case 'epic':
      return 90;
    case 'rare':
      return 60;
    default:
      return 35;
  }
}

function rollWeightedStyle(
  luckyMode: boolean,
  forceEpicPlus: boolean,
  bannerId: GachaBannerId = 'all'
): StyleConfig {
  const banner = GACHA_BANNERS.find((b) => b.id === bannerId);
  const featuredSet = new Set(banner?.featured ?? []);

  const pool = Object.values(STYLES).filter((s) => {
    if (forceEpicPlus) return s.rarity === 'epic' || s.rarity === 'mythic' || s.rarity === 'secret';
    if (luckyMode) return s.rarity !== 'common';
    return true;
  });

  const weights = pool.map((s) => {
    let baseWeight = s.dropChancePct;
    if (luckyMode && !forceEpicPlus) {
      if (s.rarity === 'secret') baseWeight = 7;
      else if (s.rarity === 'mythic') baseWeight = 18;
      else if (s.rarity === 'epic') baseWeight = 34;
      else baseWeight = 18;
    }
    if (featuredSet.has(s.id)) {
      baseWeight *= 1.85;
    }
    return baseWeight;
  });

  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  let r = Math.random() * totalWeight;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

export function getNormalSpinCost(count: number): number {
  if (count === 10) return MEGA_SPIN_COST;
  if (count === 5) return MULTI_SPIN_COST;
  return STANDARD_SPIN_COST * count;
}

export function performGachaRoll(
  profile: GachaProfile,
  count: number,
  luckyMode = false,
  targetSlot: 0 | 1 = profile.activeSlot,
  bannerId: GachaBannerId = 'all'
): { nextProfile: GachaProfile; results: GachaPullResult[]; error?: string } {
  let coins = profile.coins;
  let luckySpins = profile.luckySpins;

  if (luckyMode) {
    if (luckySpins < count) {
      return {
        nextProfile: profile,
        results: [],
        error: 'Keine Lucky Spins! Lucky Spins gibt es nur durch einen Admin.',
      };
    }
    luckySpins -= count;
  } else {
    const cost = getNormalSpinCost(count);
    if (coins < cost) {
      return { nextProfile: profile, results: [], error: 'Nicht genug Münzen!' };
    }
    coins -= cost;
  }

  const nextSlots: StyleSlots = [profile.slots[0], profile.slots[1]];
  const mastery = { ...profile.mastery };
  let pityCount = profile.pityCount;
  let totalSpins = profile.totalSpins;
  const results: GachaPullResult[] = [];

  for (let i = 0; i < count; i++) {
    pityCount += 1;
    totalSpins += 1;
    const triggeredPity = pityCount >= PITY_THRESHOLD;
    const rolled = rollWeightedStyle(luckyMode, triggeredPity, bannerId);

    if (rolled.rarity === 'epic' || rolled.rarity === 'mythic' || rolled.rarity === 'secret') {
      pityCount = 0;
    }

    const wasInSlot = nextSlots[0] === rolled.id || nextSlots[1] === rolled.id;
    let duplicateCoins = 0;
    if (wasInSlot) {
      duplicateCoins = getDuplicateRefund(rolled);
      coins += duplicateCoins;
      mastery[rolled.id] = Math.min(5, (mastery[rolled.id] ?? 0) + 1);
    } else if (!(rolled.id in mastery)) {
      mastery[rolled.id] = 0;
    }

    results.push({
      style: rolled,
      wasInSlot,
      duplicateCoins,
      newMastery: mastery[rolled.id] ?? 0,
      triggeredPity,
    });
  }

  // Place best rolled style automatically into targetSlot (so you always roll into one of your 2 usable slots!)
  const bestPulled = results.reduce((best, cur) =>
    cur.style.dropChancePct < best.style.dropChancePct ? cur : best
  );
  nextSlots[targetSlot] = bestPulled.style.id;

  const nextProfile = saveGachaProfile({
    coins,
    luckySpins,
    slots: nextSlots,
    activeSlot: targetSlot,
    mastery,
    pityCount,
    totalSpins,
    redeemedCodes: profile.redeemedCodes,
  });

  return { nextProfile, results };
}

export function addGachaCoins(profile: GachaProfile, amount: number): GachaProfile {
  return saveGachaProfile({
    ...profile,
    coins: Math.max(0, profile.coins + Math.floor(amount)),
  });
}

export function addAdminLuckySpins(profile: GachaProfile, amount: number): GachaProfile {
  return saveGachaProfile({
    ...profile,
    luckySpins: Math.max(0, profile.luckySpins + Math.floor(amount)),
  });
}

export function verifyAdminCode(input: string): boolean {
  return input.trim() === '020614';
}

function computeGiftSignature(typeChar: 'L' | 'N', amount: number, salt: string): string {
  const payload = `${typeChar}-${amount}-${salt}-VL3D2026`;
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(4, '0').slice(0, 4);
}

export function loadAdminGiftHistory(): AdminGiftEntry[] {
  try {
    const raw = localStorage.getItem(ADMIN_GIFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AdminGiftEntry[]) : [];
  } catch {
    return [];
  }
}

export function createAdminGiftCode(
  type: 'lucky' | 'normal',
  amount: number,
  recipient = 'Freund'
): { entry: AdminGiftEntry; history: AdminGiftEntry[] } {
  const safeAmt = Math.max(1, Math.min(99, Math.floor(amount)));
  const typeChar: 'L' | 'N' = type === 'lucky' ? 'L' : 'N';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let salt = '';
  for (let i = 0; i < 3; i++) {
    salt += chars[Math.floor(Math.random() * chars.length)];
  }
  const sig = computeGiftSignature(typeChar, safeAmt, salt);
  const code = `VL-${typeChar}${safeAmt}-${salt}-${sig}`;

  const entry: AdminGiftEntry = {
    code,
    type,
    amount: safeAmt,
    recipient: recipient.trim() || 'Spieler',
    createdAt: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
  };

  const prev = loadAdminGiftHistory();
  const history = [entry, ...prev].slice(0, 8);
  try {
    localStorage.setItem(ADMIN_GIFTS_KEY, JSON.stringify(history));
  } catch {
    // ignore storage errors
  }
  return { entry, history };
}

export function redeemGiftCode(
  profile: GachaProfile,
  rawInput: string
): { nextProfile: GachaProfile; message?: string; error?: string } {
  const code = rawInput.trim().toUpperCase();
  if (!code) {
    return { nextProfile: profile, error: 'Bitte Geschenk-Code eingeben.' };
  }
  if (profile.redeemedCodes.includes(code)) {
    return { nextProfile: profile, error: 'Dieser Geschenk-Code wurde bereits eingelöst!' };
  }

  const match = /^VL-(L|N)(\d{1,2})-([A-Z0-9]{3})-([A-Z0-9]{4})$/.exec(code);
  if (!match) {
    return { nextProfile: profile, error: 'Ungültiges Code-Format.' };
  }

  const typeChar = match[1] as 'L' | 'N';
  const amount = Number(match[2]);
  const salt = match[3];
  const sig = match[4];

  if (computeGiftSignature(typeChar, amount, salt) !== sig || amount < 1) {
    return { nextProfile: profile, error: 'Geschenk-Code ist ungültig.' };
  }

  const nextProfile = saveGachaProfile({
    ...profile,
    luckySpins: typeChar === 'L' ? profile.luckySpins + amount : profile.luckySpins,
    coins: typeChar === 'N' ? profile.coins + amount * STANDARD_SPIN_COST : profile.coins,
    redeemedCodes: [...profile.redeemedCodes, code],
  });

  const message =
    typeChar === 'L'
      ? `+${amount} Lucky Spin${amount > 1 ? 's' : ''} erhalten!`
      : `+${amount} Normal-Spin${amount > 1 ? 's' : ''} (${amount * STANDARD_SPIN_COST} Münzen) erhalten!`;

  return { nextProfile, message };
}

export function getEffectiveStyleConfig(styleId: PlayerStyle, masteryLevel = 0): StyleConfig {
  const base = STYLES[styleId] ?? STYLES.spiker;
  const mult = 1 + Math.min(5, Math.max(0, masteryLevel)) * 0.02;
  return {
    ...base,
    speed: Number((base.speed * mult).toFixed(2)),
    jumpVel: Number((base.jumpVel * (1 + (mult - 1) * 0.5)).toFixed(2)),
    spikePower: Number((base.spikePower * mult).toFixed(2)),
    diveDist: Number((base.diveDist * mult).toFixed(2)),
    flowGain: Number((base.flowGain * mult).toFixed(2)),
  };
}
