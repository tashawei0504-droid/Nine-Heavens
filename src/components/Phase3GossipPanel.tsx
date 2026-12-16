import React, { useMemo, useState } from 'react';
import {
  queryRoster,
  queryVisibleIntels,
  RosterTab,
  toggleFavoriteIntel,
  toggleWatchLife,
  toggleWatchPair,
  ViewerPermissions,
  Watchlist,
} from '../engine/phase3Gossip';
import { Phase2World } from '../types/phase2';
import { Phase5RomanceSystem } from '../types/phase5';
import { Phase6TribulationSystem } from '../types/phase6';

export interface Phase3GossipPanelProps {
  world: Phase2World;
  watchlist: Watchlist;
  viewer: ViewerPermissions;
  onChangeWatchlist: (next: Watchlist) => void;
  mode: 'gossip' | 'roster';
  /** M02：已認識名單，供八卦情報過濾完全陌生人之私密動態 */
  knownLifeIds?: string[];
  romanceSystem?: Phase5RomanceSystem;
  tribulationSystem?: Phase6TribulationSystem;
}

/**
 * 三界動態受控元件（與主存檔世界及統一曆法同步）
 */
export const Phase3GossipPanel: React.FC<Phase3GossipPanelProps> = ({
  world,
  watchlist,
  viewer,
  onChangeWatchlist,
  mode,
  knownLifeIds,
  romanceSystem,
  tribulationSystem,
}) => {
  const [rosterTab, setRosterTab] = useState<RosterTab>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyWatched, setOnlyWatched] = useState(false);

  const visibleIntels = useMemo(
    () =>
      queryVisibleIntels(world, viewer, watchlist, {
        onlyFavorites,
        onlyWatched,
        knownLifeIds,
      }),
    [world, viewer, watchlist, onlyFavorites, onlyWatched, knownLifeIds]
  );

  const roster = useMemo(
    () => queryRoster(world, rosterTab, viewer, watchlist),
    [world, rosterTab, viewer, watchlist]
  );

  if (mode === 'gossip') {
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
            天界第 {world.celestialMonth} 月・人間歷經 {world.mortalYearsElapsed} 年
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className={onlyFavorites ? 'btn-jade' : ''}
              onClick={() => setOnlyFavorites((v) => !v)}
            >
              ★ 只看收藏（{watchlist.favoriteIntelIds.length}）
            </button>
            <button
              className={onlyWatched ? 'btn-jade' : ''}
              onClick={() => setOnlyWatched((v) => !v)}
            >
              👁 只看關注動態
            </button>
          </div>
        </div>

        <div className="chronicle-list">
          {visibleIntels.slice(0, 50).map((intel) => {
            const isFav = watchlist.favoriteIntelIds.includes(intel.id);
            return (
              <div key={intel.id} className="chronicle-item cat-八卦">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, gap: 8 }}>
                  <span>
                    【{intel.channel}・{intel.credibility}】熱度 {intel.heat}
                  </span>
                  <button
                    style={{ fontSize: 11, padding: '1px 6px' }}
                    onClick={() => onChangeWatchlist(toggleFavoriteIntel(watchlist, intel.id))}
                  >
                    {isFav ? '★ 已收藏' : '☆ 收藏'}
                  </button>
                </div>
                <div style={{ marginTop: 4 }}>{intel.summary}</div>
              </div>
            );
          })}
          {visibleIntels.length === 0 && (
            <div style={{ fontSize: 12, color: 'var(--ink-muted)', padding: '12px 0' }}>
              目前尚無符合條件的三界動態，點擊上方「推進下一月」即可觀賞三界自主演化。
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="tabs" style={{ marginBottom: 10 }}>
        {(['all', 'watched', 'romance', 'tribulation'] as RosterTab[]).map((t) => (
          <button
            key={t}
            className={`tab-btn ${rosterTab === t ? 'active' : ''}`}
            onClick={() => setRosterTab(t)}
          >
            {t === 'all'
              ? '全部（關注置頂）'
              : t === 'watched'
              ? `關注（${watchlist.lifeIds.length}）`
              : t === 'romance'
              ? '姻緣'
              : '渡劫'}
          </button>
        ))}
      </div>

      {rosterTab === 'romance' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {romanceSystem && Object.values(romanceSystem.threads).filter((t) => !t.hidden || viewer.canReadSecret).length > 0 && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6, color: 'var(--vermilion)' }}>
                紅線牽引（相遇與因果線・非強制愛情）
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {Object.values(romanceSystem.threads)
                  .filter((t) => !t.hidden || viewer.canReadSecret)
                  .slice(0, 12)
                  .map((t) => {
                    const a = world.registry.lives[t.lifeAId];
                    const b = world.registry.lives[t.lifeBId];
                    if (!a || !b) return null;
                    return (
                      <div key={t.id} className="npc-card" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <strong>
                            {a.name} × {b.name}
                          </strong>
                          <span className="tag tag-red" style={{ marginLeft: 6 }}>
                            {t.type}
                          </span>
                          <span className="tag" style={{ marginLeft: 4 }}>
                            牽引度 {t.strength}
                          </span>
                        </div>
                        <button
                          onClick={() => onChangeWatchlist(toggleWatchPair(watchlist, a.lifeId, b.lifeId))}
                        >
                          ☆ 追蹤姻緣
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {roster.romancePairs.length === 0 && (!romanceSystem || Object.keys(romanceSystem.threads).length === 0) && (
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              目前尚無公開的姻緣線，隨著月度推進將陸續浮現三界情緣。
            </div>
          )}
          {roster.romancePairs.map((pair) => (
            <div key={pair.pairKey} className="npc-card" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <strong>
                  {pair.partyA.name} × {pair.partyB.name}
                </strong>
                <span className="tag tag-red" style={{ marginLeft: 6 }}>
                  {pair.relationship.type}
                </span>
              </div>
              <button
                className={pair.watchedPair ? 'btn-jade' : ''}
                onClick={() =>
                  onChangeWatchlist(toggleWatchPair(watchlist, pair.partyA.lifeId, pair.partyB.lifeId))
                }
              >
                {pair.watchedPair ? '★ 追蹤中' : '☆ 追蹤姻緣'}
              </button>
            </div>
          ))}
        </div>
      ) : rosterTab === 'tribulation' && tribulationSystem && Object.keys(tribulationSystem.records).length > 0 ? (
        <div style={{ maxHeight: 540, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {Object.values(tribulationSystem.records).map((rec) => {
            const celestial = world.registry.lives[rec.celestialLifeId];
            return (
              <div key={rec.tribulationId} className="npc-card" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong>{celestial?.name ?? rec.celestialLifeId}</strong>
                  <span className="tag tag-red" style={{ marginLeft: 6 }}>
                    {rec.category}劫
                  </span>
                  <span className="tag tag-jade" style={{ marginLeft: 4 }}>
                    {rec.stage}（{rec.outcome}）
                  </span>
                  <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 3 }}>
                    凡世：{rec.mortalName}（{rec.mortalAge}歲）｜ 觸發：{rec.trigger}
                    {rec.coTribulationSoulIds.length > 0 ? ' ｜ 多人共劫' : ''}
                    {rec.memoryRetention ? ` ｜ 記憶：${rec.memoryRetention}` : ''}
                  </div>
                </div>
                {celestial && (
                  <button
                    className={watchlist.lifeIds.includes(celestial.lifeId) ? 'btn-jade' : ''}
                    onClick={() => onChangeWatchlist(toggleWatchLife(world, watchlist, celestial.lifeId))}
                  >
                    {watchlist.lifeIds.includes(celestial.lifeId) ? '★ 已關注' : '☆ 關注'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ maxHeight: 540, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {roster.lives.slice(0, 50).map((life) => {
            const watched = watchlist.lifeIds.includes(life.lifeId);
            return (
              <div key={life.lifeId} className="npc-card" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong>{life.name}</strong>{' '}
                  <span className="tag">{life.race}</span>
                  <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                    {life.derivedTags.join('、')} ｜ 志向：{world.goals[life.lifeId]}
                  </div>
                </div>
                <button
                  className={watched ? 'btn-jade' : ''}
                  onClick={() => onChangeWatchlist(toggleWatchLife(world, watchlist, life.lifeId))}
                >
                  {watched ? '★ 已關注' : '☆ 關注'}
                </button>
              </div>
            );
          })}
          {roster.lives.length === 0 && (
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              目前此分類尚無符合的仙友。
            </div>
          )}
        </div>
      )}
    </div>
  );
};
