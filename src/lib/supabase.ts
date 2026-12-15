import { createClient } from '@supabase/supabase-js';
import { GameState } from '../types/game';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

export const supabase =
  supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

export async function loadCloudSave(userId: string): Promise<GameState | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('game_saves')
    .select('save_data')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    console.error('讀取雲端存檔失敗:', error.message);
    return null;
  }
  return (data?.save_data as GameState) ?? null;
}

export async function upsertCloudSave(userId: string, state: GameState): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('game_saves').upsert(
    {
      user_id: userId,
      player_name: state.player.name,
      save_data: state,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    console.error('上傳雲端存檔失敗:', error.message);
    return false;
  }
  return true;
}
