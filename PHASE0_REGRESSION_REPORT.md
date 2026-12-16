# Phase 0 存檔回歸驗收報告（Issue #2）

- **對應 Issue**：#2 `[GPT-REVIEW] P0 Phase 0 存檔回歸驗收：隔離測試與風險重現`
- **基準 Commit**：`9b22ac3`（`main`）
- **測試分支**：`test/phase0-save-regression`（**未修改任何正式程式碼、實際存檔、資料庫或 schema**）
- **測試檔案**：
  - `src/engine/saveManager.test.ts`（既有 5 tests）
  - `src/engine/phase0Regression.test.ts`（新增 7 tests，使用記憶體 `localStorage` stub 與合成 fixture）
  - `src/lib/supabase.test.ts`（新增 5 tests，使用 `vi.mock('@supabase/supabase-js')`）

## 一、測試指令與實際結果
- `npm test`（`vitest run`）：**通過**（3 test files, 17/17 tests passed, 468ms）。
- `npm run build`（`tsc -b && vite build`）：**通過**（0 errors, `dist/assets/index-D3-p6Iov.js` 544.10 kB）。

## 二、逐項風險重現與驗收結果
| 編號 | 驗收項目 | 結果 | 具體發現 |
|---|---|---|---|
| 1 | 第一月已有進度（`App.tsx L124-137`） | **已重現風險** | 玩家在天元 1 年 1 月改名、捏臉（未新增 chronicle 紀錄）時，`year === 1 && month === 1 && chronicle.length <= 1` 仍為 `true`，會誤判為全新開局並直接以雲端覆寫本機進度。 |
| 2 | 壞檔狀態（`App.tsx L111-165`） | **已重現部分風險** | `loadLocalSave()` 已正確將壞檔備份至 `CORRUPTED_BACKUP_KEY` 且 `localSaveBlocked = true` 成功阻止本機覆寫；**但**登入空雲端帳號（`status === 'not_found'`）時未檢查 `localSaveBlocked`，會將初始化的新局直接上傳至雲端。 |
| 3 | 帳號切換與延遲回應（`App.tsx L95-165`） | **已重現設計缺口** | `useEffect` 內的 `active` flag 可阻擋過期讀取回寫，但 `cloudReady` 為單一 boolean 未綁定 `user.id`，在快速切換帳號或 `handleResolveConflict` 期間缺乏 `cloudReadyUserId === user.id` 的跨帳號防線。 |
| 4 | 讀取錯誤不寫入（`supabase.ts`） | **已驗證通過** | mock `loadCloudSave` 於查詢錯誤、格式損毀皆明確回傳 `{ status: 'error' }`，不與 `not_found` 混淆，且錯誤時不觸發 `upsertCloudSave`。 |
| 5 | 衝突選擇流程（`use_cloud` / `use_local`） | **已驗證通過** | 非第一月初始檔（`localIsFresh === false`）正確進入衝突分支，雙選項收斂語意正確（惟受情境 1 邊界影響）。 |
| 6 | v0 / v1 JSON 往返與異常檔拒絕（`saveManager.ts L104-145`） | **已重現 2 項缺口** | (a) v0 舊檔缺少 `unlockedRecipes` 時，遷移後仍為 `undefined` 未補齊預設丹方；(b) `npcs` 含 `null` 會正確被拒絕，但 `player: []`（陣列）因 `typeof [] === 'object'` 會通過檢查，缺少 `!Array.isArray(rawState.player)` 與 `isPlainObject` 驗證。 |
| 7 | 金鑰淨化（`upsertCloudSave`） | **已驗證通過** | mock `upsertCloudSave` 實測上傳前強制清除 `aiSettings.apiKey` 並將 `enabled` 固定為 `false`。 |

## 三、最小修正建議（待製作人確認後再修改正式程式）
1. **修正 `localIsFresh` 判斷（`src/App.tsx`）**：改以「本機 `localStorage` 原本為空且尚未經過玩家主動修改（新增 `isDirty` flag）」判斷，不再只看 `year === 1 && month === 1 && chronicle.length <= 1`。
2. **壞檔鎖延伸保護雲端上傳（`src/App.tsx`）**：於 `res.status === 'not_found'` 首次上傳前增加 `if (localSaveBlocked) return;` 防護，避免壞檔狀態把空白新局送上雲端。
3. **綁定 `cloudReadyUserId: string | null`（`src/App.tsx`）**：取代單一 boolean `cloudReady`，所有自動／手動上傳與衝突解決均校驗 `cloudReadyUserId === user.id`。
4. **補齊 `saveManager.ts` 驗證與遷移**：
   - 增加 `isPlainObject(v)` 檢查（排除 `Array.isArray` 與 `null`），驗證 `rawState.player` 與 `rawState.npcs` 每個元素皆為純物件。
   - 在 `sanitizeGameState()` 中補齊 `unlockedRecipes: Array.isArray(state.unlockedRecipes) ? state.unlockedRecipes : PILL_RECIPES.map(r => r.id)`。

## 四、未測項
- 真實瀏覽器 DOM 渲染互動測試（未安裝 `@testing-library/react` / `jsdom`）。
- Vercel 公開部署頁（https://nine-heavens.vercel.app/）以真實測試帳號進行端對端雲端衝突與重新整理實測。
