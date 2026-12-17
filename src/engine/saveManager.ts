import { PILL_RECIPES } from '../data/worldData';
import {
  Character,
  DAYS_PER_MONTH,
  DEFAULT_MAX_SOCIAL_ENERGY,
  GameState,
} from '../types/game';
import { createPhase2World } from './phase2Engine';
import { createEmptyWatchlist } from './phase3Gossip';
import {
  createPhase4OfficeSystem,
  ensureDepartmentPositions,
  needsOfficeRosterMigration,
  seedInitialNpcOffices,
} from './phase4Offices';
import { createPhase5RomanceSystem, seedInitialRedThreads } from './phase5Romance';
import { createPhase6TribulationSystem, seedInitialTribulations } from './phase6Tribulation';
import { createPhase7GovernanceSystem } from './phase7Governance';
import { createPhase8SocialSystem, seedInitialLetters } from './phase8Social';
import { migrateUnascendedMortalNpcs } from './m24_m31';

export const STORAGE_KEY = 'jiuchongtian_simingbu_save_v2';
export const CORRUPTED_BACKUP_KEY = 'jiuchongtian_simingbu_corrupted_backup';
export const PRE_MIGRATION_BACKUP_KEY = 'jiuchongtian_simingbu_pre_migration_backup';
export const CURRENT_SCHEMA_VERSION = 1;

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * 驗證角色物件至少具備必要識別欄位（非空字串 id 與 name），拒絕空物件 {}。
 */
export function isValidCharacterRecord(value: unknown): value is Record<string, unknown> {
  return (
    isPlainObject(value) &&
    typeof value.id === 'string' &&
    value.id.trim().length > 0 &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0
  );
}

/**
 * 判斷登入後是否可自動以雲端存檔取代本機：
 * 僅當本機原先無存檔且玩家尚未進行任何操作（包含第一月改名、捏臉等）時才可自動套用。
 */
export function shouldAutoAdoptCloudSave(
  hasLocalExistingSave: boolean,
  hasLocalUserChanges: boolean
): boolean {
  return !hasLocalExistingSave && !hasLocalUserChanges;
}

/**
 * 判斷是否允許寫入（自動或手動）至雲端：
 * 統一檢查壞檔鎖、登入帳號、雲端就緒帳號綁定、無未決衝突，以及世界歸屬一致。
 */
export function canAutoUploadToCloud(params: {
  localSaveBlocked: boolean;
  currentUserId: string | null;
  cloudReadyUserId: string | null;
  hasConflict?: boolean;
  worldOwnerUserId?: string | null;
}): boolean {
  if (params.localSaveBlocked) return false;
  if (params.hasConflict) return false;
  if (params.currentUserId === null) return false;
  if (params.cloudReadyUserId !== params.currentUserId) return false;
  if (
    params.worldOwnerUserId !== undefined &&
    params.worldOwnerUserId !== null &&
    params.worldOwnerUserId !== params.currentUserId
  ) {
    return false;
  }
  return true;
}

export interface SaveEnvelope {
  schemaVersion: number;
  savedAt: string;
  ownerUserId?: string | null;
  state: GameState;
}

export type ParseSaveResult =
  | { ok: true; envelope: SaveEnvelope; migratedFromVersion: number | null }
  | { ok: false; error: string };

/**
 * 補齊單一角色於舊版存檔可能缺少的新欄位
 */
function migrateCharacter(raw: Partial<Character>, isPlayer: boolean): Character {
  const gender = raw.gender === 'male' ? 'male' : 'female';
  return {
    id: raw.id ?? (isPlayer ? 'player' : `npc_migrated_${Math.random().toString(36).slice(2, 8)}`),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : isPlayer ? '雲知微' : '無名仙君',
    gender,
    age: typeof raw.age === 'number' ? raw.age : 120,
    maxAge: typeof raw.maxAge === 'number' ? raw.maxAge : 1000,
    title: raw.title ?? (isPlayer ? '姻緣司小仙官' : '散仙'),
    sect: raw.sect ?? '司命閣',
    location: raw.location ?? (isPlayer ? 'residence' : 'siming'),
    immortalStatus: raw.immortalStatus ?? '在位仙官',
    tribulationCount: typeof raw.tribulationCount === 'number' ? raw.tribulationCount : 0,
    origin: raw.origin ?? '來歷成謎，尚未記載於司命簿。',
    appearanceDesc: raw.appearanceDesc ?? '仙姿清雅，氣度不凡。',
    lifeHistory: Array.isArray(raw.lifeHistory) ? raw.lifeHistory : [],
    realm: raw.realm ?? { name: '散仙境', level: 1, exp: 0, maxExp: 125 },
    spiritRoot: raw.spiritRoot ?? { type: '雙靈根', elements: ['木', '水'], bonus: 1.4 },
    traits: Array.isArray(raw.traits) && raw.traits.length > 0 ? raw.traits : ['溫潤'],
    charm: typeof raw.charm === 'number' ? raw.charm : 70,
    alchemy: typeof raw.alchemy === 'number' ? raw.alchemy : 20,
    mood: typeof raw.mood === 'number' ? raw.mood : 80,
    avatar: raw.avatar ?? {
      faceShape: 0,
      skinColor: '#fce7d6',
      hairStyle: 0,
      hairColor: '#1f1c1d',
      eyeShape: 0,
      eyeColor: '#2b211e',
      browShape: 0,
      noseShape: 0,
      mouthShape: 0,
      lipColor: '#d47b7b',
      robeColor: '#3b5e54',
      robeAccent: '#e6d2aa',
      accessory: 0,
    },
    bio: raw.bio ?? '',
    relations: raw.relations && typeof raw.relations === 'object' ? raw.relations : {},
  };
}

/**
 * 淨化 GameState：
 * 依 Q20 與 P0-4 安全規範，強制清除任何殘留的外部 AI API Key 與端點設定，
 * 避免私密金鑰被持久化至本機 localStorage 或 Supabase 雲端資料庫。
 */
export function sanitizeGameState(state: GameState): GameState {
  const safeYear = typeof state.year === 'number' && state.year >= 1 ? Math.floor(state.year) : 1;
  const safeMonth = typeof state.month === 'number' && state.month >= 1 ? Math.floor(state.month) : 1;
  const elapsedCelestialMonths = Math.max(1, (safeYear - 1) * 12 + safeMonth);

  const worldV2 =
    state.worldV2 ??
    (() => {
      const w = createPhase2World(20261216, { coreCount: 30, generalCount: 70 });
      w.celestialMonth = elapsedCelestialMonths;
      w.mortalYearsElapsed = Math.max(0, elapsedCelestialMonths - 1);
      return w;
    })();

  const officeSystem = ensureDepartmentPositions(
    state.officeSystem
      ? (JSON.parse(JSON.stringify(state.officeSystem)) as NonNullable<GameState['officeSystem']>)
      : createPhase4OfficeSystem()
  );
  if (officeSystem.npcSeeded !== true) {
    seedInitialNpcOffices(officeSystem, worldV2);
  }

  const romanceSystem =
    state.romanceSystem ??
    (() => {
      const r = createPhase5RomanceSystem();
      seedInitialRedThreads(r, worldV2);
      return r;
    })();

  const tribulationSystem =
    state.tribulationSystem ??
    (() => {
      const t = createPhase6TribulationSystem();
      seedInitialTribulations(t, worldV2);
      return t;
    })();

  const initialStones = typeof state.spiritStones === 'number' ? state.spiritStones : 120;
  const governanceSystem = state.governanceSystem ?? createPhase7GovernanceSystem(initialStones);
  const socialSystem =
    state.socialSystem ??
    (() => {
      const s = createPhase8SocialSystem();
      seedInitialLetters(s, worldV2);
      return s;
    })();
  const maxSocialEnergy =
    typeof state.maxSocialEnergy === 'number' && state.maxSocialEnergy > 0
      ? state.maxSocialEnergy
      : DEFAULT_MAX_SOCIAL_ENERGY;
  const socialEnergy =
    typeof state.socialEnergy === 'number'
      ? Math.max(0, Math.min(maxSocialEnergy, state.socialEnergy))
      : maxSocialEnergy;
  const day =
    typeof state.day === 'number' && state.day >= 1 && state.day <= DAYS_PER_MONTH
      ? state.day
      : 1;

  // M01–M02 保守遷移：缺 knownLifeIds 時僅納入已關注或已有互動紀錄者，不將所有陌生人一次標為已認識
  const watchlist = state.watchlist ?? createEmptyWatchlist();
  const knownLifeIds: string[] = Array.isArray(state.knownLifeIds)
    ? state.knownLifeIds
    : Array.from(
        new Set([
          ...watchlist.lifeIds,
          ...state.npcs
            .filter((n) => {
              const rel = state.player.relations?.[n.id];
              return Boolean(rel && (rel.label !== '陌生' || rel.affection > 0 || rel.memory.length > 0));
            })
            .map((n) => n.id),
        ])
      );

  const normalized: GameState = {
    ...state,
    day,
    socialEnergy,
    maxSocialEnergy,
    knownLifeIds,
    pendingAction: state.pendingAction ?? null,
    gifts: state.gifts && typeof state.gifts === 'object' ? state.gifts : {},
    wardrobe: state.wardrobe && typeof state.wardrobe === 'object' ? state.wardrobe : {},
    herbs: state.herbs && typeof state.herbs === 'object' ? state.herbs : {},
    pills: state.pills && typeof state.pills === 'object' ? state.pills : {},
    unlockedRecipes: Array.isArray(state.unlockedRecipes)
      ? state.unlockedRecipes
      : PILL_RECIPES.map((r) => r.id),
    plots: Array.isArray(state.plots) ? state.plots : [],
    missions: Array.isArray(state.missions) ? state.missions : [],
    chronicle: Array.isArray(state.chronicle) ? state.chronicle : [],
    pendingEvent: state.pendingEvent ?? null,
    worldV2,
    watchlist,
    officeSystem,
    romanceSystem,
    tribulationSystem,
    governanceSystem,
    socialSystem,
    // 舊檔缺少 onboardingDone 時預設為 true，絕不強制重開引導
    onboardingDone: typeof state.onboardingDone === 'boolean' ? state.onboardingDone : true,
    pendingPromotion: state.pendingPromotion ?? null,
    aiSettings: {
      enabled: false,
      provider: 'local',
      endpoint: '',
      apiKey: '',
      model: '',
    },
  };
  // M29：安全修正舊檔中誤標為在位仙官之未飛升凡間修士（不重置 ID、關係與履歷）
  migrateUnascendedMortalNpcs(normalized);
  return normalized;
}

/**
 * 解析、驗證並遷移存檔（支援 v0 裸 GameState 與 v1 SaveEnvelope）
 */
export function parseAndMigrateSave(rawInput: string | unknown): ParseSaveResult {
  try {
    const parsed = typeof rawInput === 'string' ? JSON.parse(rawInput) : rawInput;
    if (!isPlainObject(parsed)) {
      return { ok: false, error: '存檔格式無效（非物件）。' };
    }

    const record = parsed;
    let sourceVersion = 0;
    let rawState: Record<string, unknown>;
    let savedAt = new Date().toISOString();
    let ownerUserId: string | null = null;

    if (typeof record.schemaVersion === 'number' && isPlainObject(record.state)) {
      sourceVersion = record.schemaVersion;
      rawState = record.state;
      if (typeof record.savedAt === 'string') savedAt = record.savedAt;
      if (typeof record.ownerUserId === 'string' && record.ownerUserId.trim().length > 0) {
        ownerUserId = record.ownerUserId;
      }
    } else {
      // v0 舊格式：直接儲存 GameState
      rawState = record;
    }

    if (sourceVersion > CURRENT_SCHEMA_VERSION) {
      return {
        ok: false,
        error: `存檔版本（v${sourceVersion}）高於目前遊戲支援版本（v${CURRENT_SCHEMA_VERSION}）。`,
      };
    }

    if (
      !isValidCharacterRecord(rawState.player) ||
      !Array.isArray(rawState.npcs) ||
      rawState.npcs.some((n) => !isValidCharacterRecord(n))
    ) {
      return { ok: false, error: '存檔缺少必要角色資料（player 或 npcs 損毀或為空物件）。' };
    }

    const migratedPlayer = migrateCharacter(rawState.player as Partial<Character>, true);
    const migratedNpcs = (rawState.npcs as Partial<Character>[]).map((n) => migrateCharacter(n, false));

    // 先在淨化／補齊前偵測是否缺少整合欄位或為舊版編制，避免被 in-place 補齊掩蓋
    const missingUnifiedFields =
      rawState.day === undefined ||
      rawState.socialEnergy === undefined ||
      rawState.knownLifeIds === undefined ||
      rawState.worldV2 === undefined ||
      rawState.watchlist === undefined ||
      rawState.officeSystem === undefined ||
      rawState.romanceSystem === undefined ||
      rawState.tribulationSystem === undefined ||
      rawState.governanceSystem === undefined ||
      rawState.socialSystem === undefined ||
      rawState.onboardingDone === undefined ||
      rawState.pendingPromotion === undefined ||
      needsOfficeRosterMigration(rawState.officeSystem as GameState['officeSystem']);
    const isMigrated = sourceVersion < CURRENT_SCHEMA_VERSION || missingUnifiedFields;

    const merged: GameState = sanitizeGameState({
      ...(rawState as unknown as GameState),
      year: typeof rawState.year === 'number' ? rawState.year : 1,
      month: typeof rawState.month === 'number' ? rawState.month : 1,
      actionPoints: typeof rawState.actionPoints === 'number' ? rawState.actionPoints : 3,
      maxActionPoints: typeof rawState.maxActionPoints === 'number' ? rawState.maxActionPoints : 3,
      spiritStones: typeof rawState.spiritStones === 'number' ? rawState.spiritStones : 100,
      player: migratedPlayer,
      npcs: migratedNpcs,
    });

    return {
      ok: true,
      envelope: {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        savedAt,
        ownerUserId,
        state: merged,
      },
      migratedFromVersion: isMigrated ? sourceVersion : null,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `JSON 解析失敗：${err.message}` : '存檔解析失敗。',
    };
  }
}

export function createSaveEnvelope(
  state: GameState,
  ownerUserId: string | null = null
): SaveEnvelope {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    savedAt: new Date().toISOString(),
    ownerUserId,
    state: sanitizeGameState(state),
  };
}

/**
 * 讀取本機存檔；若遇壞檔則自動備份原始字串，絕不靜默覆寫
 */
export function loadLocalSave():
  | { status: 'empty' }
  | { status: 'ok'; state: GameState; savedAt: string; ownerUserId: string | null; migratedFrom: number | null }
  | { status: 'corrupted'; error: string; backupKey: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { status: 'empty' };

    const result = parseAndMigrateSave(raw);
    if (!result.ok) {
      localStorage.setItem(CORRUPTED_BACKUP_KEY, raw);
      return { status: 'corrupted', error: result.error, backupKey: CORRUPTED_BACKUP_KEY };
    }

    if (result.migratedFromVersion !== null) {
      // 遷移前保留原檔備份
      localStorage.setItem(PRE_MIGRATION_BACKUP_KEY, raw);
    }

    return {
      status: 'ok',
      state: result.envelope.state,
      savedAt: result.envelope.savedAt,
      ownerUserId: result.envelope.ownerUserId ?? null,
      migratedFrom: result.migratedFromVersion,
    };
  } catch (err) {
    return {
      status: 'corrupted',
      error: err instanceof Error ? err.message : '無法存取本機存檔。',
      backupKey: CORRUPTED_BACKUP_KEY,
    };
  }
}

export function validateSaveState(state: GameState): { ok: true } | { ok: false; error: string } {
  if (!isValidCharacterRecord(state.player)) {
    return { ok: false, error: '主角資料無效（道號不可為空白）。' };
  }
  if (!Array.isArray(state.npcs) || state.npcs.some((n) => !isValidCharacterRecord(n))) {
    return { ok: false, error: 'NPC 名冊資料無效。' };
  }
  return { ok: true };
}

export function persistLocalSave(state: GameState, ownerUserId: string | null = null): boolean {
  try {
    const check = validateSaveState(state);
    if (!check.ok) return false;
    const envelope = createSaveEnvelope(state, ownerUserId);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope));
    return true;
  } catch {
    return false;
  }
}

export function getSaveSummary(state: GameState): string {
  return `${state.player.name}｜天元 ${state.year} 年 ${state.month} 月｜${state.player.realm.name}${state.player.realm.level}層｜仙晶 ${state.spiritStones}｜人物 ${state.npcs.length} 位`;
}
