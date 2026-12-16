# 資料結構設計草案
本文件為規格推導，非已實作 API；Phase 0 需先對照 src/types/game.ts、generator.ts、simulation.ts、narrativeProvider.ts、App.tsx、supabase.ts。
| 實體 | 關鍵資料 |
|---|---|
| WorldSave | schemaVersion, seed, RNG state, celestialMonth, playerSoulId, settings, activeEvents, indexes |
| Soul | soulId, lifeIds, activeLifeId, tribulationIds, causalRefs |
| Life | lifeId, soulId, realm, age, status, background, familyRefs, traits, personality, attributes, goals, memories, profession, avatar |
| DirectedEmotion | fromLifeId, toLifeId, affection, admiration, trust, desire, obsession, resentment |
| Relationship | id, parties, types, start/end, visibility, sourceEventId |
| FateThread | id, parties, type, strength, status, history |
| Tribulation | id, soulId, celestialLifeId, mortalLifeId, types, stage, milestones, outcome, memoryRetention |
| Office | departmentId, rank, positionId, incumbent, vacancy, expertise, permissions |
| Case | id, sourceEventId, department, assignee, evidenceRefs, status, choices, outcome |
| CausalRecord | id, actor, affected parties, originEventId, obligation, resolved |
| Event | id, templateId, parties, preconditions, stage, timestamp, outcome, effects, nextEligibleAt |
| Intel | id, eventRef, source, knownBy, credibility, heat, scope, sensitivity |
| Avatar | baseId, faceId, featureIds, hairId, outfitId, accessoryIds, colors, state |
| Watchlist | character/soul refs, pair refs, event refs, department refs, favorites |
| Economy | currencies, income/expense, assets, debts, family and department refs |
關係方向不可混用；血緣與正式關係採結構記錄，情緒採單向。真實事件、傳聞、判決分離；資訊權限統一在查詢層檢查，UI 不直接展示秘密。死亡不刪靈魂或歷史，歸位恢復原仙身。每月批次運算須可重現（保存 RNG 狀態）；避免全人物兩兩掃描，以事件參與、地點及關係索引縮小候選。以上欄位名稱及儲存策略為待驗證技術提案。



---

## M01–M18 資料結構增補（2026-12-16，Issue #3）
- `GameState` 新增：
  - `day: number`（1..`DAYS_PER_MONTH`，預設 30，可設定）
  - `socialEnergy: number`（0..`maxSocialEnergy`，預設 10）
  - `maxSocialEnergy: number`（預設 10）
  - `knownLifeIds: string[]`（已認識角色之 `lifeId` 清單，與世界人口分離）
  - `pendingAction: PendingDayAction | null`（多日行動被重大事件中斷時保留之剩餘天數與行動類型）
  - `pendingDecision: PendingEventDecision | null`（涉及玩家之重大事件待決選項）
- `OfficeCareer`（`src/types/phase4.ts`）新增：
  - `tenureMonths: number`（現職累計任期月數，跨月遞增，升遷／降職／新任時歸零）
