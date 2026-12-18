// 記錄起卦次數與「付費按鈕」點擊數，用來判斷有沒有人想付費（KV 綁定 BUGUA_KV，沒綁就略過）
const ALLOWED = new Set(["cast", "cast_num", "paywall_click", "ai_interest"]);

export async function onRequestPost({ request, env }) {
  const kv = env.BUGUA_KV;
  if (!kv) return new Response(null, { status: 204 });
  let name;
  try { ({ name } = await request.json()); } catch { return new Response(null, { status: 400 }); }
  if (!ALLOWED.has(name)) return new Response(null, { status: 400 });
  const day = new Date().toISOString().slice(0, 10);
  const key = `evt:${day}:${name}`;
  const n = parseInt(await kv.get(key) || "0", 10);
  await kv.put(key, String(n + 1));
  return new Response(null, { status: 204 });
}
