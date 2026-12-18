// 測試版：AI 深解尚未開放（正式版程式在 project files 卜卦App/site）
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json; charset=utf-8" } });
export const onRequestGet = () => json({ ready: false });
export const onRequestPost = () => json({ error: "not_ready" }, 503);
