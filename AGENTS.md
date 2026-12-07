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
