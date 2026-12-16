import React, { useMemo, useState } from 'react';
import { advanceMonths, createPhase2World } from '../engine/phase2Engine';
import {
  createDefaultViewer,
  createEmptyWatchlist,
  queryRoster,
  queryVisibleIntels,
  RosterTab,
  toggleFavoriteIntel,
  toggleWatchLife,
  toggleWatchPair,
  Watchlist,
} from '../engine/phase3Gossip';
import { Phase2World } from '../types/phase2';

/**
 * Phase 3 獨立可遊玩吃瓜面板元件（八卦、名冊、關注、追蹤）
 */
export const Phase3GossipPanel: React.FC<{ initialSeed?: number }> = ({
  initialSeed = 20261216,
}) => {
  const [world, setWorld] = useState<Phase2World>(() =>
    createPhase2World(initialSeed, { coreCount: 30, generalCount: 70 })
  );
  const [watchlist, setWatchlist] = useState<Watchlist>(() => createEmptyWatchlist());
  const [rosterTab, setRosterTab] = useState<RosterTab>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyWatched, setOnlyWatched] = useState(false);

  const viewer = useMemo(() => createDefaultViewer(null), []);

  const visibleIntels = useMemo(
    () => queryVisibleIntels(world, viewer, watchlist, { onlyFavorites, onlyWatched }),
    [world, viewer, watchlist, onlyFavorites, onlyWatched]
  );

  const roster = useMemo(
    () => queryRoster(world, rosterTab, viewer, watchlist),
    [world, rosterTab, viewer, watchlist]
  );

  const handleAdvance = (months: number) => {
    setWorld((prev) => {
      const cloned = JSON.parse(JSON.stringify(prev)) as Phase2World;
      return advanceMonths(cloned, months);
    });
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
      <section className="panel">
        <div className="panel-title">
          <span>三界動態（天界第 {world.celestialMonth} 月・人間 {world.mortalYearsElapsed} 年）</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn-primary" onClick={() => handleAdvance(1)}>
              推進 1 月
            </button>
            <button className="btn-jade" onClick={() => handleAdvance(3)}>
              推進 1 季
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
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

        <div className="chronicle-list">
          {visibleIntels.slice(0, 40).map((intel) => {
            const isFav = watchlist.favoriteIntelIds.includes(intel.id);
            return (
              <div key={intel.id} className="chronicle-item cat-八卦">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                  <span>
                    【{intel.channel}・{intel.credibility}】熱度 {intel.heat}
                  </span>
                  <button
                    style={{ fontSize: 11, padding: '1px 6px' }}
                    onClick={() => setWatchlist((w) => toggleFavoriteIntel(w, intel.id))}
                  >
                    {isFav ? '★ 已收藏' : '☆ 收藏'}
                  </button>
                </div>
                <div style={{ marginTop: 4 }}>{intel.summary}</div>
              </div>
            );
          })}
          {visibleIntels.length === 0 && (
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              尚無符合條件的三界八卦，點擊「推進 1 月」觀賞三界自主演化！
            </div>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel-title">
          <span>人物名冊（共 {Object.keys(world.registry.lives).length} 位）</span>
        </div>

        <div className="tabs">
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {roster.romancePairs.map((pair) => (
              <div key={pair.pairKey} className="npc-card" style={{ justifyContent: 'space-between' }}>
                <div>
                  <strong>
                    {pair.partyA.name} × {pair.partyB.name}
                  </strong>
                  <span className="tag tag-red" style={{ marginLeft: 6 }}>
                    {pair.relationship.type}
                  </span>
                </div>
                <button
                  onClick={() =>
                    setWatchlist((w) => toggleWatchPair(w, pair.partyA.lifeId, pair.partyB.lifeId))
                  }
                >
                  {pair.watchedPair ? '★ 追蹤中' : '☆ 追蹤 CP'}
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ maxHeight: 540, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {roster.lives.slice(0, 40).map((life) => {
              const watched = watchlist.lifeIds.includes(life.lifeId);
              return (
                <div key={life.lifeId} className="npc-card" style={{ justifyContent: 'space-between' }}>
                  <div>
                    <strong>{life.name}</strong>{' '}
                    <span className="tag">{life.race}</span>
                    <span className="tag tag-jade">{world.tiers[life.lifeId]}</span>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                      {life.derivedTags.join('、')} ｜ 目標：{world.goals[life.lifeId]}
                    </div>
                  </div>
                  <button
                    className={watched ? 'btn-jade' : ''}
                    onClick={() => setWatchlist((w) => toggleWatchLife(world, w, life.lifeId))}
                  >
                    {watched ? '★ 已關注' : '☆ 關注'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
