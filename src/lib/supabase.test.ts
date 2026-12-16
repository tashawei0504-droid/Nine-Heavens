import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSaveEnvelope } from '../engine/saveManager';
import { createInitialGameState } from '../engine/simulation';

const maybeSingleMock = vi.fn();
const upsertMock = vi.fn();

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: maybeSingleMock,
        })),
      })),
      upsert: upsertMock,
    })),
  })),
}));

describe('Supabase 雲端存檔隔離測試（mock client）', () => {
  beforeEach(() => {
    vi.resetModules();
    maybeSingleMock.mockReset();
    upsertMock.mockReset();
    vi.stubEnv('VITE_SUPABASE_URL', 'https://mock.supabase.co');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_mock_key');
  });

  it('查詢錯誤時回傳 status: error，不與 not_found 混淆', async () => {
    maybeSingleMock.mockResolvedValueOnce({
      data: null,
      error: { message: 'network timeout' },
    });
    const { loadCloudSave } = await import('./supabase');
    const res = await loadCloudSave('user-1');
    expect(res).toEqual({ status: 'error', error: 'network timeout' });
  });

  it('查無資料時明確回傳 status: not_found', async () => {
    maybeSingleMock.mockResolvedValueOnce({ data: null, error: null });
    const { loadCloudSave } = await import('./supabase');
    const res = await loadCloudSave('user-1');
    expect(res).toEqual({ status: 'not_found' });
  });

  it('既有資料列但 save_data 為 null 時回傳 status: error 停寫，不誤判為 not_found', async () => {
    maybeSingleMock.mockResolvedValueOnce({
      data: { save_data: null, updated_at: '2026-12-16T00:00:00Z' },
      error: null,
    });
    const { loadCloudSave } = await import('./supabase');
    const res = await loadCloudSave('user-1');
    expect(res.status).toBe('error');
  });

  it('雲端資料格式損毀時回傳 status: error 而非覆寫', async () => {
    maybeSingleMock.mockResolvedValueOnce({
      data: { save_data: { broken: true }, updated_at: '2026-12-16T00:00:00Z' },
      error: null,
    });
    const { loadCloudSave } = await import('./supabase');
    const res = await loadCloudSave('user-1');
    expect(res.status).toBe('error');
  });

  it('正常雲端資料回傳 status: found 並保留 updatedAt', async () => {
    const state = createInitialGameState('雲端測試仙官');
    const envelope = createSaveEnvelope(state);
    maybeSingleMock.mockResolvedValueOnce({
      data: { save_data: envelope, updated_at: '2026-12-16T01:00:00Z' },
      error: null,
    });
    const { loadCloudSave } = await import('./supabase');
    const res = await loadCloudSave('user-1');
    expect(res.status).toBe('found');
    if (res.status === 'found') {
      expect(res.envelope.state.player.name).toBe('雲端測試仙官');
      expect(res.updatedAt).toBe('2026-12-16T01:00:00Z');
    }
  });

  it('upsertCloudSave 上傳前強制淨化 aiSettings.apiKey', async () => {
    upsertMock.mockResolvedValueOnce({ error: null });
    const { upsertCloudSave } = await import('./supabase');
    const dirty = createInitialGameState('淨化測試');
    dirty.aiSettings.apiKey = 'sk-must-be-stripped';
    dirty.aiSettings.enabled = true;

    const res = await upsertCloudSave('user-1', dirty);
    expect(res).toEqual({ ok: true });
    expect(upsertMock).toHaveBeenCalledTimes(1);
    const payload = upsertMock.mock.calls[0][0];
    expect(JSON.stringify(payload)).not.toContain('sk-must-be-stripped');
    expect(payload.save_data.state.aiSettings.enabled).toBe(false);
  });
});
