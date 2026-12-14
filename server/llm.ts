// 调模型：一律要 JSON 回来；每次记一行花费到 data/cost.jsonl
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { env } from "./env.ts";

const cfg = JSON.parse(readFileSync(new URL("./config.json", import.meta.url), "utf8"));
mkdirSync(env.dataDir, { recursive: true });

export async function ask(kind: string, system: string, user: string): Promise<any> {
  const t0 = Date.now();
  const r = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${env.key}` },
    body: JSON.stringify({ model: cfg.model, messages: [{ role: "system", content: system }, { role: "user", content: user }], response_format: { type: "json_object" }, temperature: 0.9 }),
  });
  if (!r.ok) throw new Error(`模型 ${r.status} ${(await r.text()).slice(0, 200)}`);
  const j: any = await r.json();
  const u = j.usage ?? {};
  const cached = u.prompt_cache_hit_tokens ?? 0, input = (u.prompt_tokens ?? 0) - cached, out = u.completion_tokens ?? 0;
  const usd = (input * cfg.price.in + cached * cfg.price.cached + out * cfg.price.out) / 1e6;
  appendFileSync(`${env.dataDir}/cost.jsonl`, JSON.stringify({ t: new Date().toISOString(), kind, model: cfg.model, in: input, cached, out, usd: +usd.toFixed(6), ms: Date.now() - t0 }) + "\n");
  return JSON.parse(j.choices[0].message.content);
}
