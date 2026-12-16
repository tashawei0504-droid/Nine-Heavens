import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PILL_RECIPES } from '../data/worldData';
import {
  canAutoUploadToCloud,
  CORRUPTED_BACKUP_KEY,
  createSaveEnvelope,
  isPlainObject,
  loadLocalSave,
  parseAndMigrateSave,
  persistLocalSave,
  PRE_MIGRATION_BACKUP_KEY,
  shouldAutoAdoptCloudSave,
  STORAGE_KEY,
} from './saveManager';
import { createInitialGameState } from './simulation';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('Phase 0 存檔回歸驗收（已套用 4 項最小修正）', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('[修復 1] 第一月改名／捏臉（hasLocalUserChanges = true）或本機已有舊檔時，絕不自動以雲端覆寫本機', () => {
    // 僅當本機原為空且未經玩家改動，才可自動套用雲端
    expect(shouldAutoAdoptCloudSave(false, false)).toBe(true);
    // 第一月玩家已改名或捏臉 -> 必須進入衝突選擇
    expect(shouldAutoAdoptCloudSave(false, true)).toBe(false);
    // 本機原本就載入舊檔 -> 必須進入衝突選擇
    expect(shouldAutoAdoptCloudSave(true, false)).toBe(false);
  });

  it('[修復 2] 壞檔鎖定時保留原始壞檔，且禁止自動上傳空白新局至雲端', () => {
    const rawCorrupted = '{"player": "BROKEN_NOT_OBJECT"';
    localStorage.setItem(STORAGE_KEY, rawCorrupted);

    const loaded = loadLocalSave();
    expect(loaded.status).toBe('corrupted');
    expect(localStorage.getItem(CORRUPTED_BACKUP_KEY)).toBe(rawCorrupted);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(rawCorrupted);

    expect(
      canAutoUploadToCloud({
        localSaveBlocked: true,
        currentUserId: 'user-A',
        cloudReadyUserId: 'user-A',
      })
    ).toBe(false);
  });

  it('[修復 3] 帳號切換時以 cloudReadyUserId 綁定帳號，跨帳號絕對禁止自動寫入', () => {
    // A 帳號就緒但目前登入者已切為 B -> 禁止上傳
    expect(
      canAutoUploadToCloud({
        localSaveBlocked: false,
        currentUserId: 'user-B',
        cloudReadyUserId: 'user-A',
      })
    ).toBe(false);

    // 尚未就緒（null）-> 禁止上傳
    expect(
      canAutoUploadToCloud({
        localSaveBlocked: false,
        currentUserId: 'user-B',
        cloudReadyUserId: null,
      })
    ).toBe(false);

    // 同一帳號且未鎖定 -> 允許上傳
    expect(
      canAutoUploadToCloud({
        localSaveBlocked: false,
        currentUserId: 'user-B',
        cloudReadyUserId: 'user-B',
      })
    ).toBe(true);
  });

  it('[修復 4a] v0 → v1 遷移自動補齊 unlockedRecipes 預設丹方，並支援 JSON 往返', () => {
    const legacyV0 = {
      year: 2,
      month: 5,
      spiritStones: 300,
      player: { id: 'player', name: '舊檔女仙', gender: 'female' },
      npcs: [{ id: 'npc_1', name: '舊檔仙君', gender: 'male' }],
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacyV0));
    const loaded = loadLocalSave();
    expect(loaded.status).toBe('ok');
    expect(localStorage.getItem(PRE_MIGRATION_BACKUP_KEY)).toBe(JSON.stringify(legacyV0));

    if (loaded.status === 'ok') {
      expect(loaded.migratedFrom).toBe(0);
      expect(loaded.state.unlockedRecipes).toEqual(PILL_RECIPES.map((r) => r.id));

      expect(persistLocalSave(loaded.state)).toBe(true);
      const reloaded = loadLocalSave();
      expect(reloaded.status).toBe('ok');
      if (reloaded.status === 'ok') {
        expect(reloaded.migratedFrom).toBeNull();
        expect(reloaded.state.player.name).toBe('舊檔女仙');
      }
    }
  });

  it('[修復 4b] isPlainObject 嚴格拒絕陣列 player、null 或非物件 npc 元素與異常 JSON', () => {
    expect(isPlainObject({})).toBe(true);
    expect(isPlainObject([])).toBe(false);
    expect(isPlainObject(null)).toBe(false);

    expect(
      parseAndMigrateSave(
        JSON.stringify({
          player: [],
          npcs: [],
        })
      ).ok
    ).toBe(false);

    expect(
      parseAndMigrateSave(
        JSON.stringify({
          player: { id: 'player', name: '甲' },
          npcs: [null],
        })
      ).ok
    ).toBe(false);

    expect(
      parseAndMigrateSave(
        JSON.stringify({
          player: { id: 'player', name: '甲' },
          npcs: [['not-an-object']],
        })
      ).ok
    ).toBe(false);

    expect(
      parseAndMigrateSave(
        JSON.stringify({
          player: {},
          npcs: [],
        })
      ).ok
    ).toBe(false);

    expect(
      parseAndMigrateSave(
        JSON.stringify({
          player: { id: 'player', name: '甲' },
          npcs: [{}],
        })
      ).ok
    ).toBe(false);

    // 合法空陣列 unlockedRecipes: [] 應原樣保留，不可被覆寫成全部解鎖
    const validEmptyRecipes = createSaveEnvelope(createInitialGameState('空丹方測試'));
    validEmptyRecipes.state.unlockedRecipes = [];
    const parsedEmpty = parseAndMigrateSave(JSON.stringify(validEmptyRecipes));
    expect(parsedEmpty.ok).toBe(true);
    if (parsedEmpty.ok) {
      expect(parsedEmpty.envelope.state.unlockedRecipes).toEqual([]);
    }

    expect(parseAndMigrateSave('null').ok).toBe(false);
    expect(parseAndMigrateSave('"hello"').ok).toBe(false);
  });

  it('[驗證] 正常存檔封裝與衝突選擇摘要相容性', () => {
    const localState = createInitialGameState('本機仙官');
    const envelope = createSaveEnvelope(localState);
    expect(envelope.schemaVersion).toBe(1);
    expect(envelope.state.unlockedRecipes).toEqual(PILL_RECIPES.map((r) => r.id));
  });
});
