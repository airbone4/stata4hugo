# Hugo tool（linchao's hugo tool）

一個 VS Code 擴充功能，用來把 **R Markdown / Markdown**（含 ```{stata} 程式碼區塊）
與 **Jupyter Notebook (.ipynb)** 之間來回轉換，並可直接在 Markdown 裡「就地執行」Stata
區塊、把執行結果與圖檔寫回文件，最後產出適合 [Hugo](https://gohugo.io/) 站點使用的 Markdown。

---

## 一、目的

1. **雙向文件格式轉換**
   - Markdown / R Markdown (`.md` / `.Rmd` / `.Rmarkdown`) → Jupyter Notebook (`.ipynb`)
   - Jupyter Notebook (`.ipynb`) → Markdown (`.md`)
   - R Markdown → Notebook → Markdown（一段式，直接產出 `.md`）
   - R Markdown → Markdown（走 `knit` 路線，直接執行 chunk）

2. **Stata 整合**：把 Markdown 中的 ```{stata,...} 區塊當做可執行的 chunk，
   呼叫本機 Stata 執行檔跑 do-file、解析 log、抽出文字輸出與 SVG 圖檔，
   再格式化為 Hugo 的 `{{< expand >}}` 折疊區塊與圖片語法。

3. **Hugo 友善產出**：輸出使用 Hugo shortcode（`{{< expand title="執行結果" >}}`）、
   圖片 class 屬性（`{class="lineimg w-100"}`）、`<!-- stata-output-start/end -->`
   可摺疊標記，方便在 Hugo 網站渲染。

4. **編輯體驗強化**：在編輯器中用裝飾（decoration）替 ```{stata} 區塊加上藍色方框，
   並提供自訂摺疊（folding），讓 Stata 區塊與輸出區塊可像 `{ }` 一樣收合。

### 支援的數學公式
- 行內：`$\frac{1}{2}$`
- 獨立行：`$$ \frac{1}{2} $$`

---

## 二、作法（架構與流程）

### 專案結構
```
src/
  extension.ts        擴充進入點：註冊指令、裝飾、摺疊、CodeLens
  rmd2nb.ts           md/rmd → ipynb（用 unified/remark-parse 解析 AST）
  nb2md.ts            ipynb → md（輸出 base64/svg 圖檔、處理 tags）
  cmd_*.ts            各指令的包裝層（路徑檢查、覆蓋確認、寫檔）
  newnb.ts            產生預設的 Stata notebook 範本
  cleanmarkup.ts      選取區文字清理（公式、清單、換行、代稱詞）
  embedrunner.ts      在 Markdown 內就地執行 Stata、插入/清除結果、全部執行
  promptHelper.ts     覆蓋檔案 / 刪除圖檔的詢問對話框
  statatool/          Stata 引擎子系統（仿 R 的 Statamarkdown 套件）
    find_stata.js     跨平台尋找 Stata 執行檔
    dostata.js        組裝 pre/post do-code、呼叫引擎、解析 log
    stata_engine.js   產生 do-file、execSync 呼叫 Stata、讀 log、抓 SVG
    knitr.js          chunk 編譯器、engines、hooks（stata/js/python）
    common.js         parseChunkHeader、parseIO、圖檔處理等工具
tools/                Stata ado/do 工具（adopath 注入，hugocmd.ado 等）
```

### 轉換管線
1. **rmd2nb**：先用正則切出 YAML front matter，再用 `remark-parse` 解析成 mdast；
   逐節點走訪：```{...} 開頭的區塊解析 chunk 標頭 → 若是 stata 就呼叫 `doStata()` 執行，
   把結果塞進 ipynb 的 code cell（`%%stata` 前綴、`tags: [hide/hidesource/hideoutput]`）；
   其他語言（python/js）保留成 code cell；純文字節點累積成 markdown cell。
2. **nb2md**：讀 ipynb JSON，依 cell_type 還原成 Markdown；
   依 cell 的 `tags` 決定是否隱藏來源／輸出；把 `display_data` 的 base64／SVG 圖片落地成檔案。
3. **knit（toMdbyKnit）**：用 `chunkRegex` 抓出所有 ```{engine} 區塊，由下往上逐一
   用對應 engine 執行、套 `knit_hooks` 決定輸出格式，原位替換回 Markdown。

### Stata 執行細節
- `predo()` 注入 `adopath + "<tools 目錄>"`、`set linesize 255` 與 `//<<- pre ->>` 標記。
- `postdo()` 注入 `//<<- post ->>`、`graph dir` 後把每張圖 `graph export _<name>.svg`。
- `stata_engine.js` 寫出暫存 do-file，依平台用 `/q /e do`（Win）、`-q -e do`（mac）、
  `-q -b do`（Linux）`execSync` 執行，再讀 `.log`，以 `pre/post` 標記切段，
  並用 `file ... saved as SVG format` 正則抽出圖檔清單。
- `collectcode=true`：把區塊程式碼累加進工作目錄的 `profile.do`（轉換前後會備份/還原）。

### 就地執行（Markdown 內）
- CodeLens 提供 `▶ 執行 / 🗑 清除 / 🖼 清除圖檔` 按鈕列。
- `executeAndInsertResult()` 找到舊輸出區（`<!-- stata-output-start/end -->`）先清掉
  （連同引用的圖檔），再執行、把新結果包成標記區插入。
- `collectChainedCode()` 支援 `continue=true` / `prev=true`，往上串接前置區塊一起跑，
  並插 `graph drop _all` 避免圖檔殘留。
- `runAllCodeBlocks()` 每次重讀文件以維持行號精準，附進度條與可取消。

### 快速鍵
不同文件轉換快速鍵：
- notebook to markdown
  - windows: `ctrl+m ctrl+m`
  - mac: `cmd+m cmd+m`
- Rmarkdown to markdown
  - windows: `ctrl+m ctrl+o`
  - mac: `cmd+m cmd+o`
- Rmarkdown to notebook
  - windows: `ctrl+m ctrl+i`
  - mac: `cmd+m cmd+i`
- (jupyter nbconvert 版 ipynb→md) `ctrl+m ctrl+j` / `cmd+m cmd+j`

完整支援原生摺疊快捷鍵：
- `Ctrl + Shift + [` 收合、`Ctrl + Shift + ]` 展開
- `Ctrl + K` 後按 `Ctrl + 8` 一次收合所有 Region 區塊

---

## 三、可能問題（已知風險與限制）

### Stata 相關
- **需要同機安裝 Stata**：找不到執行檔就只警告不中斷，轉換結果會缺輸出。
  `find_stata()` 寫死搜尋 `Stata18`/`Stata17` 等目錄，新版或自訂安裝路徑可能找不到。
- **同步阻塞執行**：`execSync` 會凍結，Stata 跑很久時整個轉換會卡住，無法即時回饋。
- **log 解析脆弱**：靠 `//<<- pre ->>` / `//<<- post ->>` 註解標記與
  `saved as SVG format` 正則切段，Stata 版本／語言／`linesize` 改變都可能解析失敗。
- **圖檔依賴 SVG**：目前只抓 SVG；若 Stata 匯出為 PNG 或名稱規則變動，`imglist` 會抓不到
  （commit 註解 `dddd1 是修改的地方,但是圖形的輸出名稱無規則` 即指此）。
- **`profile.do` 衝突**：轉換期間會寫／刪工作目錄的 `profile.do`，
  若 Stata 安裝目錄已有 `profile.do`／`sysprofile.do` 會干擾 `collectcode`。

### 轉換正確性
- **字串替換式 knit**：`knit()` 用字串 `slice` 由下往上替換，區塊巢狀或重疊時易錯位。
- **副檔名/路徑規則不一致**：多處用 `.replace(/(\.r?md$|\.r?markdown$)/i,'')` 手動去副檔名，
  大小寫或 `.Rmarkdown` 混合時可能產出錯誤檔名。
- **nb2md 圖檔與輸出順序**：圖片與文字輸出分開 push，還原後順序可能與原 cell 不一致。
- **Python 引擎已實作（含 matplotlib 自動抽圖）**：`{python}` chunk 真實執行
  （`find_python.js` → `python_engine.js` → `dopython.js`，仿 Stata 三層結構），
  stdout/stderr 包進 `{{< expand >}}` 區塊；chunk 若有 `import matplotlib.pyplot`
  並畫圖，引擎注入的守衛式 post 碼會把開著的 figure 存進 `.files` 目錄並接圖
  （建議在 setup chunk 设 `matplotlib.use("Agg")`；沒用到 matplotlib 時零影響）。

### 程式品質 / 維運
- **`strict: false` + 大量 `any`**：`cells: any[]`、`metadata: any` 喪失型別保護。
- **錯誤被吞掉**：`doStata()` 的 `catch` 只 `console.error` 不回傳錯誤，轉換失敗會靜默。
- **測試覆蓋不足**：僅 `test/utils.test.ts` 一個手動測試檔，
  `npm test`（vscode-test）目前幾乎沒實質斷言。
- **副作用直接寫盤**：多處 `fs.writeFileSync/unlinkSync` 直接操作磁碟，缺少復原機制。
- **同步刪除不可撤銷**：刪除 `_` 開頭圖檔用 `fs.unlinkSync`，誤刪無法還原。
- **`cleanmarkup` 字詞規則硬編**：直接刪 `您的/你的/我們/完美/我/您…` 等字，
  可能誤傷正常內容（例如「我們班」）。

---

## 四、改進方向

1. **Stata 執行非同步化**：改用 `child_process.spawn` + 事件串流，避免 `execSync` 阻塞，
   支援取消、超時、即時 log 串流到 Output 面板。
2. **強化 log／圖檔解析**：改為結構化解析（固定輸出標記、圖檔清單檔），
   支援 PNG／多圖格式與自訂命名；加測試案例對不同 Stata 版本回歸。
3. **型別與測試**：把 `any` 收斂成明確的 `Notebook`／`Cell`／`ChunkOptions` 型別，
   開啟 `strict`；補齊 `rmd2nb`／`nb2md`／`parseChunkHeader`／log 解析的單元測試。
4. **集中設定**：Stata 路徑、圖檔前綴（`config.js` 的 `out_prefix_img`）、linesize、
   輸出格式等移到 `package.json` 的 `configuration`，目前多為寫死常數。
5. **錯誤處理統一**：不要吞例外，回傳結構化結果讓上層決定中斷或提示；
   磁碟寫入集中到一個 IO 層，必要時先寫暫存檔再替換，降低半寫入風險。
6. **轉換器重構**：`knit()` 從字串切替換改為基於 AST／區間排序一次性重組，
   避免巢狀/重疊區塊錯位；統一副檔名處理成單一工具函式。
7. **啟用範圍收窄**：依 README 原 todo，`activationEvents` 改成只在
   `onNotebook:*`／特定副檔名啟動，減少對所有 Markdown 檔的干擾。
8. **清理死碼**：`mynote/unused/`、`temp/`、註解掉的舊實作（`dddd1/dddd2` 標記）可移除，
   降低閱讀負擔。
9. **安全性**：內嵌 JS sandbox（`knit_engines['js']` 用 `with(globalThis)` + `AsyncFunction`）
   權限過大，若引入不受信任文件應改用 `vm`／Worker 隔離。
10. **打包與發布**：目前 repo 內含 `*.vsix`（930KB）與大圖檔，建議改用 CI 打包，
    把 `.vsix`、`temp/`、`out/` 加入 `.gitignore`。

---

## 五、開發與測試
```bash
npm install
npm run compile      # tsc -p ./ → out/
npm run watch        # 監聽編譯
npm run lint         # eslint src
npm run test         # @vscode/test-cli（需 VS Code 環境）
npm run test:utils   # node --test test/utils.test.ts（純函式單元測試）
```
按 `F5`（Run Extension）會開啟另一個 VS Code 視窗測試本擴充。

## 參考
- 參考一下這個：https://github.com/jithurjacob/vscode-nbpreviewer/blob/master/src/extension.js
- when 副檔名才啟動：https://github.com/Leytton/vsc-jupyter-to-markdown/blob/main/package.json
