// 界面：点什么就从什么身上冒一个「泡」，小尖角指着它。岛不动、不另开窗口。三处：
// 点他：单纯对话（当前这句和前一句）；点心愿板：他的事（在忙的主线、纸条、日记、收着的）；点造好的东西：只管这件东西。
// 主线（在造什么、到哪了）常驻在心愿板上方的小标签上，正在造的东西上方还有个小进度圈。设置在心愿板和岛的右键菜单里。
import type { Brain } from "./brain.ts";
import { CHARACTERS } from "./characters.ts";
import { rulesOf, PACE_NAME, type Rules, type Pace, type Cmd } from "./rules.ts";

const svg = (d: string) => `<svg viewBox="0 0 24 24">${d}</svg>`;
const ICON = {
  send: svg(`<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>`),
  hammer: svg(`<path d="M13 7l4 4M4 20l9-9M11 5l3-2 7 7-2 3z"/>`),
  book: svg(`<path d="M4 5.5C6 4.5 9 4.5 12 6c3-1.5 6-1.5 8-.5V19c-2-1-5-1-8 .5-3-1.5-6-1.5-8-.5z"/><path d="M12 6v13.5"/>`),
  back: svg(`<path d="M15 5l-7 7 7 7"/>`),
  rotate: svg(`<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>`),
  move: svg(`<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>`),
  box: svg(`<path d="M4 9h16v10H4zM3 5h18v4H3zM10 13h4"/>`),
  gear: svg(`<circle cx="12" cy="12" r="3"/><path d="m10 2-.7 2.6-2 .9-2.4-1.2-2.3 3.8 2 2v3.8l-2 2 2.3 3.8 2.4-1.2 2 .9L10 22h4l.7-2.6 2-.9 2.4 1.2 2.3-3.8-2-2v-3.8l2-2-2.3-3.8-2.4 1.2-2-.9L14 2z"/>`),
  mute: svg(`<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5"/>`),
  volume: svg(`<path d="M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6m3-9q6 6 0 12"/>`),
  fold: svg(`<path d="M4 10h6V4m10 10h-6v6M4 4l6 6m4 4 6 6"/>`),
  expand: svg(`<path d="M4 10V4h6m10 10v6h-6M4 4l6 6m4 4 6 6"/>`),
  layers: svg(`<path d="M3 8l9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>`),
  quit: svg(`<path d="M12 2v9M6.5 5a9 9 0 1 0 11 0"/>`),
  check: svg(`<path d="M5 12.5l4.5 4.5L19 7.5"/>`),
  x: svg(`<path d="M6 6l12 12M18 6L6 18"/>`),
  // 他说话时可带的小表情（给小鹿反应用）
  heart: svg(`<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>`),
  wow: svg(`<path d="M8 4v10M8 18v1M15 8a3 3 0 1 1 3 3c-1 .5-1.5 1-1.5 2.5M16.5 18v1"/>`),
  vein: svg(`<path d="M9 4v4c0 1-1 1-1 1H4M15 4v4c0 1 1 1 1 1h4M9 20v-4c0-1-1-1-1-1H4M15 20v-4c0-1 1-1 1-1h4"/>`),
  sweat: svg(`<path d="M12 3s-5 6-5 10a5 5 0 0 0 10 0c0-4-5-10-5-10z"/>`),
  dots: svg(`<circle cx="6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18" cy="12" r="1"/>`),
};
export type Mood = "heart" | "wow" | "vein" | "sweat" | "dots";
export interface SayOpts { icon?: Mood; ms?: number }

/** 屏幕上的一个点（页面坐标，像素）；top 是泡要指的上沿，bottom 是上面放不下时改指的下沿 */
export interface Pt { x: number; top: number; bottom: number; l?: number; r?: number } // l、r：左右边（放旁边时用）
/** main 每帧给：各个东西现在在屏幕哪儿（看不见给 null） */
export interface Anchors {
  deer(): Pt | null; // 他的头（在屋里就是屋顶）
  body(): Pt | null; // 他本人（在屋里看不见就是 null）：主线标签挡住他时变淡
  site(id: number): Pt | null;
  board(): Pt | null; // 心愿板
  building(): number | null; // 正在造的那件（没有就 null）
}

type Mode = "none" | "line" | "deer" | "board" | "thing" | "settings" | "move";
type Tab = "now" | "note" | "diary" | "bag";
const by = { me: "你让造的", him: "他自己想造的", gift: "送你的礼物" } as const;

export interface Desktop {
  clickable(on: boolean): void;
  drag(dx: number, dy: number): void;
  endDrag?(): void;
  pin?(on: boolean): void;
  size?(percent: number): void;
  quit?(): void;
}

export class UI {
  private hud = document.querySelector<HTMLElement>("#hud")!;
  private pop = document.createElement("div");
  private body = document.createElement("div");
  private menu = el("div", "island-menu", []);
  private mini = button("", null, () => { if (!this.menuOpen) this.fold(false); }, "展开小岛", "mini");
  private prefs: "island" | "resident" | "habits" = "island";
  private pinned = localStorage.getItem("di_pinned") === "1";
  private size = Number(localStorage.getItem("di_size")) || 100;
  private sizing = false;
  get sizePercent() { return this.size; }
  onScale = () => {};
  private muted = localStorage.getItem("di_muted") === "1";
  private showGoal = localStorage.getItem("di_goal") !== "0";
  private showRing = localStorage.getItem("di_ring") !== "0";
  private audio?: AudioContext;
  onFold = (_folded: boolean, _preview: HTMLCanvasElement) => {};
  private goalTag = document.createElement("button"); // 主线：常驻在心愿板上方
  private ring = document.createElement("div"); // 正在造的东西上方的小进度圈
  private mode: Mode = "none";
  private target: number | null = null; // 泡指着哪件造物（thing / move / sayAt）
  private tab: Tab = "now";
  private waiting = false;
  private line = { text: "", icon: undefined as Mood | undefined, t0: 0, until: 0 };
  private typed = -1;
  private lineAt: number | null = null; // 这句话从哪件造物冒出来（null = 他）
  anchors!: Anchors;
  onDeer = (_open: boolean) => {}; // 跟他说话时他停下来看着你
  onMove = (_id: number | null) => {}; // 挪一挪：main 管拖动
  onRotate = (_id: number) => {};
  constructor(private brain: Brain, private hour: () => number, private shell?: Desktop) {
    shell?.pin?.(this.pinned);
    if (this.size !== 100) shell?.size?.(this.size);
    this.pop.className = "pop"; this.pop.hidden = true;
    this.pop.append(this.body);
    this.menu.hidden = this.mini.hidden = true;
    this.menu.setAttribute("role", "menu");
    this.menu.setAttribute("aria-label", "小岛菜单");
    this.mini.append(document.createElement("canvas"), ic("expand"));
    this.menu.onkeydown = e => {
      const items = [...this.menu.querySelectorAll("button")];
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
      }
      if (e.key === "Tab") this.dismissMenu();
    };
    addEventListener("blur", () => {
      this.dismissMenu();
      if (this.sizing) this.commitSize();
    });
    addEventListener("resize", () => this.dismissMenu());
    this.goalTag.className = "goal"; this.goalTag.onclick = () => { if (!this.menuOpen) this.openBoard(); };
    this.ring.className = "ring"; this.ring.hidden = true;
    if (matchMedia("(hover: none)").matches) this.hud.classList.add("touch");
    this.hud.append(this.ring, this.goalTag, this.pop, this.mini, this.menu);
    addEventListener("keydown", (e) => { if (e.key === "Escape") this.menuOpen ? this.dismissMenu() : this.close(); });
    brain.onChange = () => {
      // 进度变化不能替换正拖动的滑杆或正在编辑的名字。
      if (this.mode !== "settings" || this.prefs === "habits") this.render();
      this.drawGoal();
    };
    brain.onSpeak = (t, o) => this.say(t, o);
    brain.onSayAt = (id, t) => this.sayAt(id, t);
    brain.onSay = (t) => { brain.s.chat.push({ who: "him", text: t }); brain.save(); this.say(t, { ms: 9000 }); };
  }

  get folded() { return !this.mini.hidden; }
  get menuOpen() { return !this.menu.hidden; }
  dismissMenu() { this.menu.hidden = true; }

  // 只在玩家主动打开面板或展开小岛时轻响一下，不给日常动作配音。
  private chime() {
    if (this.muted || !window.AudioContext) return;
    const ctx = this.audio ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const note = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime;
    note.frequency.value = 660;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.035, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    note.connect(gain).connect(ctx.destination);
    note.start(t); note.stop(t + 0.15);
  }

  private togglePin() {
    this.pinned = !this.pinned;
    localStorage.setItem("di_pinned", this.pinned ? "1" : "0");
    this.shell?.pin?.(this.pinned);
    if (this.mode === "settings") this.render();
  }

  private toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem("di_muted", this.muted ? "1" : "0");
    if (this.muted) { void this.audio?.close(); this.audio = undefined; }
    else this.chime();
    if (this.mode === "settings") this.render();
  }

  private fold(folded: boolean) {
    if (folded === this.folded) return;
    this.close();
    this.mini.hidden = !folded;
    this.onFold(folded, this.mini.querySelector("canvas")!);
    document.body.classList.toggle("folded", folded);
    if (!folded) this.chime();
  }

  openMenu(x: number, y: number) {
    if (this.arranging) this.close();
    const item = (label: string, icon: keyof typeof ICON, run: () => void) => {
      const b = button(label, icon, () => { this.dismissMenu(); run(); });
      b.setAttribute("role", "menuitem");
      return b;
    };
    const menu = this.menu;
    menu.replaceChildren(
      item("心愿板", "book", () => this.openBoard()),
      item("小岛设置", "gear", () => this.settings()),
      document.createElement("hr"),
      ...(this.shell?.pin ? [item(this.pinned ? "贴在桌面" : "始终置顶", "layers", () => this.togglePin())] : []),
      item(this.muted ? "取消静音" : "静音", this.muted ? "volume" : "mute", () => this.toggleMute()),
      item(this.folded ? "展开小岛" : "收起小岛", this.folded ? "expand" : "fold", () => this.fold(!this.folded)),
    );
    if (this.shell?.quit) menu.append(document.createElement("hr"), item("退出桌面小岛", "quit", () => this.shell!.quit!()));
    const r = this.hud.getBoundingClientRect();
    menu.hidden = false;
    const px = x - r.left, py = y - r.top;
    const fit = (point: number, size: number, limit: number) => Math.max(6, Math.min(limit - size - 6, point + size + 6 <= limit ? point : point - size));
    const edge = this.mini.getBoundingClientRect().left - r.left;
    menu.style.left = `${this.folded ? Math.max(6, edge - menu.offsetWidth - 6) : fit(px, menu.offsetWidth, r.width)}px`;
    menu.style.top = `${fit(py, menu.offsetHeight, r.height)}px`;
    menu.querySelector("button")?.focus({ preventScroll: true });
  }

  private settings() {
    if (this.folded) this.fold(false); else this.chime();
    this.prefs = "island";
    this.show("settings");
  }

  get isOpen() { return this.mode !== "none" && this.mode !== "line"; }
  get arranging() { return this.mode === "move"; }

  /** 他说一句话：冒在他头上，逐字打出来；泡开着（跟他说话中）就换掉泡里那句 */
  say(text: string, o: SayOpts = {}) {
    if (this.folded) return;
    this.line = { text, icon: o.icon, t0: performance.now(), until: performance.now() + (o.ms ?? 3500 + text.length * 140) };
    this.typed = -1; this.lineAt = null;
    if (this.mode === "none") this.mode = "line";
    if (this.mode === "line" || this.mode === "deer") this.render();
  }
  /** 从一件造物身上冒一句话（造好亮相时说它的来历） */
  sayAt(id: number, text: string, o: SayOpts = {}) {
    if (this.folded || this.isOpen) return;
    this.say(text, { ms: 6000 + text.length * 120, ...o }); this.lineAt = id; this.render();
  }

  /** 现在是不是正从这件造物身上冒话（亮相说来历） */
  showingAt(id: number) { return this.mode === "line" && this.lineAt === id; }
  /** 点他：打开跟他说话的泡 */
  open() { this.show("deer"); }
  openThing(id: number) { this.target = id; this.show("thing"); }
  /** 心愿板：有没看的纸条先翻到纸条，不然看在忙什么 */
  openBoard(tab?: Tab) { if (this.folded) this.fold(false); else this.chime(); this.tab = tab ?? (this.brain.s.note ? "note" : "now"); this.show("board"); }
  close() { if (this.mode === "none") return; this.show("none"); }

  private show(m: Mode) {
    this.dismissMenu();
    const wasDeer = this.mode === "deer";
    if (this.mode === "move" && m !== "move") this.onMove(null);
    this.mode = m;
    const isDeer = m === "deer";
    if (isDeer !== wasDeer) this.onDeer(isDeer);
    if (m === "move") this.onMove(this.target);
    if (m === "deer" && this.typed < 0 && !this.line.text) this.line.text = this.greeting();
    this.render(); this.drawGoal(); this.place();
    if (m === "deer" && !this.hud.classList.contains("touch")) this.body.querySelector("input")?.focus();
  }

  private greeting() {
    const last = [...this.brain.s.chat].reverse().find((c) => c.who === "him");
    return last?.text ?? "嗯？找我呀";
  }

  /** 主线标签：目标、第几样、这一样到第几件；有没看的纸条带个小红点 */
  private drawGoal() {
    const p = this.brain.progress(), note = !!this.brain.s.note;
    const main = p?.goal ?? "还没有心愿";
    const detail = el("small", "", `点${this.brain.s.name}，跟他说想要什么`);
    let k = -1;
    if (p) {
      if (this.brain.thinking) detail.textContent = "在想怎么造…";
      else if (p.step && p.parts) {
        k = (p.stepNo - 1 + p.placed / p.parts) / p.steps;
        // 窄屏省掉「第、样」，让件数始终露出来。长名字单独截断。
        detail.replaceChildren(el("i", "", "第 "), `${p.stepNo}/${p.steps}`, el("i", "", " 样"), " · ", el("em", "", p.step), ` ${p.placed}/${p.parts}`);
      } else detail.textContent = `第 ${Math.min(p.stepNo, p.steps)}/${p.steps} 样`;
    }
    this.goalTag.classList.toggle("idle", !p); this.goalTag.classList.toggle("dot", note);
    this.goalTag.replaceChildren(ic("hammer"), el("span", "", [el("b", "", main), detail]));
    if (k >= 0) { const bar = el("i", "", []); bar.style.width = `${(k * 100).toFixed(0)}%`; this.goalTag.append(bar); }
    this.goalTag.title = note ? "有张新纸条" : "心愿板";
  }

  /** 每帧：泡跟着它指的东西走（岛不动，基本就是停着）；逐字打字；主线标签、进度圈的位置 */
  frame() {
    if (this.folded) return;
    const now = performance.now();
    if (this.mode === "line" && now > this.line.until) { this.mode = "none"; this.render(); }
    // 逐字
    const showLine = this.mode === "line" || this.mode === "deer";
    if (showLine) {
      const n = Math.min(this.line.text.length, Math.floor((now - this.line.t0) / 45));
      if (n !== this.typed) {
        this.typed = n;
        const said = this.body.querySelector<HTMLElement>(".said");
        if (said) {
          said.textContent = this.line.text.slice(0, n);
          const talk = this.body.querySelector<HTMLElement>(".talk");
          if (talk && said.offsetTop + said.offsetHeight > talk.scrollTop + talk.clientHeight)
            talk.scrollTop = said.offsetTop + said.offsetHeight - talk.clientHeight;
        }
      }
    }
    // 主线标签：心愿板上方；板子的泡开着时收起来
    const b = this.rel(this.anchors.board());
    this.goalTag.hidden = !this.showGoal || !b || this.mode === "board" || this.mode === "settings" || this.mode === "move";
    if (b && !this.goalTag.hidden) {
      const inset = this.goalTag.offsetWidth / 2 + 6;
      this.goalTag.style.left = `${Math.max(inset, Math.min(b.x + inset / 3, this.hud.clientWidth - inset))}px`;
      // 微缩时标签仍按原字号显示，往上挪出树冠和居民的位置。
      const lift = Math.min((b.bottom - b.top) * 1.5, Math.max(0, 60 - this.size) * 2);
      this.goalTag.style.top = `${b.top - 6 - lift}px`;
    }
    // 他走到标签后面（连头顶的图标）：标签变淡、点击穿过去点到他
    const d = this.anchors.body();
    const overlaps = (t: DOMRect) => !!d && t.left < (d.r ?? d.x) && t.right > (d.l ?? d.x) && t.top < d.bottom && t.bottom > d.top;
    this.goalTag.classList.toggle("under", !this.goalTag.hidden && overlaps(this.goalTag.getBoundingClientRect())); // 他的范围已经算上头顶小图标、举的牌子
    if (this.goalTag.textContent === "") this.drawGoal();
    // 正在造的东西上方：小进度圈
    const bid = this.anchors.building(), bp = bid !== null ? this.rel(this.anchors.site(bid)) : null, bb = bid !== null ? this.brain.s.built.find((x) => x.id === bid) : null;
    this.ring.hidden = !this.showRing || !bp || !bb || this.mode === "thing" && this.target === bid;
    if (bp && bb && !this.ring.hidden) {
      const k = bb.placed / bb.creation.parts.length;
      this.ring.style.left = `${bp.x}px`; this.ring.style.top = `${bp.top - 4}px`;
      this.ring.hidden = overlaps(this.ring.getBoundingClientRect()); // 别让工地进度圈压在脸上
      this.ring.style.setProperty("--k", `${(k * 360).toFixed(0)}deg`); this.ring.title = `${bb.creation.name} ${bb.placed}/${bb.creation.parts.length}`;
    }
    this.place();
  }

  /** 页面坐标换成界面层里的坐标 */
  private rel(p: Pt | null): Pt | null {
    if (!p) return null;
    const h = this.hud.getBoundingClientRect(), dx = h.left, dy = h.top;
    return { x: p.x - dx, top: p.top - dy, bottom: p.bottom - dy, l: p.l === undefined ? undefined : p.l - dx, r: p.r === undefined ? undefined : p.r - dx };
  }
  private anchor(): Pt | null { return this.rel(this.anchorRaw()); }
  private anchorRaw(): Pt | null {
    switch (this.mode) {
      case "line": return this.lineAt !== null ? this.anchors.site(this.lineAt) : this.anchors.deer();
      case "deer": return this.anchors.deer();
      case "settings": case "board": return this.anchors.board();
      case "thing": case "move": return this.target !== null ? this.anchors.site(this.target) : null;
      default: return null;
    }
  }

  private at: { key: string; side: string; left: number; top: number; w: number; h: number } | null = null; // 同一个泡尽量留在原来那一边
  private place() {
    // 拖动时固定面板，否则岛一变大，滑杆也会跟着心愿板跑。
    if (this.sizing && this.mode === "settings") return;
    const a = this.mode === "none" ? null : this.anchor();
    this.pop.hidden = !a;
    if (!a) { this.at = null; return; }
    const W = this.hud.clientWidth, H = this.hud.clientHeight, w = this.pop.offsetWidth, gap = 12;
    const panel = this.mode === "board" || this.mode === "settings";
    // 对齐各页标题栏，按最长一页选位置。短页只画到内容末尾，尾巴仍按实际高度定位。
    const actualH = this.pop.offsetHeight;
    const h = panel ? Math.max(actualH, Math.min(H - 16, this.hud.classList.contains("touch") ? 306 : this.shell?.size ? 282 : 260)) : actualH;
    const l = a.l ?? a.x - 20, r = a.r ?? a.x + 20, midY = Math.min(a.bottom, a.top + 40);
    const clampX = (x: number) => Math.max(8, Math.min(W - w - 8, x)), clampY = (y: number) => Math.max(8, Math.min(H - h - 8, y));
    // 头顶放不下优先放左边，右边留给心愿板。侧面聊天时靠输入框对齐，回复变长往上长。
    const sideY = this.mode === "deer" ? midY + 76 - h : midY - 28;
    // 板子在岛右侧。面板优先用外侧和上下的空位，避开中间的居民。
    const cands: [string, number, number][] = panel ? [
      ["right", r + gap, midY - h / 2],
      ["", a.x - w / 2, a.top - h - gap - (this.shell?.size ? 65 : 30)],
      ["below", a.x - w / 2, a.bottom + gap],
      ["left", l - gap - w, midY - h / 2],
    ] : [
      ["", a.x - w / 2, a.top - h - gap],
      ["left", l - gap - w, sideY],
      ["right", r + gap, sideY],
      ["below", a.x - w / 2, a.bottom + gap],
    ];
    // 留足尖角的 7 像素。实在放不下才换边，不能挤进表情的位置。
    const key = panel ? "board" : `${this.mode}:${this.mode === "line" ? this.lineAt : this.target}`, was = this.at?.key === key ? this.at : null;
    const positions = cands.map(([side, x, y]) => {
      const left = clampX(x), top = clampY(y);
      const space = side === "right" ? left - r : side === "left" ? l - left - w : side === "below" ? top - a.bottom : a.top - top - h;
      return { side, left, top, space };
    });
    const best = positions.find(p => p.side === was?.side && p.space >= 8)
      ?? positions.find(p => Math.round(p.space) >= gap)
      ?? positions.sort((a, b) => b.space - a.space)[0];
    const { side } = best;
    let { left, top } = best;
    // 同一边时平滑跟随。换句子尺寸变了就直接对齐，不能从旧位置滑过他。
    if (was && was.side === side && was.w === w && was.h === h) {
      const follow = (from: number, to: number) => Math.abs(to - from) < 1.5 ? from : from + (to - from) * 0.2;
      left = clampX(follow(was.left, left)); top = clampY(follow(was.top, top));
      const slack = Math.max(0, best.space - 8);
      if (side === "right") left = Math.max(left, best.left - slack);
      else if (side === "left") left = Math.min(left, best.left + slack);
      else if (side === "below") top = Math.max(top, best.top - slack);
      else top = Math.min(top, best.top + slack);
    }
    this.at = { key, side, left, top, w, h };
    this.pop.style.left = `${left.toFixed(1)}px`; this.pop.style.top = `${top.toFixed(1)}px`;
    this.pop.dataset.side = side;
    if (side === "right" || side === "left") this.pop.style.setProperty("--tail", `${Math.max(16, Math.min(actualH - 16, midY - top))}px`);
    else this.pop.style.setProperty("--tail", `${Math.max(16, Math.min(w - 16, a.x - left))}px`);
  }

  render() {
    // 触屏按住圆点时可能还没获得焦点。替换滑杆前先结束拖动，否则收不到松手和失焦事件。
    if (this.sizing) this.commitSize();
    // 泡重画时别冲掉打了一半的字
    const old = this.body.querySelector<HTMLInputElement>("form input"), val = old?.value ?? "", foc = !!old && document.activeElement === old;
    this.draw();
    const nu = this.body.querySelector<HTMLInputElement>("form input");
    if (nu && val) nu.value = val;
    if (nu && foc) nu.focus();
  }

  private commitSize() {
    this.sizing = false;
    if (Number(localStorage.getItem("di_size")) === this.size) return;
    localStorage.setItem("di_size", String(this.size));
    this.shell?.size?.(this.size);
  }

  private sizeControl() {
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = "30"; slider.max = "140"; slider.step = "1";
    slider.setAttribute("aria-label", "小岛大小");
    const value = el("span", "size-value", "");
    const display = () => {
      slider.value = String(this.size);
      slider.style.setProperty("--fill", `${(this.size - Number(slider.min)) / (Number(slider.max) - Number(slider.min)) * 100}%`);
      value.textContent = `${this.size}%`;
      slider.setAttribute("aria-valuetext", value.textContent);
    };
    slider.onpointerdown = e => { if (e.button === 0) this.sizing = true; };
    slider.oninput = () => {
      this.size = slider.valueAsNumber;
      display(); this.onScale();
    };
    slider.onchange = () => this.commitSize();
    slider.onpointerup = slider.onpointercancel = slider.onblur = () => { if (this.sizing) this.commitSize(); };
    const reset = button("", "rotate", () => {
      this.size = 100;
      display(); this.onScale(); this.commitSize();
    }, "恢复到 100%", "size-reset");
    display();
    return el("div", "size-control", [el("span", "", "小岛大小"), slider, value, reset]);
  }

  private speech() {
    // 用整句话预留位置，逐字显示时泡的宽高、尖角和输入框都不动。
    const words = el("span", "words", [el("span", "said", this.line.text.slice(0, Math.max(0, this.typed)))]);
    words.dataset.text = this.line.text;
    this.typed = -1;
    return el("div", "said-row", [...(this.line.icon ? [ic(this.line.icon, "mood")] : []), words]);
  }
  private draw() {
    const m = this.mode, s = this.brain.s;
    this.pop.className = `pop ${m}`;
    this.body.replaceChildren();
    if (m === "none") return;
    const B = this.body;
    if (m === "line") {
      B.append(this.speech());
      B.onclick = () => (this.lineAt !== null ? this.openThing(this.lineAt) : this.open());
      return;
    }
    B.onclick = null;
    if (m === "deer") {
      // 只显示前一句。当前回复已记入聊天时，跳过它本身。
      const last = s.chat.at(-1);
      const prev = !this.waiting && last?.who === "him" && last.text === this.line.text ? s.chat.at(-2) : last;
      const talk = el("div", "talk", []);
      if (prev) talk.append(el("div", prev.who === "me" ? "me" : "old him", prev.text));
      talk.append(this.waiting ? el("div", "said-row", [ic("dots", "mood thinking"), el("span", "said-wait", "在想…")]) : this.speech());
      const form = el("form", "", []) as HTMLFormElement, input = el("input", "", []) as HTMLInputElement;
      input.maxLength = 120; input.placeholder = `跟${s.name}说点什么…`;
      form.append(input, button("", "send", () => form.requestSubmit(), "发送"));
      form.onsubmit = async (e) => {
        e.preventDefault();
        const t = input.value.trim(); if (!t || this.waiting) return;
        input.value = ""; this.waiting = true;
        await this.brain.chat(t, this.hour());
        this.waiting = false;
        const r = s.chat[s.chat.length - 1];
        if (r?.who === "him") this.say(r.text); else this.render();
        this.body.querySelector("input")?.focus();
      };
      B.append(talk, form);
      return;
    }
    if (m === "board") {
      const tabs: [Tab, string][] = [["now", "在忙"], ["note", "纸条"], ["diary", "日记"], ["bag", "收着的"]];
      B.append(el("div", "panel-head", [ic("book"), el("b", "title", "心愿板"),
        button("设置", "gear", () => this.settings(), "小岛设置", "board-settings"),
        button("", "x", () => this.close(), "关闭")]), el("nav", "", tabs.map(([k, t]) => { const b = button(t, null, () => { this.tab = k; this.render(); }); b.classList.toggle("on", this.tab === k); if (k === "note" && s.note) b.classList.add("dot"); return b; })));
      const list = el("div", "list", []);
      if (this.tab === "now") {
        const g = s.goal, p = this.brain.progress();
        if (!g || !p) list.append(el("p", "empty", `现在没有心愿。点${s.name}，跟他说想要什么。`));
        else {
          const detail = [s.resting ? "歇着呢" : "", g.by === "me" ? "你的心愿" : g.by === "him" ? "他自己想做的" : "", g.said ? `你说「${g.said}」` : ""].filter(Boolean).join(" · ");
          // 主人说了算：歇着 / 接着干，这个不要了（点两下才算，造了一半的会拆掉）
          const drop = button("不要了", null, () => { if (drop.dataset.sure) { this.cmd({ do: "drop", wish: g.text }); return; } drop.dataset.sure = "1"; drop.textContent = "造了一半的会拆掉，确定？"; });
          const work = s.resting ? button("接着干", null, () => this.cmd({ do: "work" }), "", "main") : button("先歇着", null, () => this.cmd({ do: "rest" }));
          list.append(el("div", "goalbig", [el("b", "", g.text), el("div", "acts", [work, drop])]));
          if (detail) list.append(el("small", "detail", detail));
          list.append(el("div", "steps", g.steps.map((st, i) => {
            const cur = i === p.stepNo - 1, done = i < p.stepNo - 1;
            const row = el("div", `st${cur ? " cur" : ""}${done ? " done" : ""}`, [done ? ic("check") : el("i", "n", String(i + 1)), el("span", "", st.title)]);
            if (cur && p.parts) { row.append(el("small", "", `${p.placed}/${p.parts}`)); const bar = el("i", "bar", []); bar.style.width = `${((p.placed / p.parts) * 100).toFixed(0)}%`; row.append(bar); }
            else if (cur && this.brain.thinking) row.append(el("small", "", "在想怎么造…"));
            return row;
          })));
        }
        if (!g && s.resting) list.append(el("div", "acts", [button("接着干", null, () => this.cmd({ do: "work" }), "", "main")]));
        if (s.queue.length) list.append(el("h4", "", "排着的心愿"), ...s.queue.map((q) => el("div", "queued", [el("span", "", q.text), button("先做", null, () => this.cmd({ do: "first", wish: q.text }), "先做这个，手上的放回排队"), button("", "x", () => this.cmd({ do: "drop", wish: q.text }), "划掉")])));
      } else if (this.tab === "note") {
        list.append(s.note ? this.noteBox() : el("p", "empty", "没有新纸条。他每天睡前会写一张。"));
      } else if (this.tab === "diary") {
        const d = [...s.memory.diary].reverse();
        list.append(...(d.length ? d.map((e) => el("div", "entry", [el("small", "", `${dateText(e.day)}${e.gift ? ` · 送你「${e.gift}」` : ""}`), el("p", "", e.text)])) : [el("p", "empty", "还没写过日记。他每天睡前会写一篇。")]));
      } else {
        const bag = s.bag ?? [];
        list.append(...(bag.length ? bag.map((b) => el("div", "row", [el("div", "", [el("b", "", b.creation.name), el("small", "", [b.day ? dateText(b.day) : "", b.by ? by[b.by] : ""].filter(Boolean).join(" · "))]), button("摆出来", null, () => { this.brain.takeOut(b.id); this.render(); })])) : [el("p", "empty", "没有收起来的东西。点岛上的东西，可以把它收起来。")]));
      }
      B.append(list);
      return;
    }
    if (m === "thing" || m === "move") {
      const b = s.built.find((x) => x.id === this.target);
      if (!b) { this.mode = "none"; this.pop.hidden = true; return; }
      if (m === "move") {
        B.append(el("div", "hint", "按住它拖到新地方"), el("div", "acts", [button("转一下", "rotate", () => this.onRotate(b.id)), button("好了", null, () => this.show("thing"), "", "main")]));
        return;
      }
      const done = b.placed >= b.creation.parts.length;
      const meta = [b.id === s.home ? "他的家" : "", b.day ? dateText(b.day) : "", b.by ? by[b.by] : ""].filter(Boolean).join(" · ");
      B.append(el("b", "title", b.creation.name));
      if (meta) B.append(el("small", "meta", meta));
      if (!done) B.append(el("small", "meta", `在造，第 ${b.placed}/${b.creation.parts.length} 件`));
      const acts = el("div", "acts", [...(done ? [] : [button("看心愿板", null, () => this.openBoard("now"))]), button("挪一挪", "move", () => this.show("move")), button("转一下", "rotate", () => this.onRotate(b.id))]);
      if (this.brain.canStore(b.id)) {
        // 收家要点两下：收了他就没地方住
        const st = button("收起来", "box", () => { if (b.id === s.home && !st.dataset.sure) { st.dataset.sure = "1"; st.lastChild!.textContent = "这是他的家，确定收？"; return; } this.brain.storeAway(b.id); this.close(); });
        acts.append(st);
      }
      B.append(acts);
      return;
    }
    if (m === "settings") {
      const tabs = [["island", "小岛"], ["resident", "居民"], ["habits", "习惯"]] as const;
      const page = el("div", "prefs", []);
      B.append(el("div", "panel-head", [button("", "back", () => this.openBoard(this.tab), "返回心愿板"),
        el("b", "title", "小岛设置"), button("", "x", () => this.close(), "关闭")]),
        el("nav", "", tabs.map(([key, label]) => {
          const b = button(label, null, () => { this.prefs = key; this.render(); });
          b.classList.toggle("on", this.prefs === key);
          return b;
        })), page);
      if (this.prefs === "island") {
        const toggle = (label: string, icon: keyof typeof ICON, on: boolean, click: () => void) => {
          const b = button(label, icon, click, "", "switch");
          b.setAttribute("role", "switch");
          b.setAttribute("aria-checked", String(on));
          return b;
        };
        const choice = (label: string, options: string[], active: number, set: (index: number) => void) => {
          const row = el("div", "desktop-choice", [
            el("span", "", label),
            el("div", "", options.map((text, i) => {
              const b = button(text, null, () => { if (i !== active) set(i); });
              b.setAttribute("aria-pressed", String(i === active));
              return b;
            })),
          ]);
          row.setAttribute("role", "group");
          row.setAttribute("aria-label", label);
          page.append(row);
        };
        if (this.shell?.pin) choice("窗口层级", ["底层", "顶层"], Number(this.pinned), () => this.togglePin());
        page.append(this.sizeControl());
        page.append(toggle("操作音效", "volume", !this.muted, () => this.toggleMute()),
          toggle("主线标签", "book", this.showGoal, () => {
            this.showGoal = !this.showGoal;
            localStorage.setItem("di_goal", this.showGoal ? "1" : "0"); this.render();
          }),
          toggle("施工进度圈", "hammer", this.showRing, () => {
            this.showRing = !this.showRing;
            localStorage.setItem("di_ring", this.showRing ? "1" : "0"); this.render();
          }),
          el("div", "island-actions", [button("收起小岛", "fold", () => this.fold(true)), ...(this.shell?.quit ? [button("退出应用", "quit", () => this.shell!.quit!())] : [])]),
        );
        return;
      }
      if (this.prefs === "resident") {
        const name = el("input", "", []) as HTMLInputElement; name.value = s.name; name.maxLength = 8;
        name.onchange = () => { const v = name.value.trim(); if (v) { s.name = v; this.brain.save(); } };
        page.append(
          el("label", "field", [el("span", "", "名字"), name]),
          el("div", "field", [el("span", "", "形象"), el("div", "chips", CHARACTERS.map((c) => { const b = button(c.name, null, () => { if (c.kind !== s.kind) { this.brain.setKind(c.kind); location.reload(); } }, c.about); b.classList.toggle("on", c.kind === (s.kind ?? "deer")); return b; }))]));
        page.append(el("small", "tip", "换形象会重新打开小岛，保留现在的进度。"));
        return;
      }
      // 他平时的习惯：都是默认，改了就照你的（聊天里说一句也行）
      const r = rulesOf(s), set = (x: Partial<Rules>) => { this.brain.command({ do: "set", rules: x }); };
      const hourSel = (v: number, f: (h: number) => void) => { const e = el("select", "", Array.from({ length: 48 }, (_, i) => { const o = el("option", "", `${Math.floor(i / 2)}:${i % 2 ? "30" : "00"}`) as HTMLOptionElement; o.value = String(i / 2); return o; })) as HTMLSelectElement; e.value = String(v); e.onchange = () => f(Number(e.value)); return e; };
      page.append(el("div", "field", [el("span", "", "作息"), el("div", "hours", [hourSel(r.wake, (h) => set({ wake: h })), el("small", "", "起"), hourSel(r.sleep, (h) => set({ sleep: h })), el("small", "", "睡")])]),
        el("div", "field", [el("span", "", "干活"), el("div", "chips", (Object.keys(PACE_NAME) as Pace[]).map((k) => { const b = button(PACE_NAME[k], null, () => set({ pace: k })); b.classList.toggle("on", r.pace === k); return b; }))]));
      const flag = (k: "tea" | "approach" | "gift", t: string, sub: string) => { const b = button(t, null, () => set({ [k]: !r[k] }), sub); b.classList.toggle("on", r[k]); return b; };
      page.append(el("div", "field", [el("span", "", "他会"), el("div", "chips", [flag("approach", "来找你", "打招呼、叫你来看造好的东西"), flag("tea", "端茶", "电脑开久了端杯茶"), flag("gift", "送礼物", "隔几天送个小东西")])]));
      page.append(el("small", "tip", "点亮的事情，他会主动做。"));
    }
  }

  /** 主人的指令：交给他照做，泡重画 */
  private cmd(c: Cmd) { this.brain.command(c); this.render(); this.drawGoal(); }

  private noteBox() {
    const n = this.brain.s.note!;
    return el("div", "note", [el("small", "", `${this.brain.s.name}留的纸条`), el("p", "", n.text), button("收下", null, () => { this.brain.readNote(); this.render(); this.drawGoal(); }, "", "main")]);
  }
}

function el(tag: string, cls: string, kids: string | Node[]) { const e = document.createElement(tag); if (cls) e.className = cls; if (typeof kids === "string") e.textContent = kids; else e.append(...kids); return e; }
function ic(k: keyof typeof ICON, cls = "") { const s = document.createElement("i"); s.className = `ic ${cls}`; s.innerHTML = ICON[k]; return s; }
function button(text: string, icon: keyof typeof ICON | null, f: () => void, title = "", cls = "") {
  const b = document.createElement("button"); b.type = "button"; if (cls) b.className = cls;
  if (icon) b.append(ic(icon)); if (text) b.append(text); if (title) { b.title = title; if (!text) b.setAttribute("aria-label", title); }
  b.onclick = (e) => { e.stopPropagation(); f(); }; return b;
}
const dateText = (day: string) => { const [, m, d] = day.split("-"); return `${m}月${d}日`; };
