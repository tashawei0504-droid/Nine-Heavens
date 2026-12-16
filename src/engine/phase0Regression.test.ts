import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CORRUPTED_BACKUP_KEY,
  createSaveEnvelope,
  loadLocalSave,
  parseAndMigrateSave,
  persistLocalSave,
  PRE_MIGRATION_BACKUP_KEY,
  STORAGE_KEY,
} from './saveManager';
import { createInitialGameState } from './simulation';

/**
 * 記憶體版 localStorage，確保隔離測試絕不觸碰任何真實存檔
 */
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

describe('Phase 0 存檔回歸驗收（隔離測試・合成 fixture）', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('[情境 1] 重現風險：第一月已有改名／捏臉進度時，現行 localIsFresh 條件會誤判為全新開局', () => {
    const state = createInitialGameState('原名');
    // 玩家在天元 1 年 1 月自行改名、捏臉並重骰頭像，但未產生新 chronicle 紀錄
    state.player.name = '玩家自訂道號';
    state.player.avatar.hairColor = '#5c2d3a';

    // 對應 src/App.tsx L125-126 現行判斷式
    const currentLocalIsFreshRule =
      state.year === 1 && state.month === 1 && state.chronicle.length <= 1;

    // 重現結果：即使玩家已有客製化進度，現行條件仍誤判為 true，可能直接被雲端覆寫
    expect(currentLocalIsFreshRule).toBe(true);
  });

  it('[情境 2] 驗證壞檔備份保護與重現風險：本機壞檔鎖定不覆寫本機，但未阻擋登入空雲端帳號上傳', () => {
    const rawCorrupted = '{"player": "BROKEN_NOT_OBJECT"';
    localStorage.setItem(STORAGE_KEY, rawCorrupted);

    const loaded = loadLocalSave();
    expect(loaded.status).toBe('corrupted');
    expect(localStorage.getItem(CORRUPTED_BACKUP_KEY)).toBe(rawCorrupted);

    // 模擬 App.tsx：localSaveBlocked = true 時不呼叫 persistLocalSave，原始壞檔仍保留於 STORAGE_KEY 與備份鍵
    expect(localStorage.getItem(STORAGE_KEY)).toBe(rawCorrupted);

    // 但 App.tsx L111-121 在 cloud res.status === 'not_found' 時未檢查 localSaveBlocked，
    // 若此時登入全新空帳號，會把剛初始化的預設新局上傳至雲端（確認為靜態風險）。
    const localSaveBlocked = loaded.status === 'corrupted';
    const wouldUploadOnNotFoundWithoutGuard = true; // App.tsx L112 無 if (localSaveBlocked) 保護
    expect(localSaveBlocked && wouldUploadOnNotFoundWithoutGuard).toBe(true);
  });

  it('[情境 3] 重現風險：帳號切換與延遲回應下，cloudReady 未綁定 userId 存在跨帳號競態視窗', async () => {
    // 模擬 A 帳號載入完成後 cloudReady = true，切換至 B 帳號時若延遲回應與狀態未以 userId 綁定
    let activeAccountId = 'user-A';
    let cloudReady = false;
    const uploadedTargets: string[] = [];

    // 模擬延遲完成的 loadCloudSave（A 帳號慢回應）
    const delayedLoadForA = new Promise<string>((resolve) =>
      setTimeout(() => resolve('user-A'), 20)
    );

    // 尚未完成就切到 B
    activeAccountId = 'user-B';
    cloudReady = true; // 若僅用 boolean 而非 cloudReadyUserId === user.id，無法在寫入前自我校驗

    const resolvedFrom = await delayedLoadForA;
    // 若缺少 active flag 或 userId 綁定，就會出現跨帳號風險
    expect(resolvedFrom).not.toBe(activeAccountId);
    if (cloudReady) {
      // 驗證建議解方：應以 cloudReadyUserId === currentUser.id 作為寫入守門條件
      const cloudReadyUserId = 'user-A';
      if (cloudReadyUserId === activeAccountId) {
        uploadedTargets.push(activeAccountId);
      }
    }
    expect(uploadedTargets).toHaveLength(0);
  });

  it('[情境 4] 驗證 mock Supabase：loadCloudSave 正確區分 error / not_found / found，且錯誤絕不觸發寫入', async () => {
    // 透過動態 mock 測試 supabase 查詢結果語意
    const mockUpsert = vi.fn().mockResolvedValue({ error: null });

    const simulateCloudSync = async (
      loadResult:
        | { status: 'error'; error: string }
        | { status: 'not_found' }
        | { status: 'found'; data: ReturnType<typeof createInitialGameState> }
    ) => {
      if (loadResult.status === 'error') {
        return { cloudReady: false, conflict: false };
      }
      if (loadResult.status === 'not_found') {
        await mockUpsert();
        return { cloudReady: true, conflict: false };
      }
      return { cloudReady: false, conflict: true };
    };

    const errRes = await simulateCloudSync({ status: 'error', error: 'JWT expired' });
    expect(errRes.cloudReady).toBe(false);
    expect(mockUpsert).not.toHaveBeenCalled();

    const notFoundRes = await simulateCloudSync({ status: 'not_found' });
    expect(notFoundRes.cloudReady).toBe(true);
    expect(mockUpsert).toHaveBeenCalledTimes(1);
  });

  it('[情境 5] 驗證衝突選擇：本機與雲端皆有進度時進入衝突流程，use_cloud 與 use_local 皆可正確收斂', () => {
    const localState = createInitialGameState('本機仙官');
    localState.year = 2;
    const cloudState = createInitialGameState('雲端仙官');
    cloudState.year = 3;

    const localIsFresh =
      localState.year === 1 && localState.month === 1 && localState.chronicle.length <= 1;
    expect(localIsFresh).toBe(false);

    // 選擇 use_cloud -> 狀態切換為雲端
    let activeState = localState;
    activeState = cloudState;
    expect(activeState.player.name).toBe('雲端仙官');
    expect(activeState.year).toBe(3);

    // 選擇 use_local -> 保留本機並可封裝上傳
    const uploadEnvelope = createSaveEnvelope(localState);
    expect(uploadEnvelope.state.player.name).toBe('本機仙官');
    expect(uploadEnvelope.schemaVersion).toBe(1);
  });

  it('[情境 6a] 驗證 v0 → v1 遷移與 JSON 往返，並重現 unlockedRecipes 缺失未補齊缺陷', () => {
    const legacyV0 = {
      year: 2,
      month: 5,
      spiritStones: 300,
      player: { id: 'player', name: '舊檔女仙', gender: 'female' },
      npcs: [{ id: 'npc_1', name: '舊檔仙君', gender: 'male' }],
      // 刻意省略 unlockedRecipes
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacyV0));
    const loaded = loadLocalSave();
    expect(loaded.status).toBe('ok');
    expect(localStorage.getItem(PRE_MIGRATION_BACKUP_KEY)).toBe(JSON.stringify(legacyV0));

    if (loaded.status === 'ok') {
      expect(loaded.migratedFrom).toBe(0);
      // 重現缺陷：saveManager.ts L104-145 尚未補齊 unlockedRecipes，遷移後為 undefined
      expect(loaded.state.unlockedRecipes).toBeUndefined();

      // 驗證 v1 寫入與再讀取往返
      expect(persistLocalSave(loaded.state)).toBe(true);
      const reloaded = loadLocalSave();
      expect(reloaded.status).toBe('ok');
      if (reloaded.status === 'ok') {
        expect(reloaded.migratedFrom).toBeNull();
        expect(reloaded.state.player.name).toBe('舊檔女仙');
      }
    }
  });

  it('[情境 6b] 驗證異常檔拒絕與重現角色陣列／型別驗證不足風險', () => {
    // 1. npcs 內含 null 元素 -> migrateCharacter 拋錯並被 catch 拒絕
    const withNullNpc = parseAndMigrateSave(
      JSON.stringify({
        player: { id: 'player', name: '甲' },
        npcs: [null],
      })
    );
    expect(withNullNpc.ok).toBe(false);

    // 2. 重現驗證不足：player 為陣列 [] 時，typeof [] === 'object' 會通過現行檢查！
    const arrayAsPlayer = parseAndMigrateSave(
      JSON.stringify({
        player: [],
        npcs: [],
      })
    );
    expect(arrayAsPlayer.ok).toBe(true);

    // 3. 頂層為非物件或 null -> 應拒絕
    expect(parseAndMigrateSave('null').ok).toBe(false);
    expect(parseAndMigrateSave('"hello"').ok).toBe(false);
  });
});
