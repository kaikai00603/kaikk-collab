// Cloudflare Pages Function：POST /api/inquiry
// 把合作詢問表單寄到凱的信箱（用 Resend 寄信）。
// 需要在 Cloudflare Pages → Settings → Variables and Secrets 設定：
//   RESEND_API_KEY  （Secret，Resend 後台產生）
//   INQUIRY_TO      收件信箱
//   INQUIRY_FROM    寄件人，例如「凱的食尚日記 <collab@kaikk.tw>」（網域要先在 Resend 驗證）
const LIMITS = { brand: 100, name: 60, email: 120, type: 40, timeline: 100, budget: 100, message: 3000 };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export async function onRequestPost({ request, env }) {
  let data;
  try { data = await request.json(); } catch { return json({ ok: false, error: "bad_json" }, 400); }

  // 機器人欄位有填就假裝成功
  if (data.website) return json({ ok: true });

  const f = {};
  for (const [k, max] of Object.entries(LIMITS)) f[k] = String(data[k] ?? "").trim().slice(0, max);
  if (!f.brand || !f.name || !f.message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) {
    return json({ ok: false, error: "missing_fields" }, 422);
  }
  if (!env.RESEND_API_KEY || !env.INQUIRY_TO || !env.INQUIRY_FROM) return json({ ok: false, error: "not_configured" }, 503);

  const rows = [["品牌名稱", f.brand], ["聯絡人", f.name], ["Email", f.email], ["合作類型", f.type || "未選"], ["預計時程", f.timeline || "未填"], ["預算範圍", f.budget || "未填"]];
  const html = `<table cellpadding="6">${rows.map(([k, v]) => `<tr><td><b>${k}</b></td><td>${esc(v)}</td></tr>`).join("")}</table><p><b>需求說明</b></p><p style="white-space:pre-wrap">${esc(f.message)}</p>`;
  const text = rows.map(([k, v]) => `${k}：${v}`).join("\n") + `\n\n需求說明：\n${f.message}`;

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.INQUIRY_FROM, to: [env.INQUIRY_TO], reply_to: f.email, subject: `【合作詢問】${f.brand}／${f.type || "未選類型"}`, html, text }),
  });
  if (!r.ok) return json({ ok: false, error: "send_failed" }, 502);
  return json({ ok: true });
}

export const onRequest = () => json({ ok: false, error: "method_not_allowed" }, 405);
