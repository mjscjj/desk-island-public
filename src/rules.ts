// 主人说了算：他自己按「默认」过日子（几点睡、干多快、端不端茶……），主人在设置里或者聊天里一句话就能改；
// 主人的指令（出来、去睡、快点、先做这个、这个不要了……）他可以嘟囔，但要照做。聊天时 AI 把主人的话转成 Cmd。
// 不依赖 three，服务端也用。

export type Pace = "slow" | "normal" | "fast";
export interface Rules {
  sleep: number; // 几点睡（小时，0~24）
  wake: number; // 几点起
  pace: Pace; // 干活快慢
  tea: boolean; // 电脑开久了端杯茶
  approach: boolean; // 主动来找你（打招呼、叫你来看造好的东西）
  gift: boolean; // 隔几天送个小礼物
}
export const RULES: Rules = { sleep: 23, wake: 7, pace: "normal", tea: true, approach: true, gift: true };
/** 装一件要几秒（醒着、电脑开着时攒力气） */
export const PACE_SEC: Record<Pace, number> = { slow: 40 * 60, normal: 20 * 60, fast: 8 * 60 };
export const PACE_NAME: Record<Pace, string> = { slow: "悠闲", normal: "正常", fast: "勤快" };
export const rulesOf = (s: { rules?: Partial<Rules> }): Rules => ({ ...RULES, ...s.rules });
/** 按作息，这个钟点该不该睡（跨午夜也对） */
export const bedtime = (r: Rules, h: number) => (r.sleep > r.wake ? h >= r.sleep || h < r.wake : h >= r.sleep && h < r.wake);

/** 主人的指令。wish 写心愿的原文（排着的或正在做的），对不上就按最像的那个 */
export type Cmd =
  | { do: "wake" } // 出来陪我：睡着也出来，醒着陪你，直到主人说去睡或者走开一阵
  | { do: "sleep" } // 去睡吧：不到点也去
  | { do: "come" } // 过来：走到岛前面来
  | { do: "rest" } // 先别干了：停工歇着，直到主人说接着干
  | { do: "work" } // 接着干 / 开工：停着的恢复
  | { do: "calm" } // 别闹了：闹别扭的收起来
  | { do: "diary" } // 现在就写篇日记（和给主人的纸条）
  | { do: "first"; wish: string } // 先做这个：插到最前面，正在做的放回排队的第一个
  | { do: "drop"; wish: string } // 这个不要了：排着的划掉；正在做的停下、造了一半的拆掉
  | { do: "set"; rules: Partial<Rules> }; // 改默认：几点睡几点起、干活快慢、端不端茶、主不主动找你、送不送礼物

export const CMDS = ["wake", "sleep", "come", "rest", "work", "calm", "diary", "first", "drop", "set"] as const;

/** 清洗 AI 给的指令：不认识的扔掉，字段不对的修正 */
export function cleanCmds(x: unknown): Cmd[] {
  if (!Array.isArray(x)) return [];
  const out: Cmd[] = [];
  for (const c of x.slice(0, 4)) {
    const d = c?.do;
    if (!CMDS.includes(d)) continue;
    if (d === "first" || d === "drop") { if (typeof c.wish === "string" && c.wish.trim()) out.push({ do: d, wish: c.wish.trim().slice(0, 60) }); continue; }
    if (d === "set") {
      const r: Partial<Rules> = {}, v = c.rules ?? {};
      const hr = (n: unknown) => (typeof n === "number" && n >= 0 && n <= 24 ? (Math.round(n * 2) / 2) % 24 : undefined); // 「12 点睡」AI 可能写 24
      if (hr(v.sleep) !== undefined) r.sleep = hr(v.sleep);
      if (hr(v.wake) !== undefined) r.wake = hr(v.wake);
      if (v.pace === "slow" || v.pace === "normal" || v.pace === "fast") r.pace = v.pace;
      for (const k of ["tea", "approach", "gift"] as const) if (typeof v[k] === "boolean") r[k] = v[k];
      if (Object.keys(r).length) out.push({ do: "set", rules: r });
      continue;
    }
    out.push({ do: d });
  }
  return out;
}

/** 给 AI 看的指令说明（聊天提示词里用） */
export const CMD_TEXT = `主人说了算：你平时按自己的作息和节奏过，但主人让你做的事，嘴上可以嘟囔两句，一定照做。主人的要求放进 do（可以几条）：
- {"do":"wake"} 叫你出来、陪他（睡着也起来）
- {"do":"sleep"} 让你去睡
- {"do":"come"} 让你过来、到前面来
- {"do":"rest"} 让你先别干了、歇着
- {"do":"work"} 让你接着干、开工、快去干活
- {"do":"calm"} 让你别闹了、别生气了
- {"do":"diary"} 让你现在写日记或纸条
- {"do":"first","wish":"心愿原文"} 让你先做某个排着的心愿（插队）
- {"do":"drop","wish":"心愿原文"} 某个心愿（排着的或正在做的）不要了
- {"do":"set","rules":{...}} 改你平时的习惯，只写要改的：sleep 几点睡、wake 几点起（0~24 的小时）、pace 干活快慢（"slow" 悠闲 / "normal" 正常 / "fast" 勤快）、tea 开久了要不要端茶、approach 要不要主动来找他、gift 要不要送小礼物（true / false）
造新东西不放 do，照旧写 goal。主人只是聊天、没让你做什么，do 写 []。`;
