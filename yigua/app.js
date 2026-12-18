// 卜卦問事 網頁版雛形：梅花易數時間起卦＋AI 深解
const TRIGRAMS = {
  // 先天數 → 卦名、卦象、五行、三爻（由下而上，1 陽 0 陰）
  1: { name: "乾", image: "天", el: "金", bits: [1, 1, 1] },
  2: { name: "兌", image: "澤", el: "金", bits: [1, 1, 0] },
  3: { name: "離", image: "火", el: "火", bits: [1, 0, 1] },
  4: { name: "震", image: "雷", el: "木", bits: [1, 0, 0] },
  5: { name: "巽", image: "風", el: "木", bits: [0, 1, 1] },
  6: { name: "坎", image: "水", el: "水", bits: [0, 1, 0] },
  7: { name: "艮", image: "山", el: "土", bits: [0, 0, 1] },
  8: { name: "坤", image: "地", el: "土", bits: [0, 0, 0] },
};
const BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
const GENERATES = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
const CONTROLS = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };
const YAO_POS = ["初", "二", "三", "四", "五", "上"];
const FREE_PER_MONTH = 1;

let HEX = [];
let AI_READY = false;
let current = null;

const $ = (sel) => document.querySelector(sel);

function lunarParts(date) {
  // 23 點以後算隔天的子時
  const d = new Date(date);
  if (d.getHours() === 23) d.setDate(d.getDate() + 1);
  const parts = new Intl.DateTimeFormat("en-u-ca-chinese", {
    year: "numeric", month: "numeric", day: "numeric",
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  const year = parseInt(get("relatedYear") || get("year"), 10);
  const month = parseInt(get("month"), 10);
  const day = parseInt(get("day"), 10);
  const yearIdx = (((year - 4) % 12) + 12) % 12;
  const hourIdx = Math.floor((date.getHours() + 1) / 2) % 12;
  return { year, month, day, yearIdx, hourIdx };
}

function mod(n, m) {
  const r = n % m;
  return r === 0 ? m : r;
}

function findHex(bits) {
  return HEX.find((h) => h.lines.join("") === bits.join(""));
}

function relation(ti, yong) {
  if (ti === yong) return { key: "比和", verdict: "吉", say: "內外同心，照原本的計畫走就好。" };
  if (GENERATES[yong] === ti) return { key: "用生體", verdict: "大吉", say: "外面的力量在幫你，放心去做。" };
  if (CONTROLS[ti] === yong) return { key: "體克用", verdict: "小吉", say: "你掌握得住，但要多花點力氣。" };
  if (GENERATES[ti] === yong) return { key: "體生用", verdict: "小凶", say: "付出多、回收少，先想清楚值不值得。" };
  return { key: "用克體", verdict: "凶", say: "現在硬上容易吃虧，先等一等。" };
}

function castByNumbers(a, b, c) {
  // a → 上卦，b → 下卦，c → 動爻
  const up = mod(a, 8), lo = mod(b, 8), moving = mod(c, 6);
  const bits = [...TRIGRAMS[lo].bits, ...TRIGRAMS[up].bits];
  const changed = bits.slice();
  changed[moving - 1] = 1 - changed[moving - 1];
  const mutual = [bits[1], bits[2], bits[3], bits[2], bits[3], bits[4]];
  const ben = findHex(bits), bian = findHex(changed), hu = findHex(mutual);
  // 動爻在下卦 → 下卦為用、上卦為體；反之亦然
  const tiTri = moving <= 3 ? TRIGRAMS[up] : TRIGRAMS[lo];
  const yongTri = moving <= 3 ? TRIGRAMS[lo] : TRIGRAMS[up];
  return { ben, bian, hu, moving, bits, tiTri, yongTri, rel: relation(tiTri.el, yongTri.el) };
}

function castByMoment(date, holdMs) {
  // 梅花易數：年月日時為本，加上默念的時長（以 0.1 秒計）與放開當下的秒數，作為起卦之數
  const L = lunarParts(date);
  const base = (L.yearIdx + 1) + L.month + L.day;
  const hold = Math.max(1, Math.round(holdMs / 100));
  const sec = date.getSeconds() + 1;
  const r = castByNumbers(base + hold, base + (L.hourIdx + 1) + sec, base + (L.hourIdx + 1) + hold + sec);
  r.method = `${BRANCHES[L.yearIdx]}年 ${L.month}月 ${L.day}日 ${BRANCHES[L.hourIdx]}時・默念 ${(holdMs / 1000).toFixed(1)} 秒起卦`;
  r.slot = `${L.year}-${L.month}-${L.day}-${L.hourIdx}-${hold}-${sec}`;
  return r;
}

function hexSvg(bits, moving) {
  const w = 120, gap = 14, h = 10;
  let rows = "";
  for (let i = 0; i < 6; i++) {
    const y = (5 - i) * (h + gap);
    const cls = i === moving - 1 ? "yao moving" : "yao";
    const delay = `style="animation-delay:${i * 0.18}s"`;
    rows += bits[i]
      ? `<rect class="${cls}" ${delay} x="0" y="${y}" width="${w}" height="${h}" rx="2"/>`
      : `<g class="${cls}" ${delay}><rect x="0" y="${y}" width="${w * 0.42}" height="${h}" rx="2"/><rect x="${w * 0.58}" y="${y}" width="${w * 0.42}" height="${h}" rx="2"/></g>`;
  }
  return `<svg viewBox="0 0 ${w} ${6 * h + 5 * gap}" class="gua" aria-hidden="true">${rows}</svg>`;
}

function yaoLabel(hex, moving) {
  return hex.yao[moving - 1];
}

function render(r, question) {
  current = { ...r, question };
  const y = yaoLabel(r.ben, r.moving);
  $("#result").innerHTML = `
    <p class="method">${r.method}</p>
    ${question ? `<p class="question">所問：${escapeHtml(question)}</p>` : ""}
    ${hexSvg(r.bits, r.moving)}
    <p class="hex-no">第 ${r.ben.n} 卦</p>
    <h2 class="hex-name">${r.ben.full}</h2>
    <p class="scripture">「${r.ben.text}」</p>
    <div class="verdict v-${r.rel.verdict}">
      <span class="tag">${r.rel.verdict}</span>
      <p>${r.ben.plain}</p>
      <p class="sub">${r.rel.say}</p>
    </div>
    <div class="moving-line">
      <p class="label">動爻・${y.name}</p>
      <p class="scripture small">「${y.text}」</p>
    </div>
    <p class="bian">事情的走向 → 變卦 <b>${r.bian.full}</b>：${r.bian.plain}</p>
    <details class="more">
      <summary>進階卦象</summary>
      <ul>
        <li>本卦：${r.ben.full}（上${r.ben.upper}下${r.ben.lower}）</li>
        <li>互卦：${r.hu.full}，過程中會遇到的狀況：${r.hu.plain}</li>
        <li>變卦：${r.bian.full}</li>
        <li>體卦 ${r.tiTri.name}（${r.tiTri.el}），用卦 ${r.yongTri.name}（${r.yongTri.el}），${r.rel.key}</li>
      </ul>
    </details>
    <div class="ai-box" id="ai-box">${aiButtonHtml()}</div>
    <button class="ghost" id="again">再問一件事</button>
  `;
  $("#home").hidden = true;
  $("#result").hidden = false;
  $("#again").onclick = () => { $("#result").hidden = true; $("#home").hidden = false; $("#q").value = ""; window.scrollTo(0, 0); };
  bindAi();
  saveBook(r, question);
  window.scrollTo(0, 0);
}

// ---- AI 深解 ----
function monthKey() {
  const d = new Date();
  return `ai-${d.getFullYear()}-${d.getMonth() + 1}`;
}
function freeLeft() {
  return Math.max(0, FREE_PER_MONTH - parseInt(localStorage.getItem(monthKey()) || "0", 10));
}
function deviceId() {
  let id = localStorage.getItem("device-id");
  if (!id) { id = crypto.randomUUID(); localStorage.setItem("device-id", id); }
  return id;
}
function aiButtonHtml() {
  if (!AI_READY) return `<button class="primary" id="ai-go">AI 深解這一卦</button><p class="hint">即將開放</p>`;
  return freeLeft() > 0
    ? `<button class="primary" id="ai-go">AI 深解這一卦</button><p class="hint">本月免費 ${freeLeft()} 次</p>`
    : `<button class="primary" id="ai-go">AI 深解這一卦</button><p class="hint">本月免費次數用完了</p>`;
}
function bindAi() {
  $("#ai-go").onclick = () => {
    if (!AI_READY) return showComingSoon();
    if (freeLeft() <= 0) return showPaywall();
    if (!localStorage.getItem("ai-consent")) return showConsent();
    runAi();
  };
}
function showConsent() {
  $("#modal-body").innerHTML = `
    <h3>使用 AI 深解前</h3>
    <p>AI 深解會把你打的問題和這一卦的卦象，送到 Anthropic 的 Claude 模型產生解說。我們不會送出你的姓名或聯絡方式，也不會用你的問題做其他用途。</p>
    <p>解卦內容僅供參考，健康、法律、金錢等重大決定請找專業的人。</p>
    <button class="primary" id="consent-ok">我了解，開始深解</button>
    <button class="ghost" id="modal-close">先不要</button>`;
  $("#modal").hidden = false;
  $("#consent-ok").onclick = () => { localStorage.setItem("ai-consent", "1"); $("#modal").hidden = true; runAi(); };
  $("#modal-close").onclick = () => { $("#modal").hidden = true; };
}
function showComingSoon() {
  track("ai_interest");
  $("#modal-body").innerHTML = `
    <h3>AI 深解即將開放</h3>
    <p>開放後，每個月都能免費請 AI 針對你的問題，把這一卦講得更深、更細。</p>
    <p class="hint">你剛剛按的這一下我們記下了，想用的人越多，就會越快開放。</p>
    <button class="ghost" id="modal-close">好</button>`;
  $("#modal").hidden = false;
  $("#modal-close").onclick = () => { $("#modal").hidden = true; };
}
function showPaywall() {
  track("paywall_click");
  $("#modal-body").innerHTML = `
    <h3>本月的免費深解用完了</h3>
    <p>付費方案準備中，預計單次 NT$60。下個月 1 號會再送你 1 次。</p>
    <p class="hint">你剛剛按的這一下，我們就知道有人想要，謝謝你。</p>
    <button class="ghost" id="modal-close">好</button>`;
  $("#modal").hidden = false;
  $("#modal-close").onclick = () => { $("#modal").hidden = true; };
}
async function runAi() {
  const box = $("#ai-box");
  box.innerHTML = `<p class="loading">卦師推演中<span>．</span><span>．</span><span>．</span></p>`;
  const r = current;
  try {
    const res = await fetch("/api/yigua/reading", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        device: deviceId(),
        question: r.question || "",
        ben: r.ben.n, bian: r.bian.n, hu: r.hu.n, moving: r.moving,
        rel: r.rel.key, method: r.method,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "error");
    localStorage.setItem(monthKey(), String(parseInt(localStorage.getItem(monthKey()) || "0", 10) + 1));
    box.innerHTML = `<div class="ai-text">${formatAi(data.text)}</div>`;
  } catch (e) {
    box.innerHTML = `<p class="hint">${e.message === "monthly_used" ? "這台裝置本月的免費深解已經用過了。" : "卦師暫時離席，稍後再試一次。"}</p>` + aiButtonHtml();
    bindAi();
  }
}
function formatAi(text) {
  let html = "";
  let para = [];
  const flush = () => { if (para.length) html += `<p>${para.join("<br>")}</p>`; para = []; };
  for (const line of escapeHtml(text).split("\n")) {
    const t = line.trim();
    if (t.startsWith("#")) { flush(); html += `<h4>${t.replace(/^#+\s*/, "")}</h4>`; }
    else if (!t) flush();
    else para.push(t);
  }
  flush();
  return html;
}

// ---- 卦例簿 ----
function saveBook(r, question) {
  const book = JSON.parse(localStorage.getItem("book") || "[]");
  if (book[0] && book[0].slot === r.slot && book[0].question === (question || "")) return;
  book.unshift({ t: Date.now(), slot: r.slot, question: question || "", ben: r.ben.full, bian: r.bian.full, verdict: r.rel.verdict });
  localStorage.setItem("book", JSON.stringify(book.slice(0, 100)));
}
function showBook() {
  const book = JSON.parse(localStorage.getItem("book") || "[]");
  $("#modal-body").innerHTML = `<h3>卦例簿</h3>` + (book.length
    ? `<ul class="book">${book.map((b) => `<li><span>${new Date(b.t).toLocaleDateString("zh-TW")}</span> ${escapeHtml(b.question || "（未寫問題）")}<br><b>${b.ben}</b> → ${b.bian}・${b.verdict}</li>`).join("")}</ul>`
    : `<p class="hint">還沒有起過卦。</p>`) + `<button class="ghost" id="modal-close">關閉</button>`;
  $("#modal").hidden = false;
  $("#modal-close").onclick = () => { $("#modal").hidden = true; };
}

function track(name) {
  fetch("/api/yigua/event", { method: "POST", body: JSON.stringify({ name }), keepalive: true }).catch(() => {});
}
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function init() {
  HEX = await (await fetch("data/hexagrams.json")).json();
  fetch("/api/yigua/reading").then((r) => r.json()).then((d) => { AI_READY = Boolean(d.ready); }).catch(() => {});
  // 按住默念，放開起卦
  const btn = $("#cast");
  let downAt = 0;
  const start = (e) => { e.preventDefault(); downAt = performance.now(); btn.classList.add("holding"); };
  const end = (e) => {
    if (!downAt) return;
    e.preventDefault();
    const holdMs = performance.now() - downAt;
    downAt = 0;
    btn.classList.remove("holding");
    const r = castByMoment(new Date(), holdMs);
    const q = $("#q").value.trim();
    track("cast");
    btn.classList.add("pressed");
    setTimeout(() => { btn.classList.remove("pressed"); render(r, q); }, 650);
  };
  btn.addEventListener("pointerdown", start);
  btn.addEventListener("pointerup", end);
  btn.addEventListener("pointerleave", () => { if (downAt) btn.classList.remove("holding"); downAt = 0; });
  btn.addEventListener("contextmenu", (e) => e.preventDefault());
  $("#open-book").onclick = showBook;
  $("#cast-num").onclick = () => {
    const a = parseInt($("#n1").value, 10), b = parseInt($("#n2").value, 10);
    if (!(a > 0 && b > 0)) return;
    const L = lunarParts(new Date());
    const r = castByNumbers(a, b, a + b + L.hourIdx + 1);
    r.method = `報數 ${a}、${b}，${BRANCHES[L.hourIdx]}時起卦`;
    r.slot = `num-${a}-${b}-${Date.now()}`;
    track("cast_num");
    render(r, $("#q").value.trim());
  };
}
init();
