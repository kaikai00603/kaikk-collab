// 每天由 GitHub Actions 執行：抓近一年數據，改寫 tw/index.html 裡 data-stat 的數字，再同步到 en/、jp/。
// 抓不到的項目保留原本的數字，不會變成 0。
// 需要的 GitHub Secrets（見 README「自動更新數據」）：
//   GOOGLE_SA_KEY   Google 服務帳戶 JSON（GA4、Search Console 唯讀）
//   GA4_PROPERTY    GA4 資源 ID（kaikk.tw 是 447257217）
//   GSC_SITE        Search Console 資源（https://kaikk.tw/）
//   YT_API_KEY      YouTube Data API 金鑰（選填）
//   META_TOKEN      Meta 長效粉專權杖（選填，FB、IG 追蹤數）
//   FB_PAGE_ID / IG_USER_ID（選填）
import { readFileSync, writeFileSync } from "node:fs";
import { createSign } from "node:crypto";

const FILE = new URL("../tw/index.html", import.meta.url);
const env = process.env;
const day = (d) => d.toISOString().slice(0, 10);
const end = new Date(Date.now() - 86400e3);            // 昨天
const start = new Date(end.getTime() - 364 * 86400e3);  // 近一年
const gscEnd = new Date(Date.now() - 3 * 86400e3);      // Search Console 資料晚 2～3 天
const gscStart = new Date(gscEnd.getTime() - 364 * 86400e3);

const wan = (n) => { const v = n / 10000; return (v >= 1000 ? Math.round(v).toLocaleString("en") : v >= 100 ? Math.round(v).toString() : (Math.round(v * 10) / 10).toString()); };
const comma = (n) => Math.round(n).toLocaleString("en");

async function googleToken(scopes) {
  const key = JSON.parse(env.GOOGLE_SA_KEY);
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: key.client_email, scope: scopes.join(" "), aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`;
  const sig = createSign("RSA-SHA256").update(unsigned).sign(key.private_key, "base64url");
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${unsigned}.${sig}` });
  if (!r.ok) throw new Error("google token " + r.status);
  return (await r.json()).access_token;
}

const out = {};
const tryStep = async (name, fn) => { try { await fn(); } catch (e) { console.warn(`[skip] ${name}: ${e.message}`); } };

let gtoken;
if (env.GOOGLE_SA_KEY) await tryStep("google auth", async () => { gtoken = await googleToken(["https://www.googleapis.com/auth/analytics.readonly", "https://www.googleapis.com/auth/webmasters.readonly"]); });

if (gtoken && env.GA4_PROPERTY) await tryStep("GA4", async () => {
  const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${env.GA4_PROPERTY}:runReport`, { method: "POST", headers: { Authorization: `Bearer ${gtoken}`, "Content-Type": "application/json" }, body: JSON.stringify({ dateRanges: [{ startDate: day(start), endDate: day(end) }], metrics: [{ name: "screenPageViews" }] }) });
  if (!r.ok) throw new Error(r.status);
  const v = Number((await r.json()).rows?.[0]?.metricValues?.[0]?.value);
  if (v > 0) { out.ga_views = wan(v); out.ga_views_month = wan(v / 12); out.period = `${day(start)} 至 ${day(end)}`; }
});

if (gtoken && env.GSC_SITE) await tryStep("Search Console", async () => {
  const r = await fetch(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(env.GSC_SITE)}/searchAnalytics/query`, { method: "POST", headers: { Authorization: `Bearer ${gtoken}`, "Content-Type": "application/json" }, body: JSON.stringify({ startDate: day(gscStart), endDate: day(gscEnd) }) });
  if (!r.ok) throw new Error(r.status);
  const row = (await r.json()).rows?.[0];
  if (row?.impressions > 0) { out.gsc_impr = wan(row.impressions); out.gsc_clicks = wan(row.clicks); }
});

await tryStep("WordPress", async () => {
  const r = await fetch("https://public-api.wordpress.com/rest/v1.1/sites/kaikk.tw/posts/?number=1&fields=ID");
  const n = (await r.json()).found; if (n > 0) out.posts = comma(n);
});

let yt, fb, ig;
if (env.YT_API_KEY) await tryStep("YouTube", async () => {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=statistics&forHandle=kaikai00603&key=${env.YT_API_KEY}`);
  yt = Number((await r.json()).items?.[0]?.statistics?.subscriberCount); if (yt > 0) out.yt = comma(yt);
});
if (env.META_TOKEN && env.FB_PAGE_ID) await tryStep("Facebook", async () => {
  const r = await fetch(`https://graph.facebook.com/v21.0/${env.FB_PAGE_ID}?fields=followers_count&access_token=${env.META_TOKEN}`);
  fb = Number((await r.json()).followers_count); if (fb > 0) out.fb = wan(fb);
});
if (env.META_TOKEN && env.IG_USER_ID) await tryStep("Instagram", async () => {
  const r = await fetch(`https://graph.facebook.com/v21.0/${env.IG_USER_ID}?fields=followers_count&access_token=${env.META_TOKEN}`);
  ig = Number((await r.json()).followers_count); if (ig > 0) out.ig = wan(ig);
});

let html = readFileSync(FILE, "utf8");
const cur = (k) => (html.match(new RegExp(`data-stat="${k}">([^<]*)<`)) || [])[1];
// 社群合計：有新數字用新的，沒有就用頁面上現有的
const num = (k, unitWan) => { const t = cur(k); if (!t) return 0; const v = Number(t.replace(/,/g, "")); return unitWan ? v * 10000 : v; };
const total = (fb ?? num("fb", true)) + (ig ?? num("ig", true)) + (yt ?? num("yt", false));
if (total > 0) out.social_total = wan(total);
out.updated = day(new Date());

let changed = 0;
for (const [k, v] of Object.entries(out)) {
  html = html.replace(new RegExp(`(data-stat="${k}">)[^<]*(<)`), (m, a, b) => { changed++; return a + v + b; });
}
writeFileSync(FILE, html);
console.log("updated", changed, out);

// 英文版、日文版：用中文版剛寫好的數字換算格式（萬 → M/K；日文同樣用万）
const twVals = {};
for (const m of html.matchAll(/data-stat="([a-z_]+)">([^<]*)</g)) twVals[m[1]] = m[2];
const WAN = ["ga_views", "ga_views_month", "gsc_impr", "gsc_clicks", "social_total", "fb", "ig"];
const trim = (x) => x.replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
const en = (k, v) => {
  if (k === "period") return v.replace(" 至 ", " to ");
  if (!WAN.includes(k)) return v;
  const n = Number(v.replace(/,/g, "")) * 10000;
  if (n >= 1e7) return Math.round(n / 1e6) + "M";
  if (n >= 1e6) return trim((n / 1e6).toFixed(2)) + "M";
  if (n >= 1e3) return Math.round(n / 1e3) + "K";
  return String(n);
};
const ja = (k, v) => (k === "period" ? v.replace(" 至 ", "〜") : v);
for (const [dir, fmt] of [["en", en], ["jp", ja]]) {
  const f = new URL(`../${dir}/index.html`, import.meta.url);
  let h; try { h = readFileSync(f, "utf8"); } catch { continue; }
  for (const [k, v] of Object.entries(twVals)) h = h.replace(new RegExp(`(data-stat="${k}">)[^<]*(<)`), (m, a, b) => a + fmt(k, v) + b);
  writeFileSync(f, h);
}
