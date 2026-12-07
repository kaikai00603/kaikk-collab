# collab.kaikk.tw 品牌合作頁

靜態網站，放在 Cloudflare Pages。沒有框架、沒有建置步驟，改 HTML 推上 GitHub 就會自動部署。

```
tw/index.html            中文版（之後加 en/、jp/ 照抄一份翻譯）
assets/img/works/*.webp  作品縮圖（640x360）
assets/img/              形象照、生活照、logos/ 放這裡
functions/api/inquiry.js 合作詢問表單：收到後寄信給凱（用 Resend）
_redirects               根網址 / 轉到 /tw/
_headers                 圖片快取
```

## 上線步驟（要凱自己登入按的）

### 1. 建 GitHub 私人 repo
1. 打開 https://github.com/new
2. Repository name 填 `kaikk-collab`，選 **Private**，其他都不要勾，按 Create repository。
3. 回 thread 跟 Claude 說「repo 建好了」，Claude 會把程式推上去。
   （自己傳也可以：repo 頁面按 uploading an existing file，把這個資料夾裡的檔案整包拖進去，按 Commit changes。）

### 2. 建 Cloudflare Pages 專案
1. 登入 https://dash.cloudflare.com
2. 左邊選 **Workers & Pages** → **Create** → **Pages** 分頁 → **Connect to Git**。
3. 第一次會要求授權 GitHub：選 Only select repositories → 勾 `kaikk-collab` → Install & Authorize。
4. 選 `kaikk-collab` → Begin setup。
5. Project name：`kaikk-collab`；Production branch：`main`；Framework preset：**None**；Build command：留空；Build output directory：`/`。
6. 按 Save and Deploy。完成後會拿到一個 `kaikk-collab.pages.dev` 網址，先打開確認看得到。

### 3. 綁 collab.kaikk.tw
1. 在 Pages 專案裡選 **Custom domains** → **Set up a custom domain** → 輸入 `collab.kaikk.tw` → Continue。
2. kaikk.tw 如果就在同一個 Cloudflare 帳號（網站目前回應標頭是 Cloudflare，很可能是），Cloudflare 會自己加好 DNS，按 **Activate domain** 就好。
3. 如果 kaikk.tw 的 DNS 不在這個帳號：到管 DNS 的地方新增一筆
   - 類型 `CNAME`、名稱 `collab`、目標 `kaikk-collab.pages.dev`
   - 加完回 Cloudflare 按 Check DNS records，等狀態變 Active（幾分鐘到幾小時）。
4. 這一步只新增 `collab` 這一筆，不要動到 kaikk.tw 本身的紀錄。

### 4. 合作表單寄信（要表單能用才需要）
表單送出會打 `/api/inquiry`，由 Cloudflare 用 Resend 寄到凱的信箱。Resend 免費方案每月 3,000 封，夠用。
1. 到 https://resend.com 註冊 → Domains → Add Domain → 填 `kaikk.tw`。
2. Resend 會列出幾筆 DNS 紀錄（TXT／MX），照著加到 Cloudflare 的 kaikk.tw DNS，回 Resend 按 Verify。
3. Resend → API Keys → Create API Key（權限選 Sending access）。**金鑰直接貼到 Cloudflare，不要貼到對話裡。**
4. Cloudflare Pages 專案 → **Settings** → **Variables and Secrets** → Production 加三個：
   - `RESEND_API_KEY`（類型選 Secret）：剛剛的金鑰
   - `INQUIRY_TO`：要收詢問信的信箱
   - `INQUIRY_FROM`：`凱的食尚日記 <collab@kaikk.tw>`
5. Deployments → 最新那次右邊 ⋯ → Retry deployment，讓設定生效。
沒設定前，表單送出會顯示「沒送出去，請直接寄信」，不會壞掉。

## 上線前要拿掉
- `tw/index.html` 最上面的 `<div class="draft-note">預覽版…</div>`（和 CSS 裡 `.draft-note` 那行）
- 所有 `待補` 和 `class="ph"` 佔位

## 自動更新數據（每天一次）

`.github/workflows/update-stats.yml` 每天台北時間 03:30 跑 `scripts/update-stats.mjs`，抓近一年數字改寫 `tw/index.html`，有變動就 commit，Cloudflare Pages 會自動重新部署。哪一項抓不到就保留原本的數字。

| 數字 | 來源 | 要設的 GitHub Secret |
|---|---|---|
| 網站瀏覽量 | GA4（資源 447257217） | `GOOGLE_SA_KEY`、`GA4_PROPERTY`=`447257217` |
| 搜尋曝光、點擊 | Search Console（`https://kaikk.tw/`） | `GOOGLE_SA_KEY`、`GSC_SITE`=`https://kaikk.tw/` |
| 文章總數 | WordPress 公開 API | 不用設 |
| YouTube 訂閱 | YouTube Data API | `YT_API_KEY` |
| FB、IG 追蹤 | Meta Graph API | `META_TOKEN`、`FB_PAGE_ID`、`IG_USER_ID`（選做，沒設就沿用頁面上的數字） |

要凱自己按的：
1. https://console.cloud.google.com → 建一個專案 → 「API 和服務」啟用 **Google Analytics Data API**、**Google Search Console API**、**YouTube Data API v3**。
2. 「IAM 與管理」→ 服務帳戶 → 建立 → 金鑰 → 新增金鑰 → JSON，下載下來（不要傳到對話裡）。
3. 「API 和服務」→ 憑證 → 建立憑證 → API 金鑰（給 YouTube 用）。
4. GA4 → 管理 → 資源存取權管理 → 加入服務帳戶的 email，角色「檢視者」。
5. Search Console → `https://kaikk.tw/` 資源 → 設定 → 使用者和權限 → 新增服務帳戶 email，權限「限制」。
6. GitHub repo → Settings → Secrets and variables → Actions → New repository secret，把上表的值一個一個加進去（`GOOGLE_SA_KEY` 貼整份 JSON 內容）。
7. repo → Actions → 「更新自媒體數據」→ Run workflow，手動跑一次確認。
