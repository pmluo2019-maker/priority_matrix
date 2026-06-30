// functions/llm.js  —  Cloudflare Pages Function, serves POST /llm
//
// 与之前决策工具同构的共享代理：前端不持有任何密钥，所有 LLM 调用走这里。
// 同时兼容两种入参：
//   单轮  { system, prompt }                      或  { system, user }
//   多轮  { messages: [{role, content}, ...] }
// 透传 DeepSeek（OpenAI 兼容）原始响应，前端用 extractText() 取文本。
//
// 部署前：在 Pages 项目 → Settings → Environment variables 里加 DEEPSEEK_API_KEY，
//        并务必轮换掉之前误暴露过的那把旧 key。
// 注意：本文件要和 time-coins.html 同属一个 Pages 项目，/llm 才能解析。

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const DEEPSEEK_URL = "https://api.deepseek.com/v1/chat/completions";

export async function onRequestOptions() {
  return new Response(null, { headers: CORS });
}

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DEEPSEEK_API_KEY) {
      return json({ error: "missing DEEPSEEK_API_KEY in Pages env vars" }, 500);
    }

    const body = await request.json();

    // 归一化：单轮简写 → messages
    let messages = body.messages;
    if (!Array.isArray(messages) || messages.length === 0) {
      messages = [];
      if (body.system) messages.push({ role: "system", content: body.system });
      messages.push({ role: "user", content: body.prompt ?? body.user ?? "" });
    }

    const payload = {
      model: body.model || "deepseek-v4-pro",
      messages,
      temperature: body.temperature ?? 0.3,
      max_tokens: body.max_tokens ?? 1024,
      stream: false,
    };
    if (body.response_format) payload.response_format = body.response_format;

    const upstream = await fetch(DEEPSEEK_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
      },
      body: JSON.stringify(payload),
    });

    // 透传上游响应（含原始状态码），前端 extractText 已兼容 choices[].message.content
    const data = await upstream.text();
    return new Response(data, {
      status: upstream.status,
      headers: { "Content-Type": "application/json", ...CORS },
    });
  } catch (e) {
    return json({ error: String(e && e.message || e) }, 500);
  }
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}
