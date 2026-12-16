import { createClient } from '@supabase/supabase-js';
import {
  createSaveEnvelope,
  parseAndMigrateSave,
  SaveEnvelope,
  validateSaveState,
} from '../engine/saveManager';
import { GameState } from '../types/game';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

export const supabase =
  supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

export type CloudLoadResult =
  | { status: 'disabled' }
  | { status: 'not_found' }
  | { status: 'found'; envelope: SaveEnvelope; updatedAt?: string }
  | { status: 'error'; error: string };

/**
 * 讀取雲端存檔：明確區分「查無資料」、「讀取錯誤」與「成功取得」，
 * 防止查詢失敗時被誤判為無存檔而覆寫雲端資料（P0-2 修復）。
 */
export async function loadCloudSave(userId: string): Promise<CloudLoadResult> {
  if (!supabase) return { status: 'disabled' };

  try {
    const { data, error } = await supabase
      .from('game_saves')
      .select('save_data, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      return { status: 'error', error: error.message };
    }

    if (!data) {
      return { status: 'not_found' };
    }

    if (!data.save_data) {
      return { status: 'error', error: '雲端存檔列存在但內容為空（null），已停寫保護。' };
    }

    const parsed = parseAndMigrateSave(data.save_data);
    if (!parsed.ok) {
      return { status: 'error', error: `雲端存檔格式異常：${parsed.error}` };
    }

    return {
      status: 'found',
      envelope: parsed.envelope,
      updatedAt: typeof data.updated_at === 'string' ? data.updated_at : undefined,
    };
  } catch (err) {
    return {
      status: 'error',
      error: err instanceof Error ? err.message : '雲端連線異常',
    };
  }
}

export async function upsertCloudSave(
  userId: string,
  state: GameState
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: '未設定 Supabase 連線' };

  const check = validateSaveState(state);
  if (!check.ok) {
    return { ok: false, error: check.error };
  }

  const envelope = createSaveEnvelope(state, userId);

  try {
    const { error } = await supabase.from('game_saves').upsert(
      {
        user_id: userId,
        player_name: envelope.state.player.name,
        save_data: envelope,
        updated_at: envelope.savedAt,
      },
      { onConflict: 'user_id' }
    );

    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '上傳失敗',
    };
  }
}
