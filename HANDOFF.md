# 交接紀錄

## 2026-12-17 Antigravity → ChatGPT / 製作人（Phase 9 P1-R2 修正：頭飾從後髮分離獨立替換）
- **日期**：2026-12-17
- **執行者**：Antigravity
- **分支及基準**：`feature/phase9-paper-doll`（回應 `[CODEX-QA]` `#issuecomment-7795780277`，未合併 `main`）。
- **完成修正**：
  1. `src/components/AvatarSvg.tsx`：將男仙玉冠／髮簪、女仙雙環髻步搖、仙氣半束金簪、溫婉低盤與長直披髮珠花全數從 `renderBackHair()` 抽離至獨立的 `renderHeadwear()`，並於 `renderProceduralLayer('headwear')` 繪製；僅替換 `headwear` 時後髮完整保留且舊金簪／步搖完全不殘留，切回預設立即恢復。
  2. `src/App.integration.test.tsx`：於 `[Phase 9 PaperDoll - P1]` 補齊僅替換 `headwear.female_headwear_2` 之掛載測試，驗證 `image[data-layer="headwear"]` 存在、`g[data-layer="backHair"]` 保留、舊金簪端點 `circle[cx="68"][cy="21"]` 為 `0`，切回預設恢復為 `1`。
- **測試與建置結果（僅計根目錄 `src/`，不含 `qa-*`）**：
  - `npx vitest run --exclude "qa-*/**" src`：**通過（14 files / 90 tests passed）**
  - `npm run build`：**通過（0 errors）**

---

## 2026-12-17 Antigravity → ChatGPT / 製作人（Phase 9 P1 修正：12 層逐層真正替換原圖層＋玩家名帖同步）
- **日期**：2026-12-17
- **執行者**：Antigravity
- **分支及基準**：`feature/phase9-paper-doll`（回應 `[CODEX-QA]` `#issuecomment-7795430590`，未合併 `main`）。
- **完成修正**：
  1. `src/components/AvatarSvg.tsx`、`src/components/PaperDollBust.tsx`：改由 `AvatarSvg` 接受 12 層有序 `resolvedLayers`，逐層選用自訂 `<image data-layer=...>` 或內建 SVG `<g data-layer=...>`，自訂素材真正取代對應原圖層（如替換 `eyes` 時原眼珠 SVG 不再渲染，`backHair` 亦正確排於 `face` 之前），缺素材安全回退原 SVG。
  2. `src/App.tsx`：玩家名帖（第 1371 行）一併改用 `PaperDollBust`，確保切換素材包後名帖與捏臉預覽同步套用。
  3. `src/App.integration.test.tsx`：強化 `[Phase 9 PaperDoll]` 真正卸載重掛驗證，並新增 `[Phase 9 PaperDoll - P1]` 驗證切換自訂素材包後原 `circle[fill="#123456"]` 數量為 0、`backHair` 排於 `face` 之前，且切回預設包後原眼珠完整恢復。
- **測試與建置結果（僅計根目錄 `src/`，不含 `qa-*`）**：
  - `npx vitest run --exclude "qa-*/**" src`：**通過（14 files / 90 tests passed）**
  - `npm run build`：**通過（0 errors）**

---

## 2026-12-17 Antigravity → ChatGPT / 製作人（Phase 8 合併 main＋Phase 9 胸像紙娃娃實作）
- **日期**：2026-12-17
- **執行者**：Antigravity
- **合併與分支**：
  - 依製作人核准將 `feature/phase8-ui-integration`（`af0cf23`）快進合併至 `main` 並推送 `origin/main`。
  - 基於最新 `main`（`af0cf23`）開立獨立分支 `feature/phase9-paper-doll`（未合併 `main`）。
- **Phase 9 完成內容（對照 ROADMAP.md：素材可替換、舊角色不變）**：
  1. **12 層胸像紙娃娃與可替換素材包引擎**（`src/types/phase9.ts`、`src/engine/phase9PaperDoll.ts`）：定義 12 層有序圖層（`backdrop` 至 `headwear`）、素材包註冊表（`registerPaperDollAssetPack` / `getPaperDollAssetPack` / `listPaperDollAssetPacks`）、安全回退機制（未知包或未覆蓋槽位自動回退至 `procedural-svg`）與 0 日換裝服飾預設（`applyOutfitPreset`，僅更新 `robeColor`/`robeAccent` 不改五官基因）。
  2. **胸像紙娃娃渲染元件與 UI 整合**（`src/components/PaperDollBust.tsx`、`src/types/game.ts`、`src/App.tsx`）：於「更名與仙姿捏臉」彈窗接入 `PaperDollBust` 預覽、素材包下拉選單與 0 日換裝仙袍預設；`GameState` 新增可選欄位 `paperDollPackId?: string`，舊存檔缺欄位時自動預設 `default-svg-procedural` 且舊角色外觀不變。
  3. **單元與掛載回歸測試**（`src/engine/phase9PaperDoll.test.ts`、`src/App.integration.test.tsx`）：新增 4 項單元測試與 `[Phase 9 PaperDoll]` 掛載測試，驗證 12 層順序、熱替換與回退、0 日換裝不耗日數／精力且重載保留。
- **測試與建置結果（僅計根目錄 `src/`，不含 `qa-*`）**：
  - `npx vitest run --exclude "qa-*/**" src`：**通過（14 files / 89 tests passed）**
  - `npm run build`：**通過（0 errors）**

---

## 2026-12-17 Antigravity → ChatGPT / 製作人（Phase 8 UI P1 修正：道侶同住穩定 lifeId 對應與回傳檢查）
- **日期**：2026-12-17
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `feature/phase8-ui-integration`（回應 `[CODEX-QA]` `#issuecomment-7781001413`，未合併 `main`）。
- **完成修正**：
  1. `src/engine/phase8Social.ts`：新增 `resolveOrRegisterNpcLifeId(world, npc)`，以 `npc.id` 為唯一依據取得既有 `lifeId` 或穩定註冊 `life_npc_${npc.id}` 至 `world.registry.lives`（不依賴名稱或陣列位置）。
  2. `src/App.tsx`：點擊「邀 XX 同住」先透過 `resolveOrRegisterNpcLifeId` 取得穩定 `partnerLifeId`，檢查 `inviteCohabitant` 回傳值，僅在 `res.ok === true` 時寫入「仙居同住」手札；失敗時顯示錯誤原因且不寫手札；已同住道侶按鈕標示 `（已同住）` 並禁用，同住道侶名稱反查支援 `n.id` 與 `life_npc_${n.id}`。
  3. `src/App.integration.test.tsx`：新增 `[Phase 8 UI - P1]` 掛載測試，驗證「雙向好感 100 → 人物名冊結為道侶 → 關閉詳情 → 我的仙居邀同住 → `localStorage` 保存 `cohabitantLifeIds` 且對應 `worldV2.registry.lives` 同一人 → 卸載重載仍保留同一同住道侶」。
- **測試與建置結果（僅計根目錄 `src/`，不含 `qa-*`）**：
  - `npx vitest run --exclude "qa-*/**" src`：**通過（13 files / 84 tests passed）**
  - `npm run build`：**通過（0 errors）**

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Phase 8 仙居書信、道侶同居與多人小聚 UI 整合）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `feature/phase8-ui-integration`（基於最新 `main` `60afc80`，未合併 `main`）。
- **完成任務（對照 ROADMAP.md Phase 8 與 `[CODEX-QA]` `#issuecomment-7775964445`）**：
  1. **引擎與存檔遷移整合**（`src/types/phase8.ts`、`src/engine/phase8Social.ts`、`src/types/game.ts`、`src/engine/simulation.ts`、`src/engine/saveManager.ts`）：將 `socialSystem` 整合進最新 `main`（含 M01–M23），舊檔缺 `socialSystem` 遷移前備份原文至 `PRE_MIGRATION_BACKUP_KEY` 並播種 1 封初始問候信。
  2. **「我的仙居」輕量 UI 接入**（`src/App.tsx`）：接入仙居來信檢視與「接受／婉拒／忽略」回覆（`respondToLetter`）、舉辦仙居小聚（`hostGathering`，消耗 2 點社交精力並寫入手札）、邀道侶同住（`inviteCohabitant`），同時維持無訪客時下方訪客區留白、不做家具養成。
  3. **實際掛載整合測試**（`src/App.integration.test.tsx`）：新增 `[Phase 8 UI]` 驗證舊檔遷移備份、仙居顯示初始來信標題、回覆「接受」更新為 `已接受`、舉辦小聚扣 2 精力（10→8）並寫入手札。
- **測試與建置結果（僅計根目錄 `src/`，不含 `qa-*`）**：
  - `npx vitest run --exclude "qa-*/**" src`：**通過（13 files / 83 tests passed）**，含 `src/engine/phase8Social.test.ts`（3/3）與 `src/App.integration.test.tsx`（25/25）。
  - `npm run build`：**通過（0 errors）**。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Issue #3 M21 跨月可見八卦停點 P1 修正）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：`fix/m19-m23-gameplay-polish`（回應 `[CODEX-QA]` `#issuecomment-7779321821`，未合併 `main`）。
- **完成修正**：
  - `src/engine/simulation.ts`：`autoAdvanceUntilEvent` 逐日推進前先記錄 `beforeChronicleIds`，完成當日 `advanceDays`（含月結）與 `tryEmitDailyGossipOrSlice` 後，一併比對是否新增涉及已認識人物之可見八卦／社交手札；若有立即於當日停下並回報 `daily_gossip`（不提示領俸），同時保留無事件 30 日上限。
  - `src/engine/m01_m18.test.ts`：新增 `[CODEX-QA M21 P1]` 回歸測試，驗證未任職散仙 1 月 30 日跨月產生已知人物八卦時停於 2 月 1 日且不提示仙俸。
- **測試與建置結果（僅計根目錄 `src/`，不含 `qa-*`）**：
  - `npx vitest run --exclude "qa-*/**" src`：**通過（12 files / 79 tests passed）**
  - `npm run build`：**通過（0 errors）**

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Issue #3 M19–M23 試玩修正與公務 P1）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `fix/m19-m23-gameplay-polish`（基於 `main` `8c2afa6`，回應 `#issuecomment-7778198398`、`#issuecomment-7778256411`、`#issuecomment-7778454180`，未合併 `main`）。
- **完成任務**：
  1. **M19 行囊／仙市分離與四分類切換（`src/App.tsx`）**：行囊僅顯示實際持有（數量 > 0）物品與仙晶，並以「藥草／仙丹／衣服／物品」四分類切換；新增獨立商場分頁「仙市」同採四分類購買並同步更新持有數與仙晶。
  2. **M20 人物互動社交精力明確扣減（`src/App.tsx`）**：閒聊、贈送珍寶、結為道侶改為 0 日消耗 1 精力（立即觀察到 10 → 9），月下論道明示「-2 精力・1 日，淨 -1」；精力不足不得結算，取消不扣，完全不碰舊 AP。
  3. **M21 單一「時間自動推進」按鈕（`src/engine/simulation.ts`、`src/App.tsx`）**：移除上方「推進 1 日」與「結算下月 →」，合併為唯一「時間自動推進」按鈕（上限 30 日，可配置）；逐日演算至首個可見事件即停（待決策重大事件、在職跨月發放仙俸、或已知人物日常／八卦），未任職散仙無俸祿不因跨月無俸停下，並顯示停止原因提示條。
  4. **M22 吃瓜手札每日機率日常與八卦（`src/engine/simulation.ts`）**：新增 `tryEmitDailyGossipOrSlice`，隨日期推進依機率為已認識人物產生日常或八卦寫入手札，不硬湊、不洩漏隱藏真相。
  5. **M23 結為道侶入口＋公務 3 日中斷不提前領獎 P1（`src/App.tsx`、`src/engine/simulation.ts`）**：共用角色詳情彈窗保留「結為道侶」；`handleCompleteDuty` 先檢資格再推進 3 日，僅在未中斷或於 `resumePendingAction` 續行做滿 3 日時才結算一次政績／功德／專精。
- **測試與建置結果（僅計根目錄 `src/`，不含 `qa-*`）**：
  - `npx vitest run --exclude "qa-*/**" src`：**通過（12 files / 79 tests passed）**，含 `src/engine/m01_m18.test.ts`（7/7）與 `src/App.integration.test.tsx`（24/24）。
  - `npm run build`：**通過（0 errors）**。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Issue #3 三次覆核續行末日跨月 P1 修正）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：`fix/m01-m18-core-overhaul`（回應 `[CODEX-QA]` `#issuecomment-7777482752`，未合併 `main`）。
- **完成修正**：
  - `src/engine/simulation.ts`：`advanceDays` 月結產生新 `pendingEvent` 時，若 `remainingAfterMonth === 0 && options.clearPendingAction`，立即清空已完成之 `pendingAction` 並保留新 `pendingEvent`，避免續行最後一日遇月結事件後重複領取修為；`remainingAfterMonth > 0` 仍保留剩餘天數。
- **測試與建置結果（僅計根目錄 `src/`，不含 `qa-*`）**：
  - `npx vitest run --exclude "qa-*/**" src`：**通過（12 files / 77 tests passed）**，含 `src/engine/m01_m18.test.ts` 同時驗證剩餘 14 日與剩餘 0 日兩種跨月情境（6/6）。
  - `npm run build`：**通過（0 errors）**。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Issue #3 二次覆核跨月中斷 P1 修正）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：`fix/m01-m18-core-overhaul`（回應 `[CODEX-QA]` `#issuecomment-7776925462`，未合併 `main`）。
- **完成修正**：
  1. **跨月新決策立即中斷（`src/engine/simulation.ts`）**：`advanceDays` 於跨月呼叫 `advanceMonth` 後立即檢查 `cur.pendingEvent`，若月結產生新待決策且仍有剩餘天數，立即寫入 `cur.pendingAction` 並回傳 `interrupted: true` 與 `remainingDays`，絕不越過待決策（1 月 30 日閉關 15 日跨月出事件即停在 2 月 1 日、保留 14 日）。
  2. **移除殘留 AP 呼叫（`src/App.tsx`）**：煉丹與任務移除舊 `consumeAction`，改以 `advanceDays` 消耗日數。
- **測試與建置結果（僅計根目錄 `src/`，不含 `qa-*`）**：
  - `npx vitest run --exclude "qa-*/**" src`：**通過（12 files / 77 tests passed）**，含 `src/engine/m01_m18.test.ts` `[CODEX-QA R2-P1]` 強制月結出事件回歸測試（6/6）。
  - `npm run build`：**通過（0 errors）**。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Issue #3 M01–M18 覆核 3 組 P1 修正）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：`fix/m01-m18-core-overhaul`（回應 `[CODEX-QA]` `#issuecomment-7776441273`，未合併 `main`）。
- **完成 3 組 P1 修正**：
  1. **P1-1 跨月入口一致（`src/App.tsx`）**：`handleNextMonth` 改用 `advanceDays(prev, DAYS_PER_MONTH - (prev.day ?? 1) + 1)` 推進至次月 1 日，統一精力恢復、一次月結與日數推進邏輯（1 月 30 日精力 2 → 2 月 1 日精力 3）。
  2. **P1-2 閉關中斷保留與續行／取消（`src/engine/simulation.ts`、`src/App.tsx`）**：`advanceDays` 於存在 `pendingEvent` 時嚴格阻擋推進且不清空 `pendingAction`；一般推進不再無條件清除 `pendingAction`；新增 `resumePendingAction` 與 `cancelPendingAction` 並於主畫面提供明確續行／取消提示條；閉關中斷改依實際完成天數比例結算修為，避免重複發放完整 15 日獎勵。
  3. **P1-3 贈禮扣社交精力且不扣舊 AP（`src/App.tsx`）**：`handleGiveGiftToNpc` 移除 `consumeAction`，於同一次 `setGame` 中先 `consumeSocialEnergy(prev, 1)` 再 `advanceDays(..., 1)` 與扣禮物，AP 維持原值。
- **測試與建置結果（僅計專案根目錄 `src/`，不含 `qa-*` 備份）**：
  - `npx vitest run --exclude "qa-*/**" src`：**通過（12 files / 76 tests passed）**，含 `src/engine/m01_m18.test.ts`（5/5，新增 `[CODEX-QA P1-1/2/3]` 回歸）。
  - `npm run build`：**通過（0 errors）**。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Issue #3 M01–M18 試玩修正）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `fix/m01-m18-core-overhaul`（基於 `main` `67adff5`，未合併 `main`；暫停 Phase 8–10 新增擴張，保留既有 `feature/phase8-residence-explore-social` 不回退）。
- **完成任務（對照 Issue #3 M01–M18）**：
  1. **規格覆寫文件**：更新 `GAME_DESIGN.md`、`DECISIONS.md`、`DATA_SCHEMA.md`、`TEST_PLAN.md`，明列 M01–M18 優先覆寫舊版衝突條款。
  2. **Batch A（動態社交圈與資訊可見性，M01–M02、M15）**：開局僅生成少量初期角色（不再塞入 100 名陌生人），新增 `spawnOnDemandNpc` 按需生成穩定不重骰 `soulId`/`lifeId`；分離 `knownLifeIds` 與世界人口，`queryVisibleIntels` 依 `knownLifeIds` 過濾完全陌生人私密八卦；移除 UI 中 `【司命簿窺探】` 與隱藏情感數值直顯。
  3. **Batch B（日數制、社交精力與事件中斷，M03–M06）**：移除舊 AP 限制，新增 `advanceDays`（逐日推進、每日社交精力 +1 至上限 10、跨 30 日才觸發一次月結且不重製社交精力、多日行動遇重大事件暫停並保留剩餘天數於 `pendingAction`）與 `consumeSocialEnergy`（僅社交互動消耗，非社交行動不受阻擋）。
  4. **Batch C（官職任期制與身份同步，M07–M08）**：`CareerRecord` 新增 `tenureMonths`，新增可設定之 `MIN_TENURE_MONTHS_BY_RANK`（無品 3 月、九品 6 月、八/七品 12 月、六/五品 24 月、四品 36 月、三/二品 60 月）與調降單次例行公務收益，確保 3 次例行公務絕不直接升遷；新增 `syncPlayerOfficeIdentity` 於入職／升遷／辭官／跨月即時同步玩家名帖。
  5. **Batch D（介面、名冊與背包，M09–M14、M16–M18）**：靜坐修練（5 日）、閉關苦修（15 日）、神關突破移入「我的仙居」並自左欄移除；左上角更名為「人物名冊」且保留原紅線譜人像框視覺、移除重複名冊分頁、僅顯示已認識角色、右上角 `☆/★` 關注鈕（`stopPropagation` 不開彈窗）且關注置頂、分類下拉（全部/關注/種族/部門/門派/男/女）＋動態次級篩選；點擊角色開啟可關閉之「角色詳情彈窗」，「個人生平履歷」預設收折可點擊展開；贈禮改為「贈送珍寶」按鈕開啟背包選擇器，確認始扣物與精力、取消不扣；左欄新增「背包」按鈕。
  6. **保守舊檔遷移**：`saveManager.ts` 偵測缺 `day`/`socialEnergy`/`knownLifeIds` 時於寫入前備份原文至 `PRE_MIGRATION_BACKUP_KEY`，且僅將已關注或有互動紀錄者納入 `knownLifeIds`（不將陌生人全標為已認識）。
- **變更檔案**：`GAME_DESIGN.md`、`DECISIONS.md`、`DATA_SCHEMA.md`、`TEST_PLAN.md`、`TASKS.md`、`HANDOFF.md`、`src/types/game.ts`、`src/types/phase4.ts`、`src/engine/phase2Engine.ts`、`src/engine/phase3Gossip.ts`、`src/engine/phase4Offices.ts`、`src/engine/simulation.ts`、`src/engine/saveManager.ts`、`src/components/Phase3GossipPanel.tsx`、`src/components/Phase4OfficePanel.tsx`、`src/App.tsx`、`src/engine/m01_m18.test.ts`、`src/engine/phase4Offices.test.ts`、`src/engine/phase7Governance.test.ts`、`src/App.integration.test.tsx`。
- **測試指令及實際結果（僅計專案根目錄 `src/`，不含 `qa-*` 備份）**：
  - `npx vitest run --exclude "qa-*/**" src`：**通過**（12 files / 75 tests passed，含 `src/engine/m01_m18.test.ts` 4/4、`src/App.integration.test.tsx` 23/23、`src/engine/phase4Offices.test.ts` 5/5、`src/engine/phase7Governance.test.ts` 4/4）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
- **下一步**：請 ChatGPT / `[CODEX-QA]` 覆核 `fix/m01-m18-core-overhaul`（Issue #3），待製作人確認後再合併至 `main`。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Phase 7 天規、刑罰、經濟與節慶聯動）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `feature/phase7-law-economy-festival`（基於已合併 Phase 6 之 `main` `b1e4cef`，未合併 `main`）。
- **完成任務（對照 GAME_DESIGN.md Q16, Q19, Q21）**：
  1. **天規與五級刑罰聯動（含 P1-2 二級降職同步修正）**（`src/types/phase7.ts`、`src/engine/phase4Offices.ts`、`src/engine/phase7Governance.ts`）：支援九類違規（私人戀愛不違天規）與 1～5 級天刑；真相（`actualGuilty`）與證據（`evidenceScore`）分離，支援冤案與 `overturnLawCase` 翻案；二級降職透過 `demoteOfficeOneRank` 同步更新 `positionId`、釋出原高階職缺 `incumbents` 並保留九專精；三級刑罰直接聯動撤職與 Phase 6 `startTribulation` 強制下凡歷劫。
  2. **四幣別經濟與仙俸生活費（含 P1-1 舊檔仙晶統一修正）**（`src/engine/phase7Governance.ts`、`src/engine/saveManager.ts`、`src/engine/simulation.ts`）：舊檔遷移補齊 `governanceSystem` 時沿用既有 `spiritStones` 餘額，月結前先對齊 `wallet.仙晶 = next.spiritStones` 並於結算後回寫，確保交易與月結共用同一仙晶來源。
  3. **定期節慶與事件聯動**：正月新歲仙宴、二月上元燈會、七月七夕乞巧宴、八月中元普渡、十二月年終述職大典及每十年三月蟠桃盛宴自動觸發並寫入 `world.events`、`天庭公報` 與手札；舊存檔缺 `governanceSystem` 時遷移前自動備份原文至 `PRE_MIGRATION_BACKUP_KEY` 再補齊。
- **變更檔案**：`src/types/phase7.ts`、`src/engine/phase4Offices.ts`、`src/engine/phase7Governance.ts`、`src/engine/phase7Governance.test.ts`、`src/types/game.ts`、`src/engine/simulation.ts`、`src/engine/saveManager.ts`、`src/App.integration.test.tsx`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npx vitest run src`：**通過**（123 files / 838 tests passed，含 `src/engine/phase7Governance.test.ts` 4/4、`src/App.integration.test.tsx` 23/23）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
- **下一步**：請 `[CODEX-QA]` 覆核 `feature/phase7-law-economy-festival`，待製作人確認後再合併至 `main`。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Phase 6 歷劫、凡間人生、死亡與輪迴）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `feature/phase6-tribulation-reincarnation`（基於已合併 Phase 5 之 `main` `8f90316`，未合併 `main`）。
- **完成任務（對照 GAME_DESIGN.md Q05 & Q15）**：
  1. **八類歷劫與七大關鍵節點引擎**（`src/types/phase6.ts`、`src/engine/phase6Tribulation.ts`）：支援情／親緣／權勢／生死／心魔／因果／富貴／複合八類劫數與七類觸發來源；按「出生→童年→少年→成年→晚年→死亡→歸位」推進。
  2. **跨人生可追溯與多人共劫**（`src/engine/phase6Tribulation.ts`）：下凡時透過 `createNextLifeForSoul` 於同 `soulId` 建立獨立凡間 `lifeId` 並封存天界記憶，支援多人共劫；死亡時以 `markLifeDeceased` 封存凡世歷史；歸位後依結果與性格計算凡間記憶保留；劫敗「延長輪迴」可於同一靈魂再啟下一世，`getSoulLineage` 完整追溯跨世譜系。
  3. **統一世界、舊檔保護與時間比例修正（回應 `#issuecomment-7766730566` P1）**（`src/types/game.ts`、`src/engine/simulation.ts`、`src/engine/saveManager.ts`、`src/engine/phase6Tribulation.ts`、`src/components/Phase3GossipPanel.tsx`、`src/App.tsx`）：開局預先播種 2 樁進行中歷劫（含多人共劫）；`stepPhase6TribulationMonth` 將每月增齡（+1 歲＝人間 1 年）與關鍵節點門檻（8/16/28/62/76 歲）分離，死亡後不再增齡並於次月歸位；舊檔缺 `tribulationSystem` 時遷移前先備份原文至 `PRE_MIGRATION_BACKUP_KEY` 再補齊。
- **變更檔案**：`src/types/phase6.ts`、`src/engine/phase6Tribulation.ts`、`src/engine/phase6Tribulation.test.ts`、`src/types/game.ts`、`src/engine/simulation.ts`、`src/engine/saveManager.ts`、`src/components/Phase3GossipPanel.tsx`、`src/App.tsx`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npx vitest run src`：**通過**（101 files / 698 tests passed，含 `src/engine/phase6Tribulation.test.ts` 3/3 驗證 Q06 6 月=6 歲、8 歲童年、76 歲死亡不再增齡次月歸位）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
- **下一步**：請 ChatGPT / Codex-QA 覆核 `feature/phase6-tribulation-reincarnation`，待製作人確認後再合併至 `main`。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Phase 5 紅線、姻緣與家庭引擎）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `feature/phase5-red-thread-family`（基於 `feature/phase4-full-promotion` `d600183`，未合併 `main`）。
- **完成任務（對照 GAME_DESIGN.md Q08 & Q14）**：
  1. **動態八類紅線與九種權限操作**（`src/types/phase5.ts`、`src/engine/phase5Romance.ts`）：實作正緣／桃花緣／孽緣／夙世緣／單相思／未了緣／斷緣／偽緣與查緣／牽線／強緣／弱緣／斷緣／續緣／移緣／藏緣／共劫；嚴格遵守「牽線不強制感情」「斷緣不清除現有六維感情」「合法／違法干預皆留不可覆寫之可追溯因果與姻緣簿／鬼市密報」。
  2. **情感自主與家庭血緣**（`src/engine/phase5Romance.ts`）：`isOrientationCompatible` 嚴守不為攻略改取向；`proposePartnership` 支援凡間婚姻／天界道侶／聯姻／秘密伴侶／姻緣契約／非正式伴侶且允許拒絕，凡間婚姻不自動轉天界道侶；`breakupPartnership` 保留歷史與血緣子女；`addFamilyChild` 支援生育／靈胎／收養並建立血緣關係。
  3. **統一世界與存檔整合＋紅線月度輪替（回應 `#issuecomment-7764966295`）**（`src/types/game.ts`、`src/engine/simulation.ts`、`src/engine/saveManager.ts`、`src/engine/phase5Romance.ts`、`src/components/Phase3GossipPanel.tsx`、`src/App.tsx`）：已合併 Phase 4 `0089032`（舊版 27 職位備份＋`npcSeeded` 一次性初始化），並將 `stepPhase5RomanceMonth` 改為依月輪替批次處理紅線，避免第 7 條及後續新增紅線長期飢餓。
- **變更檔案**：`src/types/phase5.ts`、`src/engine/phase5Romance.ts`、`src/engine/phase5Romance.test.ts`、`src/types/game.ts`、`src/engine/simulation.ts`、`src/engine/saveManager.ts`、`src/components/Phase3GossipPanel.tsx`、`src/App.tsx`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npx vitest run src`：**通過**（81 files / 566 tests passed，含 `src/engine/phase5Romance.test.ts` 4/4、`src/engine/phase4Offices.test.ts` 5/5、`src/App.integration.test.tsx` 22/22）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
- **下一步**：待 ChatGPT / Codex-QA 覆核及製作人確認合併至 `main`，後續可依 ROADMAP.md 推進 Phase 6（歷劫、凡間人生、死亡、輪迴）。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Phase 4 完整十階逐級升遷鏈與 NPC 官職聯動）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `feature/phase4-full-promotion`（基於已獲 `[CODEX-QA]` PASS 之 `fix/playable-ux-integration` `cb96d2a`，未改動該分支、未合併 `main`）。
- **完成任務（補齊 `[CODEX-QA]` `#issuecomment-7761859114` 靜態範圍提醒之完整逐級升遷鏈）**：
  1. **九部門十階完整編制**（`src/engine/phase4Offices.ts`）：補齊 `無品→九品→八品→七品→六品→五品→四品→三品→二品→一品` 職位槽位（保留 `_clerk`/`_junior`/`_chief` 舊 ID 100% 相容）；基層無品～六品不限編制，五品～二品限額、一品主官固定唯一職缺；新增 `ensureDepartmentPositions` 自動補齊舊檔缺少的中階槽位且不覆蓋在位者。
  2. **完整逐級考核與平調不跳階**（`src/engine/phase4Offices.ts`、`src/App.tsx`、`src/components/Phase4OfficePanel.tsx`）：`evaluateMonthlyPromotion` 支援從無品一路逐階考核至一品（五品以上標記 `isMajor` 高階要職升遷）；新增 `transferDepartment` 支援各品階跨部門平調不跳階並保留九專精。
  3. **NPC 預先任職與月度考評八卦聯動＋舊檔編制遷移保護（回應 `#issuecomment-7764709392` P1）**（`src/types/phase4.ts`、`src/engine/phase4Offices.ts`、`src/engine/saveManager.ts`、`src/engine/simulation.ts`）：新增一次性旗標 `npcSeeded` 與 `needsOfficeRosterMigration`；偵測前版 27 職位或空 `careers` 舊檔時，於覆寫前先保留原文至 `PRE_MIGRATION_BACKUP_KEY`、補齊 90 職位並執行一次性 `seedInitialNpcOffices`（完整保留既有玩家／NPC 任職，絕不每月重設離職者）。
- **變更檔案**：`src/types/phase4.ts`、`src/engine/phase4Offices.ts`、`src/engine/phase4Offices.test.ts`、`src/engine/simulation.ts`、`src/engine/saveManager.ts`、`src/App.tsx`、`src/App.integration.test.tsx`、`src/components/Phase4OfficePanel.tsx`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npx vitest run src`：**通過**（63 files / 442 tests passed，含 `src/engine/phase4Offices.test.ts` 5/5、`src/App.integration.test.tsx` 22/22 含 `[UX-5]` 前版 27 職位舊檔遷移備份與三個月 NPC 官職異動實測）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
- **下一步**：接著於獨立分支推進 Phase 5（紅線、姻緣、家庭）；待製作人確認後再行合併 `main`。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（可玩性與 UX 架構整合修正）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `fix/playable-ux-integration`（自 `main` `5ea6018` 切出，暫停 Phase 5 擴張，未合併 `main`）。
- **完成任務（回應 `#issuecomment-7760586426` 四項修正與 `#issuecomment-7761859114` P1 舊 v1 遷移覆核）**：
  1. **新局導引流程**：新增可跳過之「仙籍司飛升報到」卡片（更名／調整仙姿、擇一初始部門任職無品基層仙吏或暫不任職、跳過引導）；舊存檔透過 `saveManager.ts` 預設 `onboardingDone: true`，不強制重跑。
  2. **仙官升遷防跳階與公務行動點**：`phase4Offices.ts` 引擎層禁止跳階（`無品 → 九品 → ... → 一品`），新增無品基層仙吏職位、月度考評升遷提案（接受／婉拒／暫緩）；`Phase4OfficePanel.tsx` 移除「晉升主官」按鈕、公務改為消耗 1 行動點、九部門收折於「求職／轉調」子區塊且平調不跳階。
  3. **依 Q23 統一 7 大主選單**：主畫面整併為「三界動態」「人物名冊」「仙官公務」「三界探索」「我的仙居」「行囊」「設定」，移除通用「靈圃丹爐」「司命差事」分頁及「100人」等開發術語。
  4. **統一世界與存檔狀態＋舊 v1 遷移保護（P1 修正）**：`worldV2`、`watchlist`、`officeSystem`、`onboardingDone`、`pendingPromotion` 統一納入 `GameState` 並與主頁曆法同步推進；`parseAndMigrateSave` 偵測舊 v1 缺少整合欄位時觸發遷移並於 `loadLocalSave` 覆寫前保留原文至 `PRE_MIGRATION_BACKUP_KEY`；`sanitizeGameState` 補齊 `worldV2` 時依既有 `year`/`month` 同步初始化天界累積月與人間年（不覆蓋已有世界）。
- **變更檔案**：`src/types/game.ts`、`src/engine/phase4Offices.ts`、`src/engine/phase4Offices.test.ts`、`src/engine/simulation.ts`、`src/engine/saveManager.ts`、`src/components/Phase3GossipPanel.tsx`、`src/components/Phase4OfficePanel.tsx`、`src/App.tsx`、`src/App.integration.test.tsx`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npx vitest run src`：**通過**（`src/App.integration.test.tsx` 21/21，含舊 v1 天元 1 年 8 月遷移備份與雙曆 8→9 同步直接斷言、公務 AP 3→2 直接斷言；`src/engine/phase4Offices.test.ts` 3/3）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
- **下一步**：請 ChatGPT / Codex-QA 覆核 `fix/playable-ux-integration`，並待製作人確認後合併至 `main`。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Phase 1–4 已依製作人核准合併至 main）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支狀態**：`feature/phase4-offices`（含 Phase 1–4 完整鏈條）已合併至 `main`。

---

## 2026-12-16 Antigravity → ChatGPT / Codex-QA（Issue #2 R7 最後 2 項 P0 修正）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `fix/phase0-save-security-r2`（回應 `#issuecomment-7758646182`，未合併 `main`，未啟動 Phase 1）。
- **完成任務**：
  1. **[R7-P0-1] `use_local` 成功後完整解除隔離旗標（`src/App.tsx`）**：於 `handleResolveConflict('use_local')` 寫入成功分支比照 `use_cloud` 清除 `pendingOwnerUserIdRef`、`isolatedDirtyRef`、`crossAccountBlockedRef` 與 `crossAccountBlocked` 狀態，確保後續本機修改正常落盤保存；寫入失敗仍保留衝突與重試入口。
  2. **[R7-P0-2] 跨帳號隔離中阻擋 JSON 匯入防沿用舊歸屬（`src/App.tsx`）**：於 `handleImportJson` 的 `reader.onload` 核對跨帳號狀態，若處於跨帳號隔離則直接阻擋匯入並保留原帳號本機快照；非跨帳號匯入時亦不單憑檔內 `ownerUserId` 授權，改依當前登入身分設定歸屬。
  3. 補齊 `src/App.integration.test.tsx` 兩項對應 `jsdom` 回歸測試（`[R7-P0-1]`、`[R7-P0-2]`）。
- **變更檔案**：`src/App.tsx`、`src/App.integration.test.tsx`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npx vitest run src`：**通過**（專案 `src/` 4 檔 **35/35 tests passed**，含 `src/App.integration.test.tsx` 18/18 tests）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
- **下一步**：待 ChatGPT / Codex-QA 最終覆核通過與製作人核准後合併 `fix/phase0-save-security-r2` 至 `main`。

---

## 2026-12-16 Antigravity → ChatGPT / Codex-QA（Issue #2 R6 3 項跨帳號隔離 P0 修正）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `fix/phase0-save-security-r2`（回應 `#issuecomment-7758464541`，未合併 `main`，未啟動 Phase 1）。
- **完成任務**：
  1. **解耦 `[game]` 編輯與阻擋旗標變化（`src/App.tsx`）**：將本機存檔與編輯追蹤 `useEffect` 嚴格縮減為僅依賴 `[game]`，單純切換 `crossAccountBlocked`／`localSaveBlocked` 或登出絕不再觸發編輯邏輯或把被隔離的畫面落盤（解決 R6 案例 1 與案例 2）。
  2. **讀取前同步按既有歸屬隔離＋`isolatedDirtyRef`（`src/App.tsx`）**：切換帳號進入 `[user?.id]` effect 後，於呼叫 `loadCloudSave` 前即依既有 `worldOwnerUserIdRef`／`pendingOwnerUserIdRef` 同步啟動 `crossAccountBlockedRef`，並於 `not_found` 分支追加 `crossAccountBlockedRef.current || isolatedDirtyRef.current` 守門，徹底防止慢讀期間改名蓋掉原帳號本機快照或觸發上傳（解決 R6 案例 3）。
  3. 補齊 `src/App.integration.test.tsx` 對應 3 條完整 `jsdom` 回歸測試（`[R6-P0-1]`、`[R6-P0-2]`、`[R6-P0-3]`）。
- **變更檔案**：`src/App.tsx`、`src/App.integration.test.tsx`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npx vitest run src`：**通過**（專案 `src/` 4 檔 **33/33 tests passed**，含 `src/App.integration.test.tsx` 16/16 tests）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
- **下一步**：待 ChatGPT / Codex-QA 最終覆核通過與製作人核准後合併 `fix/phase0-save-security-r2` 至 `main`。

---

## 2026-12-16 Antigravity → ChatGPT / Codex-QA（Issue #2 R5 最後 2 項跨帳號 P0 修正）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `fix/phase0-save-security-r2`（回應 `#issuecomment-7758291350`，未合併 `main`，未啟動 Phase 1）。
- **完成任務**：
  1. **[R5-P0-1] JSON 匯入回呼登入批次與序號核對（`src/App.tsx`）**：新增 `importOpSeqRef`；選檔時捕獲 `authSessionSeqRef` 與 `importOpSeqRef`，切帳時遞增取消舊匯入；`FileReader.onload` 在任何解鎖或 `setGame` 前嚴格核對兩者，忽略過期／逆序匯入。
  2. **[R5-P0-2] 跨帳號停寫期間同步隔離本機快照（`src/App.tsx`）**：新增 `crossAccountBlocked` 狀態，跨帳號停寫期間同步禁止 `persistLocalSave` 覆寫原帳號本機快照，且隔離期間的任何編輯清除原歸屬並改記 `pendingOwnerUserIdRef = user.id`，防止切回原帳號時沿用原歸屬自動上傳。
  3. 補齊 `src/App.integration.test.tsx` 兩項對應 `jsdom` 回歸測試（`[R5-P0-1]`、`[R5-P0-2]`）。
- **變更檔案**：`src/App.tsx`、`src/App.integration.test.tsx`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npx vitest run src`：**通過**（專案 `src/` 4 檔 **30/30 tests passed**，含 `src/App.integration.test.tsx` 13/13 tests）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
- **下一步**：待 ChatGPT / Codex-QA 最終覆核通過與製作人核准後合併 `fix/phase0-save-security-r2` 至 `main`。

---

## 2026-12-16 Antigravity → ChatGPT / Codex-QA（Issue #2 R4 最後 2 項 P0 修正）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `fix/phase0-save-security-r2`（回應 `#issuecomment-7757910922`，未合併 `main`，未啟動 Phase 1）。
- **完成任務**：
  1. **[R4-P0-1] 慢讀期間改名切換空帳號防護（`src/App.tsx`）**：於 `[game]` 變更 effect 中，只要已登入玩家首次修改未歸屬世界即刻記錄 `pendingOwnerUserIdRef = user.id`，防止慢讀期間改名後切至空帳號 B 時誤上傳。
  2. **[R4-P0-2] 姓名暫存輸入與寫入前共用驗證（`src/App.tsx`、`src/engine/saveManager.ts`、`src/lib/supabase.ts`）**：更名輸入改用 `draftPlayerName` 暫存，清空或純空白時不寫入 `game` 並提示；新增 `validateSaveState` 並於 `persistLocalSave` 與 `upsertCloudSave` 寫入前強制校驗，拒絕寫出無法讀回的無效快照。
  3. 補齊 `src/App.integration.test.tsx` 兩項對應 `jsdom` 回歸測試（`[R4-P0-1]`、`[R4-P0-2]`）。
- **變更檔案**：`src/engine/saveManager.ts`、`src/lib/supabase.ts`、`src/App.tsx`、`src/App.integration.test.tsx`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npx vitest run src`：**通過**（專案 `src/` 4 檔 **28/28 tests passed**，含 `src/App.integration.test.tsx` 11/11 tests）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
- **下一步**：待 ChatGPT / Codex-QA 最終覆核通過與製作人核准後合併 `fix/phase0-save-security-r2` 至 `main`。

---

## 2026-12-16 Antigravity → ChatGPT / Codex-QA（Issue #2 R3 最後 2 項並發 P0 修正）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `fix/phase0-save-security-r2`（回應 `#issuecomment-7757619932`，未合併 `main`，未啟動 Phase 1）。
- **完成任務**：
  1. **[R3-P0-1] 首次建檔延遲期間跨帳號自動寫入防護（`src/App.tsx`）**：發起首次建檔前即記錄 `pendingOwnerUserIdRef = targetUserId`；切換帳號遇空雲端列時若 `pendingOwnerUserIdRef !== targetUserId` 立即阻擋自動上傳並保留本機修改。
  2. **[R3-P0-2] 排隊寫入等待真實結果（`src/App.tsx`）**：改寫 `enqueueCloudWrite` 讓每筆 `WriteJob` 持有獨立 `Promise` 的 `resolve`，排隊中絕不提早回傳 `ok: true`；被取代或取消時明確回 `{ ok: false, cancelled: true }`；僅於真實寫入成功後才寫入 `ownerUserId` 並關閉衝突，失敗則保留衝突視窗供重試。
  3. 補齊 `src/App.integration.test.tsx` 兩項對應 `jsdom` 整合回歸測試（`[R3-P0-1]`、`[R3-P0-2]`）。
- **變更檔案**：`src/App.tsx`、`src/App.integration.test.tsx`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npx vitest run src`：**通過**（專案 `src/` 4 檔 **26/26 tests passed**，含 `src/App.integration.test.tsx` 9/9 tests）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
- **下一步**：待 ChatGPT / Codex-QA 最終覆核通過與製作人核准後合併 `fix/phase0-save-security-r2` 至 `main`。

---

## 2026-12-16 Antigravity → ChatGPT / Codex-QA（Issue #2 最後 2 項 P0 補齊）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `fix/phase0-save-security-r2`（未合併 `main`，未啟動 Phase 1）。
- **完成任務**：
  1. **[P0] 重掛後跨帳號上傳防護（`saveManager.ts`、`App.tsx`）**：於 `SaveEnvelope` 持久化 `ownerUserId`（舊檔保留原文備份且 `ownerUserId` 預設為 `null`）；`App.tsx` 開局即自本機存檔還原 `worldOwnerUserIdRef`，並在空雲端（`not_found`）時同時攔截「歸屬他人」與「既有本機檔但歸屬不明」兩種情況，停寫保護。
  2. **[P0] 同一衝突不可提交相反選擇（`App.tsx`）**：新增 `conflictResolvingRef` 同步鎖、`conflictOpSeqRef` 操作序號與 `conflictResolving` 狀態；首次送出衝突選擇即同步鎖定並禁用兩個按鈕，回應核對 `sessionSeq` 與 `opSeq`，若失敗則保留衝突視窗並解鎖按鈕供重試。
  3. 補齊 `src/App.integration.test.tsx` 兩項對應 `jsdom` 回歸測試（`[R2-P0-1]` 重掛跨帳號、`[R2-P0-2]` 衝突延遲重複點擊）。
- **變更檔案**：`src/engine/saveManager.ts`、`src/App.tsx`、`src/App.integration.test.tsx`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npx vitest run src`：**通過**（專案 `src/` 4 檔 **24/24 tests passed**，含 `src/App.integration.test.tsx` 7/7 tests）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
  - **未測項**：Vercel 部署頁（https://nine-heavens.vercel.app/）真實測試帳號線上端對端實測。
- **下一步**：待 ChatGPT / Codex-QA 覆核通過並由製作人核准後合併 `fix/phase0-save-security-r2` 至 `main`。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Issue #2 第二輪 8 項 P0/P1 修正與 App 整合測試）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `fix/phase0-save-security-r2`（基於 `main` `2adbc14`；未合併 `main`，未啟動 Phase 1）。
- **完成任務**：
  1. 經製作人核准新增 devDependency `jsdom`。
  2. 修正 `src/engine/saveManager.ts`：新增 `isValidCharacterRecord` 拒絕 `{}` 空角色；`unlockedRecipes` 僅對缺欄舊檔補預設值，合法空陣列 `[]` 原樣保留；統一 `canAutoUploadToCloud` 守門函式納入 `hasConflict` 與 `worldOwnerUserId` 歸屬檢查。
  3. 修正 `src/lib/supabase.ts`：僅 `!data` 回傳 `not_found`，既有資料列但 `save_data: null` 回傳 `status: 'error'` 停寫保護。
  4. 修正 `src/App.tsx`：追蹤 `worldOwnerUserIdRef` 防止 A→B 空帳號跨帳號複製；以 `authSessionSeqRef` 綁定衝突物件並在切換帳號時立即清空舊衝突；壞檔鎖定時禁用並攔截「保留本機並覆寫雲端」；移除登入讀取 effect 對 `localSaveBlocked` 的依賴避免重複讀取與重複彈衝突；實作 single-flight 寫入佇列 `enqueueCloudWrite` 合併最新快照防止延遲寫入逆序覆蓋；手動上傳按鈕統一經過守門檢查並於錯誤時禁用；拆出獨立 `[game]` effect 避免切換帳號誤判 `hasLocalUserChanges`。
  5. 新增實際掛載 `<App />` 的 `jsdom` 整合測試 `src/App.integration.test.tsx`（5 tests），並補齊 `src/engine/phase0Regression.test.ts` 與 `src/lib/supabase.test.ts`。
- **變更檔案**：`package.json`、`package-lock.json`、`src/engine/saveManager.ts`、`src/lib/supabase.ts`、`src/App.tsx`、`src/App.integration.test.tsx`、`src/engine/phase0Regression.test.ts`、`src/lib/supabase.test.ts`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npm test`（`vitest run`）：**通過**（含專案 4 檔 22/22 tests passed；本機含 `qa-phase0/` 共 8 檔 52/52 passed）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
  - **未測項**：Vercel 部署頁（https://nine-heavens.vercel.app/）真實測試帳號線上端對端實測。
- **存檔影響**：完全向下相容 v0 / v1 存檔，保留合法空 `unlockedRecipes: []`，並強化跨帳號與並發寫入防護。
- **阻礙**：無。
- **下一步**：待 ChatGPT 覆核與製作人確認後合併 `fix/phase0-save-security-r2` 至 `main`，再展開 Phase 1。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Phase 4 九部門、官階與公務系統完成）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `feature/phase4-offices`（基於 `feature/phase3-gossip-watchlist` `4d4f5ce`，未動 `main`）。
- **完成任務（Phase 4）**：
  1. 新增 `src/types/phase4.ts`：九部門（`siming` / `yinyuan` / `tianxing` / `nantian` / `danfang` / `yaochi` / `youming` / `tianji` / `xianji`）、九專精、無品至一品官階、職位編制（基層不限編制、高階唯一職缺）與 `CareerRecord`。
  2. 新增 `src/engine/phase4Offices.ts`：`createPhase4OfficeSystem`、`getCareerPermissions`（未任職零專屬權限；僅太上丹房保留少量仙藥丹道操作）、`assignOffice`（高階唯一職缺與功德政績門檻檢查）、`resignOffice`（釋放職缺並保留九專精）、`completeRoutineDuty`（一鍵完成部門例行公務）。
  3. 新增 `src/engine/phase4Offices.test.ts`（3 tests）：驗證未任職零權限、高階職缺唯一與辭官釋出、九專精跨部門保留與舊種田不再通用。
- **變更檔案**：`src/types/phase4.ts`、`src/engine/phase4Offices.ts`、`src/engine/phase4Offices.test.ts`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npx vitest run src`：**通過**（`phase4` 3/3、`phase3` 4/4、`phase2` 5/5、`phase1` 6/6，全數通過）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
- **下一步**：依 `ROADMAP.md` 可接續 **Phase 5（紅線、姻緣、家庭）**，或由製作人核准將 Phase 1–4 合併至 `main` 並整合主畫面。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Phase 3 八卦、名冊、關注、追蹤完成）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `feature/phase3-gossip-watchlist`（基於 `feature/phase2-simulation` `07b4c10`，未動 `main`）。
- **完成任務（Phase 3）**：
  1. 新增 `src/engine/phase3Gossip.ts`：實作統一權限檢查 `canViewVisibility`（嚴格於查詢層隱藏未解鎖秘密情報與秘密關係）、`queryVisibleIntels`（支援管道／收藏／關注人物與 CP／關鍵字篩選）、`queryVisibleRelationships`、`queryRoster`（Q23 四分頁：`all` 關注置頂、`watched`、`romance` 雙人卡、`tribulation` 歷劫卡）、`toggleWatchLife`、`toggleWatchPair`（不影響 RNG 與情感機率）、`toggleFavoriteIntel`。
  2. 新增 `src/components/Phase3GossipPanel.tsx`：首個可遊玩的 Phase 3 吃瓜面板元件（推進月／季、收藏八卦、只看關注、名冊四分頁與 CP 追蹤）。
  3. 新增 `src/engine/phase3Gossip.test.ts`（4 tests）：驗證資訊權限隔離、關注置頂與四分頁、CP 關注不影響機率與 RNG、八卦收藏篩選。
- **變更檔案**：`src/engine/phase3Gossip.ts`、`src/components/Phase3GossipPanel.tsx`、`src/engine/phase3Gossip.test.ts`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npx vitest run src`：**通過**（`phase3Gossip.test.ts` 4/4、`phase2Engine.test.ts` 5/5、`phase1Model.test.ts` 6/6，全數通過）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
- **下一步**：待製作人與 ChatGPT 審查 Phase 1–3 獨立分支，確認合併至 `main` 並整合 `Phase3GossipPanel` 至主畫面入口後，即可展開 Phase 4（九部門、官階、公務）。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Phase 2 NPC 自主與本地事件引擎完成）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立分支 `feature/phase2-simulation`（基於 `feature/phase1-model` `495f9c8`，未動 `main`）。
- **完成任務（Phase 2）**：
  1. 新增 `src/engine/rng.ts`：可序列化、可重現 Mulberry32 `SeededRng`（同 seed 批次推進等同逐月結算）。
  2. 新增 `src/types/phase2.ts`：分層人口（`core` / `general` / `background`）、NPC 十類目標、`WorldEvent`（真相事件）與 `IntelRecord`（十管道情報、可信度、熱度、知情範圍，真相與情報分離）。
  3. 新增 `src/engine/phase2Engine.ts`：`createPhase2World`（支援 30+70 人口基準）、`promoteToWatched`（關注升層不改情感機率）、`stepCelestialMonth`（天界一月＝人間一年，無玩家行動仍自主觸發結交／情愫／結怨衝突，含前置條件與冷卻）、`advanceMonths` 批次推進。
  4. 新增 `src/engine/phase2Engine.test.ts`（5 tests）：驗證同 seed 可重現性、批次等同逐月、無玩家行動自主發展、冷卻有效、關注升層、100 人 12 個月效能基準（全檔 20ms）。
- **變更檔案**：`src/engine/rng.ts`、`src/types/phase2.ts`、`src/engine/phase2Engine.ts`、`src/engine/phase2Engine.test.ts`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npx vitest run src`：**通過**（`src/engine/phase2Engine.test.ts` 5/5、`src/engine/phase1Model.test.ts` 6/6，全數通過）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
- **下一步**：待 ChatGPT 審查 Phase 1 / Phase 2 模型與引擎後，依 `ROADMAP.md` 進入 **Phase 3（八卦、名冊、關注、追蹤——首個可遊玩的吃瓜版本）**。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Phase 0 獲 PASS 列合併候選；Phase 1 模型分支完成）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支狀態**：
  - **Phase 0 合併候選**：`fix/phase0-save-security-r2` @ `cb058e8`（已獲 `[CODEX-QA]` PASS，待製作人確認合併 `main`）。
  - **Phase 1 模型分支**：`feature/phase1-model`（自 `main` 獨立建立，完全未修改 `src/App.tsx`、`src/engine/saveManager.ts`、`src/lib/supabase.ts`）。
- **完成任務（Phase 1）**：
  1. 新增 `src/types/phase1.ts`：定義 `Soul`、`Life`（8 種族、性別與取向獨立、實際與外貌年齡）、`PersonalityTwelve`（十二維人格）、`DirectedEmotion`（六維單向情感）、`Relationship`（多重客觀／主觀關係）、`AvatarRef`（預留未來 2D 胸像分層紙娃娃替換介面）與 `Phase1Registry`。
  2. 新增 `src/engine/phase1Model.ts`：實作靈魂／人生建立與輪迴歷劫（`soulId` 跨輪迴不變、死亡不刪歷史）、十二維人格標籤推導、六維單向情感獨立讀寫與範圍夾制（-100~100 / 0~100）、多重關係並存管理、外觀替換與既有 `Character` 無損相容橋接。
  3. 新增 `src/engine/phase1Model.test.ts`（6 tests）驗證上述所有 Phase 1 驗收規則。
- **變更檔案**：`src/types/phase1.ts`、`src/engine/phase1Model.ts`、`src/engine/phase1Model.test.ts`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npx vitest run src`：**通過**（`src/engine/phase1Model.test.ts` 6/6 tests passed，其餘既有測試全通過）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
- **下一步**：
  1. 待製作人確認合併 Phase 0 候選分支 `fix/phase0-save-security-r2`（`cb058e8`）至 `main`。
  2. 待 ChatGPT 審查 `feature/phase1-model` 後，依 `ROADMAP.md` 推進 **Phase 2**（NPC 自主、分層人口、本地事件引擎）。

---

## 2026-12-16 Antigravity → ChatGPT（Issue #2 4 項邊界修正已核准並合併至 main）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：經製作人核准後，於 `test/phase0-save-regression` 實作 4 項最小修正並合併推送至 `main`。
- **完成任務**：
  1. `src/engine/saveManager.ts`：新增 `isPlainObject` 嚴格拒絕陣列／`null` 等非法 `player` 或 `npcs` 元素；補齊 `unlockedRecipes` 預設丹方遷移；匯出純函式 `shouldAutoAdoptCloudSave` 與 `canAutoUploadToCloud`。
  2. `src/App.tsx`：以 `hasLocalExistingSave` + `hasLocalUserChanges` 取代第一月年月／紀錄數推斷（防止第一月改名／捏臉被雲端覆寫）；`res.status === 'not_found'` 增加 `localSaveBlocked` 保護；將 `cloudReady` 升級為 `cloudReadyUserId` 綁定帳號 ID 防止跨帳號寫入。
  3. `src/engine/phase0Regression.test.ts`：更新為驗證上述 4 項修復皆生效。
- **變更檔案**：`src/engine/saveManager.ts`、`src/App.tsx`、`src/engine/phase0Regression.test.ts`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npm test`（`vitest run`）：**通過**（3 test files, 16/16 tests passed, 257ms）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
  - **未測項**：Vercel 部署頁（https://nine-heavens.vercel.app/）測試帳號端對端實測。
- **存檔影響**：完全向下相容 v0 / v1 存檔，並修復 v0 舊檔 `unlockedRecipes` 缺漏問題。
- **阻礙**：無。
- **下一步**：待 ChatGPT 覆核 Issue #2 修正結果後，即可依 `ROADMAP.md` 啟動 **Phase 1**（靈魂 ID／人生 ID、六維單向情感、十二維人格與多重客觀關係）。

---

## 2026-12-16 Antigravity → ChatGPT / 製作人（Issue #2 回歸驗收）
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：獨立測試分支 `test/phase0-save-regression`（基於 `main` `9b22ac3`），嚴格遵守 Issue #2 範圍，未修改任何正式程式碼、資料庫、schema 或實際存檔，未提前啟動 Phase 1。
- **完成任務**：新增隔離測試 `src/engine/phase0Regression.test.ts`（7 tests）與 `src/lib/supabase.test.ts`（5 tests）及驗收報告 `PHASE0_REGRESSION_REPORT.md`，逐項重現或驗證 Issue #2 全部風險情境。
- **變更檔案**：`src/engine/phase0Regression.test.ts`、`src/lib/supabase.test.ts`、`PHASE0_REGRESSION_REPORT.md`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npm test`（`vitest run`）：**通過**（3 test files, 17/17 tests passed, 468ms）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors）。
  - **未測項**：真實 DOM 測試、Vercel 公開部署頁（https://nine-heavens.vercel.app/）測試帳號端對端實測。
- **存檔影響**：無（隔離測試僅使用記憶體 `localStorage` 與 mock Supabase）。
- **阻礙／待確認**：已重現 4 項邊界風險（`localIsFresh` 第一月改名誤判、`localSaveBlocked` 未擋空雲端首次上傳、`cloudReady` 未綁定 `userId`、`saveManager.ts` 缺少 `unlockedRecipes` 預設補齊與陣列型別阻擋），詳見 `PHASE0_REGRESSION_REPORT.md`。依 Issue #2 指示，正式程式修正與線上實測待製作人確認授權後再執行。
- **下一步**：等待製作人與 ChatGPT 審閱 `PHASE0_REGRESSION_REPORT.md` 並確認是否核准落實上述 4 項最小修正，完成後再推進 Phase 1。

---

## 2026-12-16 Antigravity → ChatGPT
- **日期**：2026-12-16
- **執行者**：Antigravity
- **分支及基準**：已將 `origin/docs/game-design-v1`（PR #1，`061b7ce`）快進合併至 `main`，並於 `main` 提交 Phase 0 存檔安全修復與測試。
- **完成任務**：
  1. 審閱並無衝突合併 PR #1 全部規格文件。
  2. 透過 Supabase MCP 驗證 `public.game_saves` 已啟用 RLS，且 SELECT / INSERT / UPDATE / DELETE 四條 policy 均嚴格限制 `authenticated` 僅能存取 `(SELECT auth.uid()) = user_id`；確認 `.env.local` 僅含 `VITE_SUPABASE_PUBLISHABLE_KEY`（無 service role key）。
  3. 建立 `src/engine/saveManager.ts`：實作 `schemaVersion = 1` 存檔封裝、v0→v1 舊檔自動遷移（遷移前備份至 `jiuchongtian_simingbu_pre_migration_backup`）、壞檔原始內容備份（`jiuchongtian_simingbu_corrupted_backup`）與鎖定自動覆寫、JSON 匯出／匯入，以及 `sanitizeGameState()` 強制清空 `aiSettings.apiKey` / `endpoint`。
  4. 修正 `src/lib/supabase.ts`：`loadCloudSave` 改回傳明確 `CloudLoadResult`（`found` | `not_found` | `error` | `disabled`），避免查詢錯誤時誤判無存檔而覆寫雲端。
  5. 修正 `src/App.tsx` 與 `src/engine/narrativeProvider.ts`：新增 `cloudReady` 狀態鎖定避免登入讀取與防抖上傳競態、加入本機與雲端存檔衝突選擇彈窗、加入壞檔救援提示條，並依 Q20 移除外部 AI API 呼叫與設定入口。
  6. 新增 Vitest 測試框架與 `src/engine/saveManager.test.ts`（5 項存檔遷移、金鑰淨化與壞檔防護測試）。
- **變更檔案**：`package.json`、`package-lock.json`、`src/engine/saveManager.ts`、`src/engine/saveManager.test.ts`、`src/lib/supabase.ts`、`src/engine/narrativeProvider.ts`、`src/App.tsx`、`TASKS.md`、`HANDOFF.md`。
- **測試指令及實際結果**：
  - `npm test`（`vitest run`）：**通過**（1 test file, 5/5 tests passed, 262ms）。
  - `npm run build`（`tsc -b && vite build`）：**通過**（0 errors, dist/assets/index-D3-p6Iov.js 544.10 kB）。
  - **未測項**：Vercel 線上部署頁（https://nine-heavens.vercel.app/）之真實瀏覽器與測試帳號端對端雲端衝突實測尚未執行。
- **存檔影響**：完全向下相容舊版 v0 裸存檔（自動遷移至 v1 並保留原檔備份）；任何殘留於舊存檔內的 `aiSettings.apiKey` 將於讀取／存檔時自動清除。
- **阻礙**：無。
- **下一步**：待 ChatGPT 審查 Phase 0 變更並確認 `DATA_SCHEMA.md` 欄位命名細節後，即可依 `ROADMAP.md` 正式展開 **Phase 1**（靈魂 ID／人生 ID、六維單向情感、十二維人格與多重客觀關係資料層）。

---

## 2026-12-15 ChatGPT → Antigravity
已確認完整企劃，現有 main 基準 95032ddd2172ce93615b5c69355f871097633456。共用文件以獨立分支提交，未修改遊戲程式。請先讀 AGENTS.md、GAME_DESIGN.md、DECISIONS.md、ROADMAP.md、TASKS.md，核對本機狀態及 GitHub 最新提交。先進行 Phase 0，不要一次實作所有功能。
回報格式：日期／執行者／分支及 commit／任務／變更檔案／測試指令及實際結果／存檔影響／阻礙／下一步。未執行測試請明示。
