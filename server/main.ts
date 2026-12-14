// AI 小服务：页面把要用的状态带过来，这里只调模型、收拾结果、记花费，不存玩家数据。
import { createServer } from "node:http";
import { env } from "./env.ts";
import { ask } from "./llm.ts";
import { chatPrompt, planPrompt, makePrompt, diaryPrompt, firstLinePrompt, type Ctx } from "./prompts.ts";
import { clean } from "../src/spec.ts";
import { cleanCmds } from "../src/rules.ts";

const routes: Record<string, (b: any) => Promise<any>> = {
  async chat(b) { const p = chatPrompt(b.ctx as Ctx, b.history ?? [], String(b.msg).slice(0, 300)); const r = await ask("chat", p.system, p.user); return { reply: String(r.reply ?? "嗯？"), goal: r.goal ? String(r.goal).slice(0, 60) : null, do: cleanCmds(r.do) }; },
  async plan(b) {
    const p = planPrompt(b.ctx as Ctx, String(b.goal)); const r = await ask("plan", p.system, p.user);
    const steps = (Array.isArray(r.steps) ? r.steps : []).slice(0, 4).map((s: any) => ({ title: String(s.title ?? "小东西").slice(0, 12), idea: String(s.idea ?? ""), where: String(s.where ?? "") }));
    return { steps: steps.length ? steps : [{ title: String(b.goal).slice(0, 8), idea: String(b.goal) }], say: String(r.say ?? "好，交给我。") };
  },
  async firstline(b) { const p = firstLinePrompt(b.ctx as Ctx, String(b.name).slice(0, 12), b.said ? String(b.said).slice(0, 60) : null, String(b.use)); const r = await ask("firstline", p.system, p.user); return { line: String(r.line ?? "").slice(0, 30) }; },
  async make(b) { const p = makePrompt(String(b.goal), String(b.title), String(b.idea), b.kind ? String(b.kind) : undefined); const r = await ask(b.small ? "gift" : "make", p.system, p.user); return clean(r, b.small ? 12 : 40); },
  async diary(b) {
    const p = diaryPrompt(b.ctx as Ctx, String(b.day), b.first ?? null, b.last ?? null, Number(b.giftDays ?? 99)); const r = await ask("diary", p.system, p.user);
    return { diary: String(r.diary ?? ""), note: String(r.note ?? ""), summary: String(r.summary ?? b.ctx.summary ?? ""), gift: r.gift?.title ? { title: String(r.gift.title).slice(0, 8), idea: String(r.gift.idea ?? "") } : null };
  },
};

createServer(async (req, res) => {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-headers", "content-type");
  if (req.method === "OPTIONS") return res.end();
  const name = req.url?.replace(/^\/api\//, "").split("?")[0] ?? "";
  const fn = routes[name];
  if (!fn || req.method !== "POST") { res.statusCode = 404; return res.end(); }
  let body = ""; for await (const c of req) body += c;
  try { const out = await fn(JSON.parse(body)); res.setHeader("content-type", "application/json"); res.end(JSON.stringify(out)); }
  catch (e) { console.error(name, e); res.statusCode = 500; res.end(JSON.stringify({ error: String(e) })); }
}).listen(env.port, () => console.log(`AI 小服务 :${env.port}`));
