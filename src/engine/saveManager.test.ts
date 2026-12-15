import { describe, expect, it } from 'vitest';
import {
  createSaveEnvelope,
  CURRENT_SCHEMA_VERSION,
  parseAndMigrateSave,
  sanitizeGameState,
} from './saveManager';
import { createInitialGameState } from './simulation';

describe('Phase 0 存檔安全、版本管理與遷移保護', () => {
  it('能正確封裝並還原 v1 存檔，且保留核心資料', () => {
    const initial = createInitialGameState('測試仙官');
    const envelope = createSaveEnvelope(initial);
    expect(envelope.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);

    const parsed = parseAndMigrateSave(JSON.stringify(envelope));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.migratedFromVersion).toBeNull();
      expect(parsed.envelope.state.player.name).toBe('測試仙官');
      expect(parsed.envelope.state.npcs.length).toBe(initial.npcs.length);
    }
  });

  it('能將缺少新欄位的舊版 v0 裸存檔安全遷移至 v1', () => {
    const legacyV0 = {
      year: 3,
      month: 6,
      actionPoints: 2,
      maxActionPoints: 3,
      spiritStones: 250,
      player: {
        id: 'player',
        name: '舊版女仙',
        gender: 'female',
      },
      npcs: [
        {
          id: 'npc_old_1',
          name: '舊版仙君',
          gender: 'male',
        },
      ],
    };

    const parsed = parseAndMigrateSave(JSON.stringify(legacyV0));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.migratedFromVersion).toBe(0);
      expect(parsed.envelope.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
      expect(parsed.envelope.state.gifts).toEqual({});
      expect(parsed.envelope.state.wardrobe).toEqual({});
      expect(parsed.envelope.state.player.location).toBe('residence');
      expect(parsed.envelope.state.npcs[0].location).toBe('siming');
      expect(parsed.envelope.state.npcs[0].immortalStatus).toBe('在位仙官');
    }
  });

  it('強制淨化任何殘留的外部 AI API Key 與端點（P0-4）', () => {
    const dirty = createInitialGameState();
    dirty.aiSettings = {
      enabled: true,
      provider: 'custom-openai-compatible',
      endpoint: 'https://example.com/v1/chat',
      apiKey: 'sk-should-never-be-saved',
      model: 'gpt-4o-mini',
    };

    const sanitized = sanitizeGameState(dirty);
    expect(sanitized.aiSettings.enabled).toBe(false);
    expect(sanitized.aiSettings.provider).toBe('local');
    expect(sanitized.aiSettings.apiKey).toBe('');
    expect(sanitized.aiSettings.endpoint).toBe('');

    const envelope = createSaveEnvelope(dirty);
    expect(JSON.stringify(envelope)).not.toContain('sk-should-never-be-saved');
  });

  it('遇到損毀的 JSON 或缺少關鍵欄位時回傳失敗而不拋出未捕捉例外（P0-3）', () => {
    const badJson = parseAndMigrateSave('{broken json');
    expect(badJson.ok).toBe(false);

    const missingPlayer = parseAndMigrateSave(JSON.stringify({ year: 1, npcs: [] }));
    expect(missingPlayer.ok).toBe(false);
  });

  it('拒絕高於目前支援版本的未來存檔', () => {
    const futureSave = {
      schemaVersion: CURRENT_SCHEMA_VERSION + 99,
      savedAt: new Date().toISOString(),
      state: createInitialGameState(),
    };
    const parsed = parseAndMigrateSave(JSON.stringify(futureSave));
    expect(parsed.ok).toBe(false);
  });
});
