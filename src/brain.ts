// 居民的「脑子」：存档、时间、力气、目标和步骤、调 AI（聊天、拆目标、出零件清单、睡前日记和纸条）。
// 还管他对主人的态度：耐心（被戳）、亲密度（慢慢长）、心愿成真仪式、什么时候主动来找你。
// 动作交给 Life，摆东西交给 World，这里只管什么时候做什么。
import * as THREE from "three";
import { load, store, dayKey, type Save, type Built, type Step, type Goal } from "./save.ts";
import { FIRST_GOAL, TENT } from "./presets.ts";
import { fit, type Creation } from "./spec.ts";
import type { Life, Activity } from "./life.ts";
import type { World, Site } from "./world.ts";
import type { Fx } from "./fx.ts";
import { pondMask, streamMask } from "./island.ts";
import { Lines, TEMPER } from "./lines.ts";
import { CHARACTERS, type Kind } from "./characters.ts";
import { rulesOf, bedtime, PACE_SEC, type Cmd } from "./rules.ts";

// 气泡上带的小图标（界面那边画）
export interface SayOpts { icon?: "heart" | "wow" | "vein" | "sweat" | "dots"; ms?: number }
const TIERS = ["刚认识", "熟了", "好朋友", "家人"];
const tierOf = (b: number) => (b >= 250 ? 3 : b >= 100 ? 2 : b >= 30 ? 1 : 0);
const BOND_DAY_MAX = 25;
const APPROACH_GAP = 40 * 60; // 主动找你最多大约 40 分钟一次
const WOKE_SEC = 10 * 60; // 半夜被叫起来：主人这么久没理他就回去睡
const NAP_SEC = 2 * 3600; // 不到点被叫去睡：最多睡这么久（主人叫他就起来）

export class Brain {
  s: Save;
  thinking = false; // 在等 AI
  onChange = () => {}; // 界面刷新
  onSay = (_t: string) => {}; // 他主动说话（进聊天记录）
  onSpeak = (_t: string, _o?: SayOpts) => {}; // 头顶冒一句话（不进聊天记录）
  onSayAt = (_id: number, _t: string) => {}; // 从某件造物身上冒泡（亮相时说来历）
  fx: Fx | null = null;
  useFx(fx: Fx) { this.fx = fx; for (const b of this.s.built) if (b.seen === false) fx.sparkle(b.id, true); }
  lines: Lines;
  private temper;
  private wait = 0; // AI 出错后过多久再试
  private wasAsleep: boolean | null = null;
  constructor(private world: World, private life: Life, private api: string, private face: number, private pace: number, fresh: boolean) {
    this.s = fresh ? this.newSave() : load(() => this.newSave());
    this.lines = new Lines(life.kind);
    this.temper = TEMPER[life.kind];
    life.temper = this.temper;
    for (const b of this.s.built) world.place(b);
    this.updateHome();
    this.paveAll();
    const cur = this.currentBuilt();
    this.arrangePaused();
    life.setSite(cur ? world.sites.get(cur.id)! : null);
    life.spawn(life.door.clone());
    life.onPlaced = () => { this.s.budget = Math.max(0, this.s.budget - 1); this.save(); this.onChange(); };
    life.onComplete = () => this.stepDone();
    life.chooser = () => this.idleActivity();
    life.onCalm = () => this.calm();
    life.onPeekCaught = () => this.say(["peekCaught"]);
    life.tier = this.tier;
  }

  private newSave(): Save {
    const s: Save = { v: 4, name: "小栗", kind: this.life.kind, built: [], home: null, goal: { text: FIRST_GOAL.text, steps: FIRST_GOAL.steps.map((x) => ({ ...x })) }, queue: [], budget: 1, memory: { summary: "", diary: [] }, today: { day: dayKey(), events: [], first: -1, last: -1 }, chat: [], note: null, nextId: 1, bond: 0, bondDay: { day: dayKey(), n: 0 }, stats: { pokes: 0, strikes: 0, makeups: 0, pets: 0, teas: 0 } };
    const tent: Built = { id: s.nextId++, creation: TENT, at: [1.7, 0.4, this.face], placed: TENT.parts.length, seen: true };
    s.built.push(tent); s.home = tent.id;
    s.today.events.push("搬到了这座小岛上，先住帐篷。");
    s.note = { text: "我搬来啦！先住帐篷，今天就给自己盖个家。你开着电脑，我就有力气干活。" };
    return s;
  }
  save() { store(this.s); }
  /** 换角色（设置里选）：存下来，页面刷新后生效 */
  setKind(k: Kind) { this.s.kind = k; this.save(); }
  get rules() { return rulesOf(this.s); }
  /** 家收起来了（或者压根没有）：晚上只能露天睡 */
  get homeless() { const h = this.s.home; return h === null || !this.s.built.some((b) => b.id === h && b.placed >= b.creation.parts.length); }
  private moanAt = -20 * 60; // 上次念叨「我家呢」
  /** 没家时睡哪：离门口最近、看得见脸的一棵树前面，背靠树坐着打盹（跟白天靠树打盹一个样）；找不到树就在门口附近空地上侧躺 */
  private outdoorBed() {
    const d = new THREE.Vector3(0.58, 0, 0.81), door = this.life.door;
    const spots = this.world.trees.map((t) => new THREE.Vector3(t.x, 0, t.z).addScaledVector(d, 1.05 * t.s))
      .filter((p) => !this.world.hidden(p.x, p.z) && pondMask(p.x, p.z) < 0.05 && streamMask(p.x, p.z) < 0.05 && !this.taken(p.x, p.z))
      .sort((a, b) => a.distanceTo(door) - b.distanceTo(door));
    return spots.length ? { pos: spots[0], yaw: Math.atan2(d.x, d.z), tree: true } : { pos: this.clearSpot(door), yaw: Math.atan2(this.life.camDir.x, this.life.camDir.z), tree: false };
  }
  get tier() { return tierOf(this.s.bond); }
  private bondAdd(n: number) {
    const d = dayKey(); if (this.s.bondDay.day !== d) this.s.bondDay = { day: d, n: 0 };
    const k = Math.min(n, BOND_DAY_MAX - this.s.bondDay.n); if (k <= 0) return;
    this.s.bondDay.n += k; this.s.bond += k; this.life.tier = this.tier;
  }

  private awake = 0; // 这次开着电脑醒着多久（秒）
  private clock = 0; // 一直走的钟（秒），算戳的间隔、主动找你的间隔
  private teaAt = 90 * 60; // 连着开 90 分钟端一杯茶，之后每 2 小时一杯
  private lastLine = "";
  private say(keys: string[], vars: Record<string, string | number> = {}, o?: SayOpts) {
    const t = this.lines.pick(keys, this.tier, vars); if (!t) return;
    this.lastLine = t; this.onSpeak(t, o);
  }

  // —— 主人碰他 ——
  private annoy = 0; private annoyAt = 0; // 耐心扣了多少（越大越烦），每秒回 0.15
  private sulkPokes = 0;
  private strikeLogged = false;
  private lastTouch = 0; // 主人上次碰岛（鼠标在岛上动、点）的时间
  private petSaid = -99; private bellySaid = false;
  /** 鼠标在岛上动、点了东西：主人在。离开很久回来，他会冲你挥手 */
  touched() {
    const prev = this.lastTouch;
    this.lastTouch = this.clock;
    if (this.wokeUntil > this.clock) this.wokeUntil = Math.max(this.wokeUntil, this.clock + WOKE_SEC); // 被叫起来陪着：主人一直在就一直陪
    if (prev > 0 && this.clock - prev > 30 * 60 && this.awake > 60 && this.rules.approach && !this.asleep) this.approach("welcome", "heart");
  }
  /** 主人点了他一下。偶尔点：蹦一下冒个心，说句跟眼下有关的话；连着戳就越来越有意见（第 5 节的阶梯） */
  poke() {
    const l = this.life, p = this.progress(), k = l.doing;
    this.touched(); this.s.stats.pokes++;
    if (l.serving) { l.thank(); this.s.stats.teas++; this.bondAdd(2); this.event("主人接过了我端的茶。"); return this.say(["teaThanks"], {}, { icon: "heart" }); }
    // 在招手叫你看新造好的东西：点他就算来看了
    if (l.calling && this.ritual) { const id = this.ritual; l.endCall(true); return this.reveal(id); }
    if (l.calling) { l.endCall(true); l.poke(); return this.say(["poke"], {}, { icon: "heart" }); }
    if (l.reacting === "makeup" || l.reacting === "pet") return;
    if (l.sulking) {
      if (l.reacting === "sulk") this.sulkPokes++; // 摊手那两秒里的戳不算
      l.sulkMore(this.sulkPokes);
      if (this.sulkPokes >= 5 || this.temper.style === "fake") return; // 举牌子，不说话；装睡被戳由「被发现了」那句接
      return this.say(this.sulkPokes >= 2 ? ["sulk"] : ["sulk", "grumble"], {}, { icon: "dots" });
    }
    // 还有没来看的新东西：先拉你去看
    const unseen = this.unseen();
    if (unseen && this.annoy < 0.5) return this.showUnseen(unseen);
    const working = l.busy && !!p?.step, thinking = this.thinking;
    const vars = { step: p?.step ?? "", placed: p?.placed ?? 0, parts: p?.parts ?? 0 };
    this.annoy = Math.max(0, this.annoy - (this.clock - this.annoyAt) * 0.15) + (working || thinking ? this.temper.costWork : this.temper.costIdle);
    this.annoyAt = this.clock;
    const level = this.annoy >= 2 ? 3 : this.annoy >= 1.25 ? 2 : this.annoy >= 0.5 ? 1 : 0;
    const walk = level >= 1 && this.blocked(l.pos) ? this.clearSpot(l.pos) : undefined; // 被东西挡着就先走到旁边空地上再反应
    if (level === 3) {
      if (!l.interrupt("shrug", 2.2, walk)) return;
      this.sulkPokes = 0; this.s.stats.strikes++;
      if (!this.strikeLogged) { this.strikeLogged = true; this.event(`主人一直戳我${working ? "，活都干不下去" : ""}，我双手一摊罢工了一会儿。`); }
      return this.say(working ? ["shrugWork", "shrug"] : ["shrug"], vars, { icon: "sweat" });
    }
    if (level === 2) {
      if (!l.interrupt("stomp", 2, walk)) return;
      return this.say(l.lastPart ? ["stompLast", "stomp"] : working ? ["stompWork", "stomp"] : ["stomp"], vars, { icon: "vein" });
    }
    if (level === 1) {
      if (!l.interrupt("huh", 1.4, walk)) return;
      const ctx = l.lastPart ? "huhLast" : thinking ? "huhThinking" : k === "fish" ? "huhFish" : k === "swing" ? "huhSwing" : working ? "huhWork" : null;
      return this.say(ctx ? [ctx, "huh"] : ["huh"], vars, { icon: "wow" });
    }
    this.strikeLogged = false;
    l.poke();
    if (this.tier >= 2 && Math.random() < 0.25) this.fx?.burst(l.pos.clone().add(new THREE.Vector3(0, 1.6, 0)), 7, 0.35, true); // 好朋友以后：偶尔冒一串小心
    const ctx = thinking ? "pokeThinking" : working ? "pokeWork" : k === "fish" ? "pokeFish" : k === "swing" ? "pokeSwing" : k === "lie" ? "pokeLie" : k === "sit" ? "pokeSit" : null;
    this.say(ctx ? [ctx, "poke"] : ["poke"], vars, { icon: "heart" });
  }
  /** 赌气时间到，自己消气了 */
  private calm() { this.annoy = 0; this.sulkPokes = 0; this.say(["calm"]); }
  /** 鼠标在他头上来回蹭：摸头。赌气时就是哄 */
  pet() {
    this.touched();
    const r = this.life.pet(); if (!r) return;
    if (r === "makeup") {
      this.annoy = 0; this.sulkPokes = 0; this.s.stats.makeups++; this.bondAdd(3);
      this.fx?.burst(this.life.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), 10, 0.5, true);
      this.event("我在赌气，主人摸了摸我的头，就原谅他了。");
      return this.say(["makeup"], {}, { icon: "heart" });
    }
    if (r === "belly" && !this.bellySaid) { this.bellySaid = true; return this.say(["petLong"], {}, { icon: "heart" }); }
    if (r === "pet" && this.clock - this.petSaid > 6) {
      if (this.clock - this.petSaid > 600) { this.bondAdd(1); this.s.stats.pets++; }
      this.petSaid = this.clock; this.bellySaid = false;
      this.say(["pet"], {}, { icon: "heart" });
    }
  }
  /** 鼠标停在他身上一会儿：抬头看你，闲着就挥挥手 */
  hovered() { if (this.life.wave()) this.touched(); }
  /** 他睡着时点房子（没家时点露天睡着的他）：窗户亮一下灯，他就出来（半夜也出来，一脸困） */
  knock() {
    if (!this.life.sleeping) return;
    this.touched();
    if (!this.homeless) this.fx?.flash(this.s.home!);
    this.command({ do: "wake" });
  }
  /** 点了岛上空地：他好奇地小跑过去看看 */
  curious(x: number, z: number) {
    this.touched();
    if (pondMask(x, z) > 0.3 || streamMask(x, z) > 0.3 || Math.hypot(x, z) > 4.8) return;
    if (!this.life.see(new THREE.Vector3(x, 0, z))) return;
    this.life.onSeen = () => { if (Math.random() < 0.7) this.say(["curiousFound"]); };
  }
  /** 主人点了一件造物（界面冒来历泡）。新造好还没看的就是来看了；看过的他走过去补一句 */
  seeThing(id: number) {
    this.touched();
    const b = this.s.built.find((x) => x.id === id); if (!b || b.placed < b.creation.parts.length) return;
    if (!b.seen) { if (this.life.calling) this.life.endCall(true); return this.reveal(id); }
    if (b.creation.mail || this.life.busy || this.life.sulking) return;
    const site = this.world.sites.get(id)!, spot = this.besideOf(site);
    if (!this.life.see(spot)) return;
    this.life.onSeen = () => this.sayHistory(b);
  }
  private sayHistory(b: Built) {
    const ms = (k: string) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d).getTime(); };
    const days = b.day ? Math.round((ms(dayKey()) - ms(b.day)) / 864e5) : 0;
    const when = days <= 0 ? "今天" : days === 1 ? "昨天" : `${days} 天前`;
    const who = b.by === "me" ? "你让我造的" : b.by === "gift" ? "我送你的" : "我自己造的";
    const use = { sit: "我常来坐坐", fish: "我常在这儿钓鱼", swing: "我常来荡", lie: "我常来躺一会儿", look: "我常来看看" }[b.creation.uses?.[0]?.kind ?? "look"];
    this.onSpeak(`这是${when}${who}${b.creation.name}${b.creation.uses?.length ? `，${use}` : ""}`);
  }

  /** 岛前面（朝主人这边）一块看得见、不在水里的空地；near：尽量挨着这儿 */
  private frontSpot(near?: THREE.Vector3) {
    const az = Math.atan2(this.life.camDir.z, this.life.camDir.x);
    const cands: THREE.Vector3[] = [];
    for (const r of [3.6, 3.0, 4.2, 2.4]) for (const da of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8]) {
      const x = Math.cos(az + da) * r, z = Math.sin(az + da) * r;
      if (pondMask(x, z) < 0.05 && streamMask(x, z) < 0.05 && !this.world.hidden(x, z) && !this.taken(x, z)) cands.push(new THREE.Vector3(x, 0, z));
    }
    if (!cands.length) return this.life.door.clone();
    if (near) cands.sort((a, b) => a.distanceTo(near) - b.distanceTo(near));
    return cands[0];
  }
  /** (x, z) 上已经立着东西（造物、心愿板） */
  private taken(x: number, z: number) {
    const b = this.world.board.position;
    return Math.hypot(b.x - x, b.z - z) < 0.9 || [...this.world.sites.values()].some((st) => Math.hypot(st.built.at[0] - x, st.built.at[1] - z) < 0.9);
  }
  /** 站在 p 会不会被东西挡住（身子左右两边也看） */
  private blocked(p: THREE.Vector3) {
    const side = new THREE.Vector3(-this.life.camDir.z, 0, this.life.camDir.x).multiplyScalar(0.35);
    const st = this.life.temper.style, reach = st === "sleep" || st === "fake" ? [0, 1, -1, 2, -2, 3, -3] : [0, 1, -1]; // 会躺下赌气的，身子横过来要多留地方
    return reach.some((k) => this.world.hidden(p.x + side.x * k, p.z + side.z * k));
  }
  /** p 附近一块不被挡、不在水里的空地（优先朝主人这边） */
  private clearSpot(p: THREE.Vector3) {
    const cam = Math.atan2(this.life.camDir.z, this.life.camDir.x);
    for (const r of [1.0, 1.5, 2.1]) for (const da of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
      const x = p.x + Math.cos(cam + da) * r, z = p.z + Math.sin(cam + da) * r;
      if (Math.hypot(x, z) < 4.8 && pondMask(x, z) < 0.05 && streamMask(x, z) < 0.05 && !this.blocked(new THREE.Vector3(x, 0, z)) && !this.taken(x, z)) return new THREE.Vector3(x, 0, z);
    }
    return this.frontSpot(p);
  }
  /** 东西靠主人这边的旁边（他站这儿指给你看） */
  private besideOf(site: Site) {
    const c = site.group.position, cam = this.life.camDir;
    for (const [f, side] of [[1.3, 0.7], [1.3, -0.7], [1.6, 0], [1.0, 1.1]] as const) {
      const p = c.clone().addScaledVector(cam, f).add(new THREE.Vector3(-cam.z, 0, cam.x).multiplyScalar(side)).setY(0);
      if (pondMask(p.x, p.z) < 0.1 && streamMask(p.x, p.z) < 0.1 && Math.hypot(p.x, p.z) < 4.8) return p;
    }
    return this.frontSpot(c);
  }
  /** 这次开电脑第一次见面打个招呼（按时段） */
  private greet(h: number) {
    // 熟了以后：每天第一次见面跑到岛前面冲你挥手
    const today = dayKey();
    if (this.tier >= 1 && this.rules.approach && this.s.greetDay !== today && this.life.visible && this.life.call(this.frontSpot(), 6)) { this.s.greetDay = today; this.lastApproach = this.clock; }
    this.say([h < 11 ? "hello.morning" : h < 14 ? "hello.noon" : h < 18 ? "hello.afternoon" : "hello.evening"]);
  }
  event(t: string) { this.s.today.events.push(t); if (this.s.today.events.length > 40) this.s.today.events.shift(); }

  // —— 心愿成真仪式（第 8 节）——
  private ritual: number | null = null; // 正在招手叫你来看的那件
  private finale: Built[] | null = null; // 整个心愿完工了，仪式后大家一起弹一下
  private timers: { at: number; fn: () => void }[] = [];
  private later(sec: number, fn: () => void) { this.timers.push({ at: this.clock + sec, fn }); }
  private unseen() { return this.s.built.find((b) => b.seen === false && b.placed >= b.creation.parts.length && this.world.sites.has(b.id)) ?? null; }
  /** 跑到岛前面冲你招手：「造好啦！来看看～」，东西上方冒小星星。你不来，大约 1 分钟后他自己先去试 */
  private callFor(b: Built) {
    const site = this.world.sites.get(b.id); if (!site) return;
    this.fx?.sparkle(b.id, true);
    this.ritual = b.id;
    if (!this.life.call(this.frontSpot(site.group.position), 60, "spark")) { this.ritual = null; return; }
    this.say(b.said ? ["doneWish", "done"] : ["done"], { name: b.creation.name }, { icon: "heart", ms: 8000 });
    this.life.onCallEnd = (answered) => { if (this.ritual !== b.id) return; this.ritual = null; if (!answered) this.tryNew(b, false); };
  }
  /** 你还没看：下次点他，他跑到那样东西旁边指给你看 */
  private showUnseen(b: Built) {
    const site = this.world.sites.get(b.id)!;
    this.say(["notSeen"], { name: b.creation.name }, { icon: "wow" });
    this.ritual = b.id;
    if (!this.life.call(this.besideOf(site), 25, "spark")) { this.ritual = null; return; }
    this.life.onCallEnd = () => { if (this.ritual === b.id) this.ritual = null; };
  }
  /** 你来看了：东西弹一下、飘一阵花瓣，从它身上冒泡说来历（用你的原话），然后他第一个去试 */
  private reveal(id: number) {
    const b = this.s.built.find((x) => x.id === id); if (!b) return;
    this.ritual = null; b.seen = true; this.save();
    this.fx?.sparkle(id, false); this.fx?.bounce(id);
    const top = this.fx?.topOf(id); if (top) this.fx!.burst(top, 26, 1.3);
    const [, m, d] = (b.day ?? dayKey()).split("-");
    const text = b.said ? `「${b.creation.name}」· 你 ${m} 月 ${d} 日说「${b.said}」` : b.id === this.s.home ? `「${b.creation.name}」· 我的新家` : `「${b.creation.name}」· ${m} 月 ${d} 日造好`;
    this.onSayAt(id, text);
    this.bondAdd(4); this.event(`主人来看了刚造好的「${b.creation.name}」。`);
    this.life.poke();
    this.later(2.6, () => this.tryNew(b, true));
  }
  /** 他第一个试用新东西，说一句（造好时 AI 写好的）；之后整个心愿完工就收个尾 */
  private tryNew(b: Built, seen: boolean) {
    const site = this.world.sites.get(b.id); if (!site) return;
    const a = this.usesOf(site)[0] ?? this.lookAt(site); a.dur = 14; // 试一会儿就回去干活
    if (this.life.tryOut(a)) this.later(2.5, () => this.onSpeak(b.tryLine || this.lines.pick(["tryFallback"], this.tier), { icon: "heart" }));
    if (seen && this.finale) { const f = this.finale; this.finale = null; this.later(9, () => this.celebrate(f)); }
  }
  /** 整个心愿完工：这几样依次弹一下，他站到它们前面张开双手 */
  private celebrate(list: Built[]) {
    list.forEach((b, i) => this.fx?.bounce(b.id, i * 0.35));
    const c = list.reduce((v, b) => v.add(new THREE.Vector3(b.at[0], 0, b.at[1])), new THREE.Vector3()).multiplyScalar(1 / list.length);
    if (this.life.call(this.frontSpot(c), 6, "heart", true)) this.say(["finale"], { goal: this.lastGoal }, { icon: "heart", ms: 7000 });
    for (const b of list) { const t = this.fx?.topOf(b.id); if (t) this.fx!.burst(t, 12, 0.9); }
  }
  private lastGoal = "";

  // —— 主动找你（第 7 节）——
  private lastApproach = -APPROACH_GAP + 10 * 60; // 开电脑头 10 分钟不来
  private bedtimeDay = ""; private itchyDay = ""; private lonelyAt = -1e9;
  private weatherNews: "rain" | "snow" | "bow" | null = null;
  /** 天气变了（写日记会提，出彩虹、下雪会拉你看） */
  weather(k: string, was: string) {
    this.event(k === "rain" ? "下起了小雨。" : k === "snow" ? "下雪了。" : k === "bow" ? "雨停了，出了彩虹。" : was === "rain" ? "雨停了。" : "雪停了。");
    if (k === "rain" || k === "snow" || k === "bow") this.weatherNews = k;
  }
  private approach(key: string, icon: "heart" | "spark" | "letter" = "heart") {
    const l = this.life;
    if (l.calling || l.reacting || l.serving || l.state === "talk" || !l.visible) return false;
    if (!l.call(this.frontSpot(), 30, icon)) return false;
    this.lastApproach = this.clock;
    this.say([key], {}, { icon: "heart", ms: 8000 });
    l.onCallEnd = () => {};
    return true;
  }
  private checkApproach() {
    if (!this.rules.approach || this.clock - this.lastApproach < APPROACH_GAP || typeof document !== "undefined" && document.hidden) return;
    const h = this.hour, today = dayKey();
    if (bedtime(this.rules, (h + 0.4) % 24) && !bedtime(this.rules, h) && this.bedtimeDay !== today) { this.bedtimeDay = today; this.approach("bedtime"); return; }
    if (this.weatherNews) { const k = this.weatherNews; this.weatherNews = null; this.approach(k); return; }
    if (this.awake > 2 * 3600 && this.clock - this.lastTouch > 2 * 3600 && this.clock - this.lonelyAt > 2 * 3600) { // 坐到岛前面晃着腿看你
      const l = this.life; if (l.calling || l.reacting || l.serving || !l.visible || l.busy) return;
      const p = this.frontSpot(), yaw = Math.atan2(l.camDir.x, l.camDir.z);
      if (l.tryOut({ kind: "sit", pos: p, seat: 0, yaw, dur: 45 })) { this.lonelyAt = this.lastApproach = this.clock; this.say(["lonely"], {}, { icon: "heart", ms: 8000 }); }
      return;
    }
    if (!this.s.goal && !this.s.queue.length && this.itchyDay !== today && Date.now() - (this.s.wishAt ?? 0) > 864e5) { this.itchyDay = today; this.approach("itchy"); }
  }

  get step(): Step | null { return this.s.goal?.steps.find((st) => !this.stepFinished(st)) ?? null; }
  private stepFinished(st: Step) { const b = st.builtId ? this.s.built.find((x) => x.id === st.builtId) : null; return !!b && b.placed >= b.creation.parts.length; }
  private currentBuilt() { const st = this.step; return st?.builtId ? this.s.built.find((b) => b.id === st.builtId) ?? null : null; }
  progress() {
    const b = this.currentBuilt(), st = this.step, g = this.s.goal;
    if (!g) return null;
    const i = st ? g.steps.indexOf(st) : g.steps.length;
    return { goal: g.text, step: st?.title ?? null, stepNo: i + 1, steps: g.steps.length, placed: b?.placed ?? 0, parts: b?.creation.parts.length ?? 0 };
  }
  /** 从家门口到每样造好的东西都铺上踏脚石（换了家就重铺） */
  private paveAll() {
    for (const st of this.world.sites.values()) { if (st.path) { this.world.group.remove(st.path); st.path = undefined; } }
    for (const b of this.s.built) if (b.id !== this.s.home && b.placed >= b.creation.parts.length) this.world.pave(b.id, this.life.door);
  }
  private updateHome() {
    const h = this.s.built.find((b) => b.id === this.s.home);
    const site = h ? this.world.sites.get(h.id) : null;
    if (site?.door) this.life.door.copy(site.door);
  }

  private ctx(hour: number) {
    const p = this.progress(), st = this.s.stats, ch = CHARACTERS.find((c) => c.kind === this.s.kind) ?? CHARACTERS[0];
    const today = [...this.s.today.events];
    if (st.pokes > 3 || st.strikes || st.makeups) today.push(`今天主人戳了我 ${st.pokes} 下${st.strikes ? `，我罢工了 ${st.strikes} 次` : ""}${st.makeups ? `，被摸头哄好 ${st.makeups} 次` : ""}。`);
    return {
      name: this.s.name, hour, summary: this.s.memory.summary, diary: this.s.memory.diary.slice(-5).map((d) => `${d.day}：${d.text}`), events: today,
      goal: p?.goal ?? null, step: p?.step ?? null, progress: p && p.parts ? `装了 ${p.placed}/${p.parts} 件` : null,
      built: this.s.built.filter((b) => b.placed >= b.creation.parts.length).map((b) => b.creation.name), queue: this.s.queue.map((q) => q.text),
      kind: ch.kind, bond: TIERS[this.tier], rules: this.rules, now: this.now,
    };
  }
  private async call(name: string, body: any) {
    const r = await fetch(`${this.api}/${name}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`${name} ${r.status}`);
    return r.json();
  }

  /** 每帧：攒力气、推进目标、到点写日记、到时候的小事 */
  tick(dt: number, hour: number) {
    const s = this.s;
    this.hour = hour; this.clock += dt;
    if (this.homeless !== !!this.life.bed) this.life.bed = this.homeless ? this.outdoorBed() : null; // 家收起来了：靠着树打盹
    if (this.homeless && !this.asleep && this.life.visible && !this.life.reacting && !this.life.calling && this.clock - this.moanAt > 25 * 60) { this.moanAt = this.clock; this.say(["noHome"], {}, { icon: "dots" }); } // 白天偶尔念叨「我家呢」
    const night = bedtime(this.rules, hour), asleep = this.clock < this.napUntil || night && this.clock >= this.wokeUntil;
    this.asleep = asleep; this.life.drowsy = night && !asleep;
    for (const t of this.timers.filter((x) => x.at <= this.clock)) { this.timers.splice(this.timers.indexOf(t), 1); t.fn(); }
    // 记今天电脑开着的时段（换天时先把昨天的日记补上）
    const today = dayKey();
    if (this.wait > 0) this.wait -= dt;
    if (s.today.day !== today && !this.thinking) {
      if (s.today.done) this.newDay(today);
      else if (this.wait <= 0) this.writeDiary(hour);
      return;
    }
    if (s.today.first < 0) { s.today.first = hour; this.event(`主人 ${Math.floor(hour)}:${String(Math.floor((hour % 1) * 60)).padStart(2, "0")} 打开了电脑。`); }
    s.today.last = hour;
    // 快慢按主人定的（默认正常）；第一个家盖得快一点（正常速度大约一小时住进去）；哄好以后干活更卖力
    const base = this.pace || PACE_SEC[this.rules.pace], pace = s.goal?.text === FIRST_GOAL.text && !this.pace ? base * (110 / PACE_SEC.normal) : base;
    if (!asleep && !this.life.sulking && !s.resting) s.budget = Math.min(3, s.budget + (dt / pace) * (this.life.happy > 0 ? 1.5 : 1));
    if (!asleep) {
      if (this.awake === 0) this.greet(hour);
      const was = this.awake; this.awake += dt;
      if (Math.floor(was / 600) !== Math.floor(this.awake / 600)) this.bondAdd(1); // 开着电脑陪他，每 10 分钟一点
      if (this.awake > this.teaAt && this.rules.tea && this.clock - this.lastApproach > APPROACH_GAP && this.life.serve(this.frontSpot())) {
        this.teaAt = this.awake + 120 * 60; this.lastApproach = this.clock;
        this.say(["tea"], {}, { icon: "heart" }); this.event("看主人忙了很久，端了杯茶过去。");
      }
      if (Math.floor((this.clock - dt) / 20) !== Math.floor(this.clock / 20)) this.checkApproach();
    }
    this.life.allow = s.resting ? 0 : Math.floor(s.budget);
    if (this.wasAsleep === false && asleep && night && !this.thinking && !s.today.done) this.writeDiary(hour); // 白天被叫去打个盹不算
    this.wasAsleep = asleep;
    this.life.mood = this.thinking ? "think" : null;
    if (this.thinking || asleep || this.wait > 0 || s.resting) return;
    if (this.life.site && !this.life.busy) return; // 刚装完最后一件，等他收尾（stepDone）
    // 推进：没目标就拿排着的；有目标没步骤就去拆；这一步还没造物就去出清单；有了就摆上开工
    if (!s.goal && s.queue.length) {
      const q = s.queue.shift()!;
      if (q.goal) { s.goal = q.goal; const cur = this.currentBuilt(); this.life.setSite(cur ? this.world.sites.get(cur.id) ?? null : null); this.save(); this.onChange(); return; } // 被插队放回去的：接着做
      this.plan(q.text, q.said, hour); return;
    }
    const st = this.step;
    if (s.goal && !st) { this.goalDone(); return; }
    if (st && !st.builtId) {
      if (st.creation) this.startStep(st, st.creation);
      else this.make(st, hour);
    }
  }
  private newDay(today: string) { this.s.today = { day: today, events: [], first: -1, last: -1 }; this.s.stats = { pokes: 0, strikes: 0, makeups: 0, pets: 0, teas: 0 }; }

  /** 找地方放：放不下就挤一挤（间隔变小），再不行就缩小一点再找 */
  private spot(c: Creation, near: THREE.Vector2, where = ""): [Creation, number, number] {
    for (let k = 0; k < 6; k++) {
      for (const gap of [0.3, 0, -0.25]) { const p = this.world.findSpot(c, near, where, gap); if (p) return [c, p[0], p[1]]; }
      c = fit(c, 0.8 * Math.max(0.4, ...c.parts.map((p) => Math.hypot(p.pos[0], p.pos[2]) + Math.max(p.size[0], p.size[2]) / 2)));
    }
    return [c, near.x, near.y];
  }
  private startStep(st: Step, c: Creation) {
    // 挨着这个目标上一样造的东西放；第一样挨着家
    const prev = this.s.goal!.steps.filter((x) => x.builtId && x !== st).map((x) => this.s.built.find((b) => b.id === x.builtId)).pop();
    const near = prev ? new THREE.Vector2(prev.at[0], prev.at[1]) : new THREE.Vector2(this.life.door.x, this.life.door.z);
    let x: number, z: number;
    if (st.at) [x, z] = st.at;
    else [c, x, z] = this.spot(fit(c, 1.4), near, prev ? "" : st.where);
    const g = this.s.goal!;
    const b: Built = { id: this.s.nextId++, creation: c, at: [x, z, this.face], placed: 0, day: dayKey(), by: g.by ?? "him", ...(g.said ? { said: g.said } : {}) };
    this.s.built.push(b); st.builtId = b.id; st.creation = c;
    this.life.setSite(this.world.place(b));
    this.event(`开始造「${c.name}」，一共 ${c.parts.length} 件。`);
    this.save(); this.onChange();
  }
  private stepDone() {
    const b = this.life.site?.built; if (!b) return;
    this.event(`「${b.creation.name}」造好了。`);
    // 造好能住的：搬进去，帐篷收起来
    const site = this.world.sites.get(b.id)!;
    if (site.door && b.creation.name !== TENT.name) {
      const old = this.s.home; this.s.home = b.id; this.updateHome();
      const tent = this.s.built.find((x) => x.id === old && x.creation.name === TENT.name);
      if (tent) { this.world.remove(tent.id); this.s.built = this.s.built.filter((x) => x !== tent); this.event("搬进了新家，帐篷收起来了。"); }
    }
    this.paveAll();
    const next = this.step;
    this.life.setSite(null);
    if (next?.builtId) this.life.setSite(this.world.sites.get(next.builtId)!);
    // 成真仪式：叫主人来看；顺手让 AI 写一句第一次试用时说的话
    b.seen = false;
    const g = this.s.goal;
    if (g && !this.step) { this.finale = g.steps.map((x) => this.s.built.find((y) => y.id === x.builtId)).filter((x): x is Built => !!x); this.lastGoal = g.text; if (this.finale.length < 2) this.finale = null; }
    this.firstLine(b);
    this.callFor(b);
    this.save(); this.onChange();
  }
  private async firstLine(b: Built) {
    const site = this.world.sites.get(b.id), use = site ? this.usesOf(site)[0]?.kind ?? "look" : "look";
    try { const r = await this.call("firstline", { ctx: this.ctx(this.hour), name: b.creation.name, said: b.said ?? null, use }); if (r.line) { b.tryLine = String(r.line); this.save(); } } catch (e) { console.warn(e); }
  }
  private goalDone() {
    const g = this.s.goal!;
    this.event(`目标「${g.text}」完成了！`);
    this.s.goal = null; this.save(); this.onChange();
  }

  private planning: { text: string; said?: string } | null = null; // 正在拆的心愿（主人插队、划掉时也算它）
  private async plan(goal: string, said: string | undefined, hour: number) {
    this.thinking = true; this.onChange();
    const me = this.planning = { text: goal, ...(said ? { said } : {}) };
    try {
      const r = await this.call("plan", { ctx: this.ctx(hour), goal });
      if (this.planning !== me) throw 0; // 拆的时候主人插了队或者不要了
      this.s.goal = { text: goal, steps: r.steps, by: "me", ...(said ? { said } : {}) };
      this.event(`接了新目标「${goal}」，打算造：${r.steps.map((x: Step) => x.title).join("、")}。`);
      this.onSay(r.say); this.save();
    } catch (e) { if (this.planning === me) { console.warn(e); this.s.queue.unshift(me); this.wait = 60; } }
    if (this.planning === me) this.planning = null;
    this.thinking = false; this.onChange();
  }
  private async make(st: Step, _hour: number) {
    this.thinking = true; this.onChange();
    try { const c = await this.call("make", { goal: this.s.goal!.text, title: st.title, idea: st.idea, kind: this.s.kind }); if (this.s.goal?.steps.includes(st)) this.startStep(st, c); else st.creation = c; } // 想的时候主人插了队：清单先记着，轮回来直接开工
    catch (e) { console.warn(e); this.wait = 60; }
    this.thinking = false; this.onChange();
  }

  hour = 12;
  private lastAct = "";
  /** 这件东西能怎么用（照 AI 写的 uses） */
  private usesOf(site: Site): Activity[] {
    const b = site.built, V = THREE.Vector3, out: Activity[] = [];
    (b.creation.uses ?? []).forEach((u) => {
      const local = new V(u.at[0], u.y ?? 0, u.at[1]);
      const pos = new V(u.at[0], 0, u.at[1]).applyMatrix4(site.group.matrixWorld);
      const yaw = b.at[2] + ((u.face ?? 0) * Math.PI) / 180;
      let bob: THREE.Vector3 | undefined;
      if (u.kind === "fish") { bob = waterNear(pos, yaw); if (!bob) return; } // 浮漂下在最近的水面上：先照 AI 写的朝向，偏一点找水，附近没水就不钓
      out.push({ kind: u.kind, pos, seat: u.y ?? 0, yaw: bob ? Math.atan2(bob.x - pos.x, bob.z - pos.z) : yaw, local, site, bob, dur: u.kind === "fish" ? 60 + Math.random() * 40 : 25 + Math.random() * 35, stars: u.kind === "sit" && this.hour >= 19.5 });
    });
    return out;
  }
  private lookAt(site: Site): Activity {
    const p = new THREE.Vector3(0, 0, 1.4).applyMatrix4(site.group.matrixWorld);
    return { kind: "look", pos: p, seat: 0, yaw: site.built.at[2] + Math.PI, dur: 8 + Math.random() * 6 };
  }
  /** 闲着干什么：用自己造的东西（坐、钓鱼、荡秋千…）、下午靠着树打盹、晚上坐门口看星星；按时段挑，别老重复 */
  idleActivity(): Activity | null {
    const h = this.hour, evening = h >= 18.5, afternoon = h >= 13 && h < 17;
    const opts: { a: Activity; w: number; key: string }[] = [];
    const V = THREE.Vector3;
    for (const site of this.world.sites.values()) {
      const b = site.built; if (b.placed < b.creation.parts.length) continue;
      this.usesOf(site).forEach((a, i) => {
        if (this.life.rain && (a.kind === "swing" || a.kind === "lie")) return; // 下雨不荡秋千、不躺着
        const w = { sit: evening ? 4 : 2, fish: evening ? 1 : 3, swing: evening ? 0.5 : 3, lie: afternoon ? 4 : 1, look: 1.5 }[a.kind];
        opts.push({ key: `${b.id}-${i}`, w, a });
      });
      // 没写怎么用的：走到跟前看看
      if (!b.creation.uses?.length && b.id !== this.s.home) opts.push({ key: `${b.id}-look`, w: 0.6, a: this.lookAt(site) });
    }
    if (!this.life.rain) for (const t of this.world.trees) { // 靠着树坐着打盹，朝镜头这边
      const d = new V(0.58, 0, 0.81), pos = new V(t.x, 0, t.z).add(d.clone().multiplyScalar(1.05 * t.s)); // 坐在树冠边上，别被树冠挡住
      opts.push({ key: `tree${t.x}`, w: afternoon ? 1.2 : 0.25, a: { kind: "lie", pos, seat: 0, yaw: Math.atan2(d.x, d.z), dur: 40 + Math.random() * 40 } });
    }
    const pool = opts.filter((o) => o.key !== this.lastAct && !this.world.hidden(o.a.pos.x, o.a.pos.z, o.a.site?.built.id));
    if (!pool.length || Math.random() < 0.15) return null; // 偶尔就随便走走
    let r = Math.random() * pool.reduce((s, o) => s + o.w, 0);
    const pick = pool.find((o) => (r -= o.w) < 0) ?? pool[0];
    this.lastAct = pick.key;
    return pick.a;
  }

  /** 主人摆家具：什么都能收（家也行；收正在造的就是停工） */
  canStore(_id: number) { return true; }
  storeAway(id: number) {
    const b = this.s.built.find((x) => x.id === id); if (!b) return;
    if (this.life.site?.built.id === id) { this.life.setSite(null); this.s.resting = true; }
    this.life.leave(this.world.sites.get(id)); this.fx?.sparkle(id, false);
    this.world.remove(id); this.s.built = this.s.built.filter((x) => x !== b);
    (this.s.bag ??= []).push(b); this.event(`主人把「${b.creation.name}」收起来了。`);
    this.say([id === this.s.home ? "storedHome" : "stored"], { name: b.creation.name }); // 告诉主人收到哪了
    this.paveAll(); this.save(); this.onChange();
  }
  takeOut(id: number) {
    const bag = this.s.bag ?? [], b = bag.find((x) => x.id === id); if (!b) return;
    const [c, x, z] = this.spot(b.creation, new THREE.Vector2(this.life.door.x, this.life.door.z));
    b.creation = c; b.at = [x, z, b.at[2]];
    this.s.bag = bag.filter((y) => y !== b); this.s.built.push(b); this.world.place(b);
    if (id === this.s.home) this.updateHome();
    this.arrangePaused();
    if (id === this.step?.builtId) this.life.setSite(this.world.sites.get(id)!);
    this.event(`主人把「${b.creation.name}」又摆出来了。`);
    this.paveAll(); this.save(); this.onChange();
  }
  private movedSaid = -99;
  /** 挪到 (x,z)、转到 ry：整个重摆一遍，小路重铺；挪的是家就换门口。挪了位置他会评价一句 */
  moveTo(id: number, x: number, z: number, ry: number) {
    const b = this.s.built.find((y) => y.id === id); if (!b) return;
    const far = Math.hypot(b.at[0] - x, b.at[1] - z) > 0.4;
    this.life.leave(this.world.sites.get(id));
    const cur = this.life.site?.built.id === id;
    if (cur) this.life.setSite(null);
    this.world.remove(id); b.at = [x, z, ry]; this.world.place(b);
    if (cur) this.life.setSite(this.world.sites.get(id)!); else this.arrangePaused(); // 没造完的工地连材料堆一起挪
    if (id === this.s.home) this.updateHome();
    this.paveAll(); this.save();
    if (far && this.clock - this.movedSaid > 20 && this.life.visible && !this.life.sulking) {
      this.movedSaid = this.clock;
      const wet = [0, 1, 2, 3, 4, 5].some((i) => { const a = (i * Math.PI) / 3, px = x + Math.cos(a) * 1.4, pz = z + Math.sin(a) * 1.4; return pondMask(px, pz) > 0.5 || streamMask(px, pz) > 0.5 || Math.hypot(px, pz) > 5.2; });
      this.say(wet ? ["movedWater", "moved"] : ["moved"]);
    }
  }

  // —— 主人说了算：他平时按默认过，主人开口就照做（嘴上可以嘟囔）——
  asleep = false;
  private wokeUntil = 0; // 被叫起来陪主人到这个点（主人一直在就一直往后推）
  private napUntil = 0; // 不到点被叫去睡，睡到这个点
  /** 他眼下在干嘛（给 AI 看） */
  get now() { return this.asleep ? "睡着" : this.life.sulking ? "闹别扭" : this.s.resting ? "歇着" : this.wokeUntil > this.clock && bedtime(this.rules, this.hour) ? "被叫起来陪主人" : "醒着"; }
  /** 停着的工地（插队放回去的、收起来又摆出来的）：零件堆回材料堆，别看着像造好了 */
  private arrangePaused() {
    for (const b of this.s.built) if (b.placed < b.creation.parts.length && b.id !== this.life.site?.built.id) { const st = this.world.sites.get(b.id); if (st) this.life.arrange(st); }
  }
  /** 按心愿原文找：一样的 > 互相包含 > 字重合最多的 */
  private findWish<T extends { text: string }>(list: T[], wish: string): T | null {
    const score = (t: string) => t === wish ? 1e3 : t.includes(wish) || wish.includes(t) ? 500 : [...new Set(wish)].filter((ch) => t.includes(ch)).length / Math.max(t.length, wish.length);
    let best: T | null = null, bs = 0;
    for (const x of list) { const v = score(x.text); if (v > bs) { bs = v; best = x; } }
    return best;
  }
  /** 拆掉一个心愿里没造完的东西（造好的留着） */
  private scrap(g: Goal) {
    for (const st of g.steps) {
      const b = st.builtId ? this.s.built.find((x) => x.id === st.builtId) : null;
      if (b && b.placed < b.creation.parts.length) { if (this.life.site?.built.id === b.id) this.life.setSite(null); this.world.remove(b.id); this.s.built = this.s.built.filter((x) => x !== b); }
      if (st.builtId) this.s.bag = (this.s.bag ?? []).filter((x) => x.id !== st.builtId || x.placed >= x.creation.parts.length);
    }
  }
  /** 睡着就叫起来（半夜也起来，主人一直在就一直醒着）；返回刚才是不是睡着 */
  private rouse() {
    if (!this.asleep) return false;
    this.wokeUntil = this.clock + WOKE_SEC; this.napUntil = 0; this.awake ||= 1e-3; // 叫起来就不再说「早上好」
    this.event(bedtime(this.rules, this.hour) ? "半夜被主人叫起来了。" : "被主人叫醒了。");
    return true;
  }
  /** 主人的指令（聊天里 AI 转的，或者心愿板、设置里点的）。quiet：AI 已经回过话了，不用再说 */
  command(c: Cmd, quiet = false) {
    const l = this.life, s = this.s, say = (k: string, v: Record<string, string> = {}) => { if (!quiet) this.say([k], v, { icon: "heart" }); };
    const toFront = () => this.later(0.4, () => { l.calmDown(); if (l.call(this.frontSpot(), 20)) l.onCallEnd = () => {}; });
    switch (c.do) {
      case "wake": case "come": {
        const out = this.rouse();
        toFront();
        say(out ? "cmdWake" : "cmdCome"); break;
      }
      case "sleep":
        this.wokeUntil = 0;
        if (!bedtime(this.rules, this.hour)) this.napUntil = this.clock + NAP_SEC;
        this.event("主人让我去睡觉。"); say("cmdSleep"); break;
      case "rest": s.resting = true; this.event("主人让我先别干了，歇一歇。"); say("cmdRest"); break;
      case "work": { // 睡着就起来、闹别扭就收起来：嘴上可以嘟囔，活一定干
        const sleepy = this.rouse(), sulky = l.sulking;
        if (sulky) { l.calmDown(); this.annoy = 0; this.sulkPokes = 0; }
        s.resting = false; s.budget = Math.max(s.budget, 1);
        const id = this.step?.builtId; if (id && s.bag?.some((x) => x.id === id)) this.takeOut(id); // 收起来的工地摆回来
        this.event("主人让我接着干活。"); say(sulky ? "cmdWorkSulk" : sleepy ? "cmdWorkSleepy" : "cmdWork"); break;
      }
      case "calm": l.calmDown(); this.annoy = 0; this.sulkPokes = 0; say("cmdCalm"); break;
      case "diary": say("cmdDiary"); if (!this.thinking) this.writeDiary(this.hour); break;
      case "first": {
        const p = this.planning, all = [...(s.goal ? [s.goal] : []), ...(p ? [p] : []), ...s.queue], hit = this.findWish(all, c.wish); if (!hit) break;
        if (hit === s.goal || hit === p) { say("cmdFirst", { name: hit.text }); break; } // 正在做的就是它
        const q = hit as Save["queue"][number];
        s.queue = s.queue.filter((x) => x !== q);
        if (p) { s.queue.unshift(p); this.planning = null; } // 正在拆的那个也放回去
        if (s.goal && !this.thinking) { s.queue.unshift({ text: s.goal.text, ...(s.goal.said ? { said: s.goal.said } : {}), goal: s.goal }); s.goal = null; l.setSite(null); this.arrangePaused(); } // 正在做的放回排队第一个，回头接着做
        s.queue.unshift(q);
        this.event(`主人让我先做「${q.text}」。`); say("cmdFirst", { name: q.text }); break;
      }
      case "drop": {
        const p = this.planning, all = [...(s.goal ? [s.goal] : []), ...(p ? [p] : []), ...s.queue], hit = this.findWish(all, c.wish); if (!hit) break;
        if (hit === s.goal) { this.scrap(s.goal); s.goal = null; l.setSite(null); this.paveAll(); }
        else if (hit === p) this.planning = null;
        else { const q = hit as Save["queue"][number]; if (q.goal) this.scrap(q.goal); s.queue = s.queue.filter((x) => x !== q); }
        this.event(`主人说「${hit.text}」不要了。`); say("cmdDrop", { name: hit.text }); break;
      }
      case "set": s.rules = { ...s.rules, ...c.rules }; this.event("主人改了我平时的习惯。"); say("cmdSet"); break;
    }
    this.save(); this.onChange();
  }

  /** 主人说话 */
  async chat(msg: string, hour: number) {
    const s = this.s;
    this.touched();
    s.chat.push({ who: "me", text: msg }); this.event(`主人说：${msg}`); this.onChange();
    try {
      const r = await this.call("chat", { ctx: this.ctx(hour), history: s.chat.slice(-11, -1).map((m) => `${m.who === "me" ? "主人" : s.name}：${m.text}`), msg });
      s.chat.push({ who: "him", text: r.reply });
      if (r.goal) { s.queue.push({ text: r.goal, said: msg.slice(0, 40) }); s.wishAt = Date.now(); this.bondAdd(3); this.event(`主人交代：${r.goal}`); }
      for (const c of r.do ?? []) this.command(c, true); // 主人让做的事：AI 的回话已经嘟囔过了，这里只照做
    } catch { s.chat.push({ who: "him", text: "（他好像没听清，过会儿再说吧）" }); }
    s.chat = s.chat.slice(-30); this.save(); this.onChange();
  }

  /** 看纸条（有礼物就摆出来） */
  readNote() {
    const n = this.s.note; this.s.note = null; this.save(); this.onChange();
    return n;
  }

  private async writeDiary(hour: number) {
    const s = this.s, t = s.today;
    this.thinking = true;
    const lastGift = [...s.memory.diary].reverse().findIndex((d) => d.gift);
    try {
      const r = await this.call("diary", { ctx: this.ctx(hour), day: t.day, first: t.first >= 0 ? t.first : null, last: t.last >= 0 ? t.last : null, giftDays: !this.rules.gift ? 0 : lastGift < 0 ? s.memory.diary.length + 1 : lastGift });
      s.memory.diary.push({ day: t.day, text: r.diary, ...(r.gift ? { gift: r.gift.title } : {}) });
      s.memory.diary = s.memory.diary.slice(-14);
      s.memory.summary = r.summary;
      s.note = { text: r.note };
      if (r.gift && this.rules.gift) {
        const d = this.life.door;
        const [c, x, z] = this.spot(fit(await this.call("make", { goal: "送给主人的小礼物", title: r.gift.title, idea: r.gift.idea + "。很小，放在地上，高不超过 0.6 米", small: true, kind: s.kind }), 0.5), new THREE.Vector2(d.x, d.z), "家旁边");
        const b: Built = { id: s.nextId++, creation: c, at: [x, z, this.face], placed: c.parts.length, day: t.day, by: "gift", seen: true };
        s.built.push(b); this.world.place(b); s.note.gift = b.id;
      }
      if (t.day !== dayKey()) this.newDay(dayKey());
      else { t.events = []; t.done = true; }
    } catch (e) { console.warn(e); this.wait = 60; }
    this.thinking = false; this.save(); this.onChange();
  }
}

/** 从 p 往 yaw 方向找最近的水面（偏得越少、越近越好） */
function waterNear(p: THREE.Vector3, yaw: number) {
  for (let k = 0; k <= 12; k++) for (const sgn of k ? [1, -1] : [1]) for (const r of [1.4, 1.0, 1.9, 2.5]) {
    const a = yaw + sgn * k * (Math.PI / 12), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
    if (pondMask(x, z) > 0.6 || streamMask(x, z) > 0.6) return new THREE.Vector3(x, 0, z);
  }
  return undefined;
}
