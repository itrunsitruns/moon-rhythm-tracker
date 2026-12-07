# Moonyou「黃金路徑上鎖」精簡版評估

- 範圍：itrunsitruns/moon-rhythm-tracker（main，最新 commit `b0d4849`），**只讀**。
- 我把 repo clone 到 `/workspace/moonyou-review/repo`（唯讀用途），另外在 `/workspace/moonyou-review/scratch/` 寫了幾支小腳本驗證下面的發現。沒有任何 GitHub 寫入、沒碰 Vercel、沒碰金鑰或 .env 內容。
- 行號是我讀到的版本（b0d4849）的行號，之後改動會跑掉。

先講最重要的一件事：**Moonyou 現在是「一個純前端網頁 app」**（Vite + React，沒有後端、沒有資料庫、沒有登入）。所有資料都存在使用者手機瀏覽器的 localStorage（瀏覽器內建的小型儲存空間）。而且 **整個 repo 完全沒有任何自動測試**，`package.json` 沒有 test 指令，唯一的 GitHub Actions 只做「建置 + 發佈到 GitHub Pages」。

---

## A. 黃金路徑盤點表

「黃金路徑」＝壞掉使用者最痛的那幾條路。

| # | 路徑 | 入口 | 改變的資料（全是 localStorage） | 負責的檔案（路徑:行號） | 現有測試 |
|---|---|---|---|---|---|
| 1 | **記錄經期開始日** | 儀表板 / 設定頁的日期選擇器 `DatePickerField`（`src/MoonRhythm.jsx:1003`，用在 :1329、:1525） | `moon-periodStart`（字串 `YYYY-MM-DD`）；`hasCycle` 用正規式檢查格式（:1161） | `src/MoonRhythm.jsx`（選日期 :1003、存檔 :1160）、`src/useLocalStorage.js`（寫入瀏覽器） | 無 |
| 2 | **週期／排卵／受孕避孕預測** | 儀表板月亮圓盤 `MoonDisc`（:224）、日曆 `CalendarGrid`（:642）、單日 `DateDetail`（:708）、點圓盤 `ExploreCard`（:1082）、受孕力橫條（:1430–1445） | 不寫資料，純計算：輸入 `moon-periodStart` + `moon-cycleLen`（預設 28，滑桿 21–40，:1529） | **計算核心全部寫在 `src/MoonRhythm.jsx` 同一個檔案**：`getPhase` :88、`getCycleDay` :102、`getCycleStart` :110、`getPrevPhase` :117、`getFertilityLevel` :129、`getFastingAdvice` :69、`bodyKeyFor` :546；日期工具 :79–86；提醒文字 `src/FertilityNotice.jsx`、`src/Reference.jsx` | 無 |
| 3 | **每日塔羅** | `TarotCard`（`src/MoonRhythm.jsx:378`） | `moon-tarotSeed`（這台裝置的隨機種子，`src/tarot.js` `getPersonalSeed`）、`moon-tarotRevealed`（今天翻過了沒） | `src/tarot.js`（`getDailyDraw`、`hashStr`、`dayKey`）、`src/MoonRhythm.jsx:378–450` | 無 |
| 4 | **資料儲存** | 所有輸入欄位 | 全部 `moon-*` 開頭的 key：`cycleLen`、`periodStart`、`goals`、`logs`、`intake`、`personalFastGoals`、`personalGoalAck`、`fertilityNoticeSnoozeUntil`、`tarotSeed`、`tarotRevealed`、`longLogNoticeSeen`、`lang` | `src/useLocalStorage.js`（讀、寫、跨分頁同步；寫入失敗會**靜默吞掉**，:21–27）、`src/i18n.jsx:807–819`（語言） | 無 |
| 5 | **每日記錄（斷食時數／基礎體溫／分泌物）** | 日曆點某天 → `DateDetail`（:708） | `moon-logs`（以 `YYYY-MM-DD` 當 key 的物件） | `src/MoonRhythm.jsx`：`saveLog` :1257、`DateDetail`、`detectOvulationSignals` :139、`computeStats` :179 | 無 |
| 6 | **斷食安全上限（16 小時）** | 設定頁「個人目標」 | `moon-personalFastGoals`、`moon-personalGoalAck`、`moon-intake` | `src/MoonRhythm.jsx` `goalFor`（:1203–1210，>16h 需要全部禁忌勾選、且不是備孕模式、問卷沒有禁忌才顯示）；`src/Intake.jsx:24` `intakeHasContra` | 無 |
| 7 | **行事曆匯出（Google 同步／.ics 下載）** | 按鈕 `handleSyncGCal`（:1265，按鈕 :1593）、`handleDownloadICS`（:1276，按鈕 :1599） | 不存本地資料；寫入使用者的 Google Calendar 或下載檔案 | `src/googleCalendar.js`（Google 同步 :117–160、.ics :177–222）；需要環境變數 `VITE_GOOGLE_CLIENT_ID`（`.env.example`，我沒讀任何實際值） | 無 |
| 8 | **真人諮詢預約** | `BookingCard`（`src/Intake.jsx:291`） | 不存資料；把摘要複製到剪貼簿再開預約連結 | `src/config.js`（`BOOKING_URL` 目前是**空字串 → 預約未開放**、`CONSULTANT_CREDENTIAL` 空）、`src/Intake.jsx`（`buildSummary` :54、`copyText` :97） | 無 |
| 9 | 月相／農曆／吠陀星座（次要） | `getMoonPhase` :35、`lunarLabel` :48、`AstroCard` :334 | 無 | `src/MoonRhythm.jsx`、`src/astrology.js` | 無 |

**沒有的東西**（不要為它們寫測試）：登入、資料庫、Supabase、付款、後端 API。README 說「所有資料 100% 在你的裝置上」，程式碼跟這句話一致。

**部署**：repo 裡只有 `.github/workflows/deploy.yml`（推到 `main` 就 build 並發佈 GitHub Pages，**沒有跑測試**）。Vercel 的設定在 repo 裡沒有，我也不能看，所以我不知道 Vercel 有沒有設「檢查通過才部署」。

---

## B. 重複／多個「正本」

「正本」＝同一件事只該有一份算法，其他地方都去問它。

1. **「排卵日 = 週期天數 − 14」與「易受孕窗口 = 排卵日前 5 天到後 1 天」被手寫了 10 次以上**
   - `src/MoonRhythm.jsx`：:70–74（`getFastingAdvice`）、:93–98（`getPhase`）、:132–133（`getFertilityLevel`）、:255（圓盤上的排卵點）、:548（`bodyKeyFor`）、:1094（`ExploreCard`）、:1246（主元件）、:1438（受孕力橫條 `inWin`）
   - `src/googleCalendar.js`：:122、:189（各算一次 `ovDay`）
   - 後果：日後只改其中一處（例如想把窗口改成 6 天），圓盤、日曆、橫條、行事曆會各說各話。

2. **「提醒日期」算了兩份：Google 同步 vs. .ics 下載**
   - Google 版：`src/googleCalendar.js:117–160`；.ics 版：`:177–222`。兩份各自算「易受孕窗口提醒日（+ovDay−6）、斷食黃金日（+5）、經期預告（+cycleLen−2）」。
   - **而且兩份現在算出來的日期不同**（見 C-1 的時區 bug）：.ics 用本地日期，Google 版用 `toISOString()`。

3. **「分階段」與「受孕力」兩套判斷互相矛盾（短週期）**
   - `getPhase`（:88）先判 `day <= 5 → menstrual`，`getFertilityLevel`（:129）卻只看窗口。我用 repo 的原函式實測：週期 21 天時，第 2–5 天被標成「經期」同時又被標成「易受孕 high」；22 天是第 3–5 天；23 天第 4–5 天；24 天第 5 天。25 天以上沒有這個矛盾。
   - 這不一定是錯（短週期真的可能在經期尾聲受孕），但**現在是沒決定過的巧合**，該做一個明確決定並寫進測試。

4. **日期工具有兩種風格並存**
   - 安全的：`parseLocal`（:86）、`isoDate`（:85）、`daysBetween`（:83，先對齊本地午夜）。
   - 危險的：`new Date("YYYY-MM-DD")`（會被當成 UTC 午夜）。`getPhase`/`getCycleDay`/`getCycleStart` 開頭都是 `new Date(periodStart)`（:89、:103、:111）——**目前**呼叫端傳的都是已經 `parseLocal` 過的 Date，所以沒出事；但如果哪天有人傳字串進去，我實測在 America/Los_Angeles 會差一天（預期第 4 天，得到第 5 天）。這是埋著的地雷。
   - 還有 `new Date(isoDate(today))`（:1088）也是這種寫法（兩邊同樣偏移所以剛好抵消）。

5. 其他（較輕）：`getFastingAdvice`（:69）的階段邊界跟 `getPhase` 是**複製貼上同一組 if**，加上 `phaseDefaultHours`（:63）又是一份「哪個階段幾小時」。

---

## C. 最大風險／缺口（依優先順序）

**1.【高｜已實測】Google 行事曆同步的日期在台灣會「早一天」**
`src/googleCalendar.js:130、:141、:152` 用 `某日期.toISOString().split("T")[0]`。`toISOString()` 是轉成 UTC 時間，而台灣是 UTC+8，本地 12/7 的午夜會變成 UTC 的 12/6，結果事件被建到前一天。我用 `TZ=Asia/Taipei node` 實測：本地 `2026-12-07 00:00` → 輸出 `2026-12-06`。所有 UTC+ 的地區（整個亞洲、澳洲）都會中。美洲不會中，所以開發者在美洲測不出來。
→ 受影響：易受孕窗口提醒、斷食黃金日、經期預告，**三種事件都差一天**，而且同一個 app 的 .ics 下載是對的，兩邊還不一致。這對避孕／備孕的使用者是實質誤導。
（另外：同檔 :128–129 把 all-day 事件的 `end.date` 設成跟 `start.date` 同一天；Google Calendar API 的全天事件結束日是「不含」的，一般要設成隔天。這點我**沒實際執行驗證**，修的時候請 Claude Code 對照官方文件確認。）

**2.【高】預測核心完全沒有測試，而且被關在 1632 行的 `MoonRhythm.jsx` 裡**
這些函式沒有 `export`，想測都測不到。第一步一定是「原封不動搬出來」。

**3.【中】單一錨點 + 固定週期，誤差會一直累積**
App 只存「一個」經期開始日 + 一個固定週期天數（:1158–1160），所有過去與未來的預測都從這一天推出去。實際週期若是 30 天、設 28 天，6 個週期後預測就偏 12 天，除非使用者每次重新輸入新的開始日。這不是 bug，是產品限制，但文案與測試要把它講清楚（至少測「換 cycleLen，過去的日曆也會跟著變」這個行為是有意的）。

**4.【中】短週期（21–24 天）分階段／受孕力矛盾**（見 B-3）。要做決定。

**5.【中】每日塔羅過了午夜不會換牌**
`src/MoonRhythm.jsx:381`：`useMemo(() => getDailyDraw(new Date(), seed), [seed])`，只依賴 seed。PWA 開著不關、跨過午夜，畫面上還是昨天那張，直到重新整理。（其他地方 `today = new Date()`（:1236）每次 render 重算，沒這問題。）

**6.【中】儲存失敗是靜默的**
`src/useLocalStorage.js:21–27`：空間滿、或瀏覽器隱私模式擋寫入，使用者看起來存了，其實沒存，重開就沒了，沒有任何提示。對「記錄經期」這條最重要的路是風險。

**7.【低】localStorage 內容不驗證**
`moon-cycleLen` 只靠滑桿限制 21–40；如果存進 0 或亂值，`% cycleLen` 會變 NaN。`moon-periodStart` 只檢查格式，不檢查是不是真的日期（例如 `2026-13-45`）。

**8.【低】月相用固定新月基準 + 本地午夜，誤差可到約 1 天**（:32–40）。只是顯示用 emoji，不影響健康判斷。

**好消息（已核對）**：塔羅抽牌是確定性的、用本地日期（`src/tarot.js` `dayKey`），沒有時區問題；吠陀星座對得上——我拿一個已知案例跑 `src/astrology.js`，太陽落在處女座 25° 、月亮在雙魚座，與預期一致。

---

## D. 精簡版建議計畫

### D-1 工具選擇
- **Vitest**（跟 Vite 同家族的測試工具，裝了就能用、設定很少）：寫「單元測試」＝一小段程式餵固定輸入、檢查輸出。主力。
- **Playwright**（會真的開瀏覽器點按鈕的測試工具）：先不裝，等 Vitest 那批穩了再加 1–2 條「走完整條路」的測試。
- **不做**：TLA+ 形式驗證、模糊測試框架（用幾個邊界輸入的表格測試就夠）、ESLint 大套規則。

### D-2 先寫哪些測試（依價值排序）
先把日期與週期計算搬到新檔 `src/cycle.js`（只搬、不改邏輯），測試測它。固定基準：`periodStart = 2026-01-01`，用 `parseLocal` 建立（本地日期）。

**測試檔 1：`src/cycle.test.js`（週期核心，最重要）**
| 情境 | 預期行為（依目前程式實測） |
|---|---|
| 28 天週期，第 1–5 天 | 階段 `menstrual`，受孕力 `low` |
| 28 天，第 6–8 天 | `follicular_gold`，`low` |
| 28 天，第 9–15 天 | `ovulation`，受孕力 `high`（窗口 = 排卵日 14 前 5 天到後 1 天，共 7 天） |
| 28 天，第 16–28 天 | `luteal`，`low` |
| 28 天，第 29 天（= 2026-01-29） | 循環回第 1 天，`getCycleStart` 回傳 2026-01-29 |
| 開始日之前的日期 | 階段 `safe`、受孕力 `none`、`getCycleDay` 回 `null` |
| 40 天週期 | 排卵日 = 26；窗口 = 第 21–27 天；第 6–10 天 `follicular_gold`，第 11–20 天 `follicular_late` |
| 21 天週期（最短） | 排卵日 = 7；窗口第 2–8 天；**第 2–5 天階段是 `menstrual` 但受孕力是 `high`（目前行為；先把它寫成測試固定下來，等她決定要不要改，見 E 的步驟 3）** |
| 排卵日數字 | 對 21~40 每個週期，`排卵日 = 週期 − 14`，窗口長度恆為 7 |
| 一致性 | 對每個週期 21~40、每一天：`getFastingAdvice` 的階段分組與 `getPhase` 一致；`bodyKeyFor` 不回 `undefined`（回 `null` 只限於 `day` 為空） |
| 一天之內不同時間 | 同一天的 00:00、12:00、23:59 算出同一個週期日（`daysBetween` 對齊午夜的保證） |
| 跨夏令時間 | 用 `TZ=America/New_York`，跨 2026-03-08 那一天，`addDays` 後 `isoDate` 仍然連續不重不漏 |
| 時區矩陣 | **同一批測試分別在 `TZ=Asia/Taipei`、`TZ=America/Los_Angeles`、`TZ=UTC` 跑**，結果必須完全相同 |
| 邊界輸入 | `cycleLen` 為 0、NaN、負數、字串：不得丟例外或回傳 NaN（需要先決定行為，例如夾回 21–40） |
| 日期字串 | `parseLocal("2026-13-45")` 之類不合法日期要被擋下（目前沒擋，列為「預期先紅燈」） |

**測試檔 2：`src/reminders.test.js`（行事曆提醒日期）**
先把「提醒日期怎麼算」抽成一個純函式（回傳 `YYYY-MM-DD` 字串陣列），Google 同步和 .ics 都用它。
- `TZ=Asia/Taipei`、起始 `2026-12-07`、28 天：易受孕提醒日 = 週期第 9 天對應的日期（**不是前一天**）、斷食黃金日 = 第 6 天、經期預告 = 下個週期開始前 2 天。目前 Google 版會全部早一天——這條測試一開始就該是紅的，修好才轉綠。
- 同一組輸入，在三個時區結果完全相同。
- Google 路徑與 .ics 路徑的日期必須相同。

**測試檔 3：`src/tarot.test.js`**
- 同一個日期 + 同一個 seed：抽到同一張牌、同一個方向（呼叫 100 次結果相同）。
- 同 seed、連續 30 天：不是每天都同一張（至少出現 10 張以上不同的牌）。
- 不同 seed 同一天：不是永遠相同（取 20 個 seed，至少 2 種結果）。
- `idx` 永遠在 0–21 之間；牌組長度是 22。
- 日期切換：`2026-12-07 23:59` 與 `2026-12-08 00:00` 的 `dayKey` 不同。
- `getPersonalSeed` 在 localStorage 不可用時回 `"anon"`，不丟例外。

**測試檔 4：`src/storage.test.js`（用 jsdom 的假 localStorage）**
- 沒資料時回預設值；寫入後重新讀得到；JSON 壞掉時回預設值而不是整個 app 掛掉。
- 寫入失敗（模擬空間滿）：目前是靜默——先寫成「不丟例外」，等她決定要不要加提示（風險 C-6）。

**測試檔 5：`src/safety.test.js`（只在她同意後做，需先把 `goalFor` 抽出成純函式）**
- 個人目標 ≤16 小時：直接顯示。
- >16 小時：七項禁忌沒有全部勾選 → 不顯示；備孕模式 → 不顯示；問卷有禁忌 → 不顯示；全部都通過才顯示。

**之後再加（第二階段）**：Playwright 一條「設定經期開始日 → 看到階段與下次經期日期正確 → 重新整理後資料還在」，時鐘用 Playwright 內建假時鐘固定在 2026-01-10；另一條「選避孕模式 → 看到受孕/避孕提醒」。

### D-3 最小 CI（GitHub Actions）
新增 `.github/workflows/test.yml`，每次 push 與 PR：
1. `npm ci`
2. `npm test`（Vitest，用 `vitest run`）
3. `npm run check:rules`（一支很小的 shell 腳本，用 `grep` 檢查）：
   - 不准出現 `.skip(`、`.only(`、`xit(`、`xdescribe(`、`test.todo(`（＝不准跳過測試）。
   - 不准在 `src/` 出現 `toISOString().split`（就是 C-1 那個 bug 的寫法；錯誤訊息要寫「日期請用 src/cycle.js 的 isoDate」）。
   - 不准在 `src/cycle.js` 以外的檔案出現 `cycleLen - 14`（排卵日只有一個正本）。
4. `npm run build`
5. 時區用 matrix（`TZ: Asia/Taipei`、`America/Los_Angeles`、`UTC`）各跑一次測試。

另外建議把現有 `deploy.yml` 的 build 前面加 `npm test`。**至於 Vercel**：我看不到設定。她可以在 GitHub 的 Branch protection（分支保護）勾「Require status checks to pass」，這樣測試沒過就不能合併到 main，Vercel 也就不會拿到壞 code。這個設定要她自己在 GitHub 網頁做，我不碰。

### D-4 一頁 ADR（可直接放 `docs/adr/0001-golden-paths.md`）

```markdown
# ADR 0001：Moonyou 黃金路徑上鎖

狀態：採用　日期：2026-12-07

## 背景
Moonyou 是純前端 app（Vite + React，資料只存 localStorage，無後端）。
使用者會依據畫面上的「下次經期、排卵日、易受孕期」做避孕或備孕的決定，
算錯一天就可能誤導人。程式由人與 Claude Code 一起改，容易「改 A 壞 B」。

## 決定
1. 一件事只有一條正規路徑。
   - 經期開始日只存在 localStorage 的 `moon-periodStart`，格式 `YYYY-MM-DD`（使用者本地日期）。
2. 一個概念只有一個主人。
   - 所有週期、排卵、易受孕窗口、提醒日期的計算，只住在 `src/cycle.js`。
   - 其他檔案（畫面、行事曆匯出）只能呼叫它，不得自己再算（例如自己寫 `cycleLen - 14`）。
   - 日期一律用本地日期。字串轉日期用 `parseLocal`，日期轉字串用 `isoDate`。
     禁止用 `new Date("YYYY-MM-DD")` 與 `toISOString()` 處理「日曆上的日子」（時區會差一天）。
3. 黃金路徑要改，驗證必須全過。
   - 黃金路徑：記錄經期、週期／排卵／受孕避孕預測、每日塔羅、資料儲存、行事曆匯出、斷食 16 小時安全上限。
   - 改到這些路徑，`npm test` 與 `npm run check:rules` 必須全綠才能合併。沒有「先上再說」。
4. 檢查不能被繞過。
   - 不准跳過測試（`.skip` / `.only` / `xit`），不准關掉檢查規則，不准為了讓測試變綠而改預期值。
   - 預期值要改，必須說明是產品行為改了，並更新這份 ADR 或 `AGENTS.md`。
5. 紅燈的錯誤訊息要寫「怎麼修」。

## 後果
- 好處：改日期邏輯有安全網；Claude Code 讀 `AGENTS.md` 就知道哪裡碰不得。
- 代價：每次改動多跑幾秒測試；新增的黃金路徑要記得補測試。
- 不做：形式驗證（TLA+）、模糊測試框架。規模太小，成本大於保護。
```

---

## E. 給 Claude Code 的貼上用提示詞（一次貼一段，每段做完都要停下來回報）

> 使用方式：照順序貼，一次一段。Claude Code 回報後，妳確認沒問題再貼下一段。每段開頭那句「不要做其他事」是故意的。

### 步驟 1：安裝測試工具（不改任何程式行為）
```
請先讀 AGENTS.md（如果還沒有就略過）。這是一個純前端 Vite + React 專案（無後端），目前完全沒有測試。

任務：只做「安裝測試工具」，不改任何既有程式邏輯。
1. 安裝 vitest 與 jsdom 為 devDependencies。
2. 新增 vitest 設定（可放在 vite.config.js 的 test 欄位或獨立的 vitest.config.js），環境用 jsdom。
3. 在 package.json 新增 scripts："test": "vitest run"。
4. 新增一個最小的 src/smoke.test.js，只測 1 + 1 === 2，確認 `npm test` 跑得起來。
5. 確認 `npm run build` 仍然成功。

不要做其他事（不要搬程式、不要改 MoonRhythm.jsx、不要加 CI）。
做完請停下來回報：改了哪些檔案、`npm test` 和 `npm run build` 的結果。等我說「繼續」再做下一步。
```

### 步驟 2：把週期與日期計算原封不動搬出來
```
任務：把 src/MoonRhythm.jsx 裡的日期與週期計算「原封不動」搬到新檔 src/cycle.js 並 export，MoonRhythm.jsx 改成 import 它。這是純搬家，行為必須完全不變。

要搬的函式（以目前行號為準，請自己確認）：
addDays, dayStart, daysBetween, fmt, isoDate, parseLocal（約 :79–86）、
getPhase, getCycleDay, getCycleStart, getPrevPhase, getFertilityLevel（約 :88–133）。
getFastingAdvice 與 bodyKeyFor 依賴翻譯函式 t 或階段文字，先不搬；只要 getFastingAdvice / bodyKeyFor 之外的純計算搬走即可。

規則：
- 不准改任何邏輯、不准「順手修」、不准改變函式簽名。
- 搬完之後 MoonRhythm.jsx 內不得再留下同名的舊函式。
- `npm test` 與 `npm run build` 都要成功。
- 用 `git diff` 檢查：搬走的程式碼和 cycle.js 裡的內容逐字相同。

做完請停下來回報：搬了哪些函式、MoonRhythm.jsx 行數變化、build/test 結果。等我說「繼續」。
```

### 步驟 3：寫週期核心測試（只記錄現況，不修）
```
任務：為 src/cycle.js 寫 src/cycle.test.js，把「目前程式的行為」固定下來。只寫測試，不要修改 cycle.js 的邏輯。

固定基準：periodStart = parseLocal("2026-01-01")。請寫這些測試：
1. 28 天週期：第 1–5 天 menstrual；6–8 follicular_gold；9–15 ovulation（受孕力 high）；16–28 luteal；第 29 天（2026-01-29）回到第 1 天。
2. 開始日之前的日期：getPhase 回 "safe"、getFertilityLevel 回 "none"、getCycleDay 回 null。
3. 40 天週期：排卵日 26，易受孕窗口第 21–27 天。
4. 21 天週期：排卵日 7，窗口第 2–8 天；請如實記錄「第 2–5 天 getPhase 是 menstrual 但 getFertilityLevel 是 high」這個目前行為，並在測試名稱加上「現況，待決定」。
5. 對 cycleLen 21~40 全部檢查：排卵日 = cycleLen - 14，窗口長度 = 7。
6. 同一天的 00:00、12:00、23:59 算出同一個週期日。
7. 時區：用 TZ 環境變數分別跑 Asia/Taipei、America/Los_Angeles、UTC，結果必須一致（先在 package.json 加 "test:tz" 腳本跑三次，或用 Vitest 的方式設定）。
8. 邊界輸入：cycleLen 為 0、NaN、負數時目前會怎樣？請如實測出來，把結果寫在測試註解，標記為「待決定」，不要自己決定預期行為。

規則：不准用 .skip / .only。如果有測試因為程式現況而失敗，不要改程式、不要改預期值去迎合，請原樣保留並回報。
做完請停下來回報：每個測試的結果、哪些是現況有疑慮的、需要我決定的問題清單（例如「21–24 天週期的矛盾要怎麼處理」「cycleLen 異常值要怎麼處理」）。等我決定再繼續。
```

### 步驟 4：修行事曆日期差一天（要先有步驟 3 的測試）
```
背景：src/googleCalendar.js 第 130、141、152 行用 `date.toISOString().split("T")[0]` 產生事件日期。toISOString 會轉成 UTC，在台灣（UTC+8）會讓本地日期早一天。.ics 下載那條路（icsDate）是用本地日期，所以兩條路結果不一致。另外「易受孕提醒日／斷食黃金日／經期預告」的算法在 syncToGoogleCalendar 與 downloadICS 各寫了一份。

任務：
1. 在 src/cycle.js 新增純函式 getReminderDates({ periodStart, cycleLen, numCycles })，回傳每個週期的三個提醒日（YYYY-MM-DD 字串，用本地日期，用 isoDate 產生）：易受孕提醒日、斷食黃金日（週期第 6 天）、經期預告（下個週期開始前 2 天）。算法請與現行 googleCalendar.js 的偏移量一致（+ovDay-6、+5、+cycleLen-2），不要改邏輯，只修日期字串的產生方式。
2. 新增 src/reminders.test.js：TZ=Asia/Taipei、起始 2026-12-07、28 天，驗證三個日期正確，並驗證在 Asia/Taipei、America/Los_Angeles、UTC 三個時區結果相同。
3. 讓 syncToGoogleCalendar 與 downloadICS 都改用 getReminderDates，刪掉兩邊各自的算法與 toISOString().split。
4. 另外：Google Calendar API 的全天事件 end.date 是「不含」的，目前程式把 end 設成跟 start 同一天。請對照 Google Calendar API 官方文件確認，如果確實需要隔天，改成隔天（用本地日期算），並在回報中說明你查到的依據。

規則：不准 .skip；不准動別的檔案；`npm test`、`npm run build` 都要成功。
做完請停下來回報：改了什麼、測試結果、你對 end.date 的查證結果。等我說「繼續」。
```

### 步驟 5：塔羅測試 + 過午夜換牌
```
任務：
1. 新增 src/tarot.test.js：同日期同 seed 重複呼叫 100 次結果相同；同 seed 連續 30 天至少出現 10 種不同牌；不同 seed 同一天（取 20 個）至少有 2 種結果；idx 恆在 0–21；MAJOR_ARCANA 長度 22；2026-12-07 23:59 與 2026-12-08 00:00 的 dayKey 不同；localStorage 不可用時 getPersonalSeed 回 "anon" 不丟例外。
2. 目前 src/MoonRhythm.jsx 的 TarotCard 用 useMemo(() => getDailyDraw(new Date(), seed), [seed])，頁面開著跨過午夜不會換牌。請改成跨日會自動換（例如每分鐘檢查一次日期，或在 visibilitychange 時重算），改動要最小，並說明你的做法。

規則：不改 tarot.js 的抽牌演算法（否則每個人的牌都會變）；不准 .skip；`npm test`、`npm run build` 要成功。
做完請停下來回報。等我說「繼續」。
```

### 步驟 6：最小 CI
```
任務：新增最小 CI，不改任何 app 程式。
1. 新增 scripts/check-rules.sh，用 grep 檢查 src/ 與測試檔，任何一項命中就 exit 1，且錯誤訊息要寫「怎麼修」：
   - 出現 .skip( 、.only( 、xit( 、xdescribe( 、test.todo( → 「不准跳過測試，請修好或刪掉該測試」。
   - src/ 內出現 toISOString().split → 「日期請用 src/cycle.js 的 isoDate」。
   - src/cycle.js 以外的檔案出現 cycleLen - 14 → 「排卵日只能由 src/cycle.js 計算」。
2. package.json 新增 "check:rules": "bash scripts/check-rules.sh"。
3. 新增 .github/workflows/test.yml：on push 與 pull_request；Node 20；用 matrix 跑 TZ 為 Asia/Taipei、America/Los_Angeles、UTC；步驟：npm ci → npm run check:rules → npm test → npm run build。
4. 不要改 deploy.yml（我自己決定要不要讓部署等測試）。
先在本機把 `npm run check:rules`、`npm test`、`npm run build` 都跑過再回報。
規則：不要執行 git push，不要建立 PR。
做完請停下來回報：檔案清單、本機結果。等我說「繼續」。
```

### 步驟 7：ADR、AGENTS.md、CLAUDE.md
```
任務：新增三個文件，內容如下（請原文放入，只在路徑或指令與實際不符時修正並告訴我）：
1. docs/adr/0001-golden-paths.md ← 放我貼給你的 ADR 文字（我會接在下面）。
2. AGENTS.md ← 放我貼給你的 AGENTS.md 文字。
3. CLAUDE.md ← 只有一行：`請先閱讀並遵守 AGENTS.md。`
不要改任何程式碼。做完請停下來回報。

（接著把 D-4 的 ADR 與 F 的 AGENTS.md 貼在這句話下面）
```

### 之後（選用）：Playwright 端到端
等步驟 1–7 都穩定後再做；到時候我再替她寫那一段提示詞。

---

## F. AGENTS.md 草稿（精簡版）＋ CLAUDE.md

### `AGENTS.md`
```markdown
# Moonyou（moon-rhythm-tracker）給 AI 的工作說明

純前端 app：Vite + React，沒有後端、沒有資料庫、沒有登入。
所有使用者資料只存在瀏覽器 localStorage（key 都以 `moon-` 開頭）。
上線在 moonyou.vercel.app。

## 怎樣才算做完
1. `npm run check:rules` 通過
2. `npm test` 通過（不得有被跳過的測試）
3. `npm run build` 通過
4. 下面「黃金路徑」沒有被弄壞；改到的路徑要有對應測試
做不到就停下來回報，不要硬過。

## 指令
- 開發：`npm run dev`
- 測試：`npm test`
- 規則檢查：`npm run check:rules`
- 建置：`npm run build`

## 黃金路徑（壞掉最痛，改動前先讀對應測試）
| 路徑 | 負責檔案 |
|---|---|
| 記錄經期開始日（`moon-periodStart`，格式 YYYY-MM-DD） | `src/MoonRhythm.jsx`（DatePickerField）、`src/useLocalStorage.js` |
| 週期／排卵／易受孕窗口預測 | `src/cycle.js`（唯一正本） |
| 每日塔羅（確定性：同日同 seed 同牌） | `src/tarot.js` |
| 資料儲存 | `src/useLocalStorage.js` |
| 行事曆匯出（Google／.ics） | `src/googleCalendar.js`，日期只能來自 `src/cycle.js` 的 `getReminderDates` |
| 斷食 16 小時安全上限 | `src/MoonRhythm.jsx`（goalFor）、`src/Intake.jsx`（intakeHasContra） |

## 絕對規則
- 週期、排卵日、窗口、提醒日的計算只能寫在 `src/cycle.js`，別處不得自己算（例如 `cycleLen - 14`）。
- 日曆上的日子一律用本地日期：字串轉日期用 `parseLocal`，日期轉字串用 `isoDate`。
  禁止 `new Date("YYYY-MM-DD")`、禁止用 `toISOString()` 當日期字串（會差一天）。
- 不准跳過測試（`.skip`/`.only`/`xit`）、不准關檢查規則、不准為了變綠改預期值。
- 不要新增後端、帳號、或把使用者資料傳出去（隱私承諾：資料 100% 在裝置上）。
- 不要寫入或印出 `.env` 內容與任何金鑰。
- 受孕／避孕只是「日曆法估算」，文案不得寫成保證或診斷。

## 決定紀錄（ADR）
`docs/adr/`（先讀 `0001-golden-paths.md`）。

## 工作方式
- 一次只做一個小改動；做完停下來回報，不要順手重構。
- 不確定產品行為時（例如短週期的顯示規則），先問，不要自己決定。
```

### `CLAUDE.md`（一行）
```
請先閱讀並遵守 AGENTS.md。
```

---

## 附：我沒做到／不確定的地方
- **Vercel 設定**：我不能看，不知道部署有沒有等 CI。
- **Google Calendar `end.date` 是否要隔天**：只是依我對 API 的理解，沒實際呼叫（要 OAuth 與金鑰），所以放在步驟 4 讓 Claude Code 對照官方文件查。
- 沒有實際在瀏覽器裡開 app 操作；所有「實測」都是用 Node 直接跑 repo 原本的函式（複本在 `scratch/`，不在 repo 內，沒有改動 repo）。
- 沒看 `i18n.jsx`、`Reference.jsx` 的文字內容（845 行翻譯、文獻資料），文案面的醫療宣稱沒有逐字審。
