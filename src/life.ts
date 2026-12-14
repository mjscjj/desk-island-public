import * as THREE from "three";
import type { Rig, Icon, Expr } from "./resident.ts";
import type { Site } from "./world.ts";
import type { Temper } from "./lines.ts";
import { pondMask } from "./island.ts";
import { part } from "./kit.ts";

// 居民怎么动：有活（site + 还有力气 allow）就去材料堆拿零件 → 顶在头上走到工地 → 敲几下装上；
// 没活就在家附近溜达、用自己造的东西；聊天时停下来看着主人；到点（asleep）回家睡觉，醒了接着来。
// 上面再叠一层「反应」（被戳、被摸、被哄），反应期间手上的事停着，完了接着做。
type State = "idle" | "toPile" | "pick" | "toSite" | "hammer" | "admire" | "cheer" | "toDoor" | "inside" | "talk" | "toAct" | "act" | "toServe" | "serve" | "toCall" | "call" | "toSee" | "see";
// 闲着时做的事：坐、钓鱼、荡秋千、靠着打盹、站着看风景。pos 他待的地方（世界坐标，地面），seat 座面离地多高，yaw 朝向，stars 晚上抬头看星星
export interface Activity { kind: "sit" | "fish" | "swing" | "lie" | "look"; pos: THREE.Vector3; seat: number; yaw: number; dur: number; site?: Site; local?: THREE.Vector3; stars?: boolean; bob?: THREE.Vector3 }
type Bubble = THREE.Sprite & { show(k: Icon | null): void };
// 反应：huh 愣一下叉腰、stomp 跺脚、shrug 双手一摊、sulk 坐地上赌气、makeup 被哄好、pet 被摸头、wave 冲你挥手
export type ReKind = "huh" | "stomp" | "shrug" | "sulk" | "makeup" | "pet" | "wave";
interface React { kind: ReKind; t: number; age: number; walk?: THREE.Vector3; back: number; sign: boolean; peek: number }

export class Life {
  state: State = "idle";
  site: Site | null = null;
  allow = 0; // 现在还能开工几件（外面按攒的力气给）
  door = new THREE.Vector3(); // 家门口
  talking = false;
  mood: Icon | null = null; // 闲着时头顶显示的（想事情）
  chooser: () => Activity | null = () => null; // 闲着时去干什么（Brain 给）
  speechAnchor = new THREE.Vector3(); // 说话泡要避开的头顶图标中心
  extras = new THREE.Group(); // 浮漂、鱼线、小鱼，放在场景里
  rain = false; // 在下雨（main 每帧给）
  tier = 0; // 跟主人多熟（0～3，Brain 给）：熟了赌气是演的，会偷看
  temper: Temper = { costWork: 0.35, costIdle: 0.25, sulk: 12, turn: 0.6, peek: true, disdain: false, style: "cross", ignore: false, slow: false }; // 角色脾气（Brain 按角色给）
  gaze: THREE.Vector3 | null = null; // 主人的鼠标指着岛上哪儿（touch.ts 给）
  hover = 0; // 鼠标停在他身上多久了（秒）
  happy = 0; // 开心还剩几秒：走路一蹦一蹦、哼歌、干活更快
  onPlaced = () => {};
  onComplete = () => {};
  onCalm = () => {}; // 赌气自己消了
  onCallEnd = (_answered: boolean) => {}; // 跑到前面招手的事结束了（answered：主人理他了）
  onSeen = () => {}; // 跑过去看完了
  onPeekCaught = () => {}; // 赌气偷看被抓到
  private act: Activity | null = null;
  private re: React | null = null;
  private pokeT = 0; // 被点了一下：冒心、蹦一蹦
  private cup: THREE.Group; // 端给主人的茶
  get doing() { return this.state === "act" || this.state === "toAct" ? this.act?.kind ?? null : null; }
  get serving() { return this.state === "toServe" || this.state === "serve"; }
  get calling() { return this.state === "toCall" || this.state === "call"; }
  get reacting() { return this.re?.kind ?? null; }
  get sulking() { return this.re?.kind === "shrug" || this.re?.kind === "sulk"; }
  get peeking() { return this.re?.kind === "sulk" && this.re.peek > 0; }
  get lastPart() { return !!this.site && this.parts.length - this.placed === 1; }
  get visible() { return this.rig.group.visible; }
  private bobber: THREE.Group;
  private line: THREE.Line;
  private fish: THREE.Mesh;
  private catchAt = 0;
  private t = 0;
  private walk = 0;
  private parts: THREE.Mesh[] = [];
  private carrying: THREE.Mesh | null = null;
  private placing: { m: THREE.Mesh; from: THREE.Vector3; s0: number; k: number }[] = [];
  private wander: THREE.Vector3 | null = null;
  private first = true;
  private sq = 0; private sqV = 0; // 压扁 / 拉长（弹簧）
  private glance = 0; // 干活时偶尔瞟主人一眼
  private petFor = 0; // 连着被摸了多久
  private callAt = new THREE.Vector3(); private callDur = 0; private callOpen = false; private callIcon: Icon = "heart";
  private seeAt = new THREE.Vector3();
  private serveAt = new THREE.Vector3();
  private cheerUntil = 0;
  constructor(private rig: Rig, private bubble: Bubble, private height: (x: number, z: number) => number, private scale: number, readonly camDir: THREE.Vector3) {
    this.bobber = new THREE.Group();
    this.bobber.add(part({ shape: "ball", size: [0.11, 0.08, 0.11], pos: [0, 0, 0], mat: "cloth", color: "clothWhite" }), part({ shape: "ball", size: [0.1, 0.07, 0.1], pos: [0, 0.045, 0], mat: "cloth", color: "red" }));
    this.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xf4efe6, transparent: true, opacity: 0.8 }));
    this.fish = part({ shape: "capsule", size: [0.1, 0.26, 0.1], pos: [0, 0, 0], rot: [0, 0, 90], mat: "cloth", color: "clothYellow" });
    this.extras.add(this.bobber, this.line, this.fish);
    this.extras.visible = false; this.fish.visible = false;
    this.extras.traverse((o) => (o.userData.noOutline = true));
    this.cup = new THREE.Group(); this.cup.position.set(0, 0.4, 0.34); this.cup.visible = false; rig.body.add(this.cup);
    this.cup.add(part({ shape: "cyl", size: [0.2, 0.17, 0.16], pos: [0, 0, 0], mat: "cloth", color: "cream" }));
    this.cup.add(part({ shape: "cyl", size: [0.17, 0.02, 0.17], pos: [0, 0.08, 0], mat: "cloth", color: "woodDeep" }));
    this.cup.add(part({ shape: "ring", size: [0.09, 0.09, 0.025], pos: [0.12, 0, 0], mat: "cloth", color: "cream" }));
  }

  // —— 给 Brain 用的 ——
  private get busyElsewhere() { return ["inside", "toDoor"].includes(this.state) || !this.rig.group.visible || this.outdoors; }
  /** 被打断：坐着、钓鱼、荡秋千就起来；摊手时把手里的零件放回材料堆。walk：先往前走几步（别躲在东西后面）再反应 */
  interrupt(kind: "huh" | "stomp" | "shrug", dur: number, walk?: THREE.Vector3) {
    if (this.busyElsewhere) return false;
    this.endAct(); if (this.calling) this.endCall(true);
    if (kind === "shrug") this.dropCarry();
    const age = this.re?.kind === kind ? this.re.age : 0;
    this.re = { kind, t: Math.max(this.re?.kind === kind ? this.re.t : 0, dur), age, walk: this.re?.walk ?? walk, back: 0, sign: false, peek: 0 };
    this.bump(kind === "huh" ? 0.9 : 0.6); this.pokeT = 0;
    return true;
  }
  /** 赌气时又被戳：多气几秒（最多 30 秒），再戳背过身去、捂耳朵，戳个没完就举牌子 */
  sulkMore(n: number) {
    const r = this.re; if (!r || !this.sulking) return;
    if (r.kind === "shrug") return; // 摊手时戳不加时间，照样进赌气
    const st = this.temper.style;
    if (st === "fake") { r.peek = 1.2; this.onPeekCaught(); } // 装睡被戳：睁眼「啊，被发现了」，接着装
    else if (r.peek > 0) { r.peek = 0; this.onPeekCaught(); this.happy = Math.max(this.happy, 1.5); }
    r.t = Math.min(30 - r.age, r.t + 4); this.bump(0.5);
    if (st === "cross" || st === "back" || st === "hop") r.back = n >= 2 ? 2 : 1;
    r.sign = st === "sign" || n >= 5;
  }
  /** 摸头。赌气时就是哄：返回 "makeup"；平时返回 "pet"，摸久了躺下露肚皮返回 "belly" */
  pet(): "makeup" | "pet" | "belly" | null {
    if (this.busyElsewhere) return null;
    const r = this.re;
    if (r?.kind === "makeup") return null;
    if (this.sulking) { this.re = { kind: "makeup", t: 3.4, age: 0, back: 0, sign: false, peek: 0 }; this.bump(0.8); return "makeup"; }
    if (["hammer", "pick", "admire"].includes(this.state) || this.carrying) return null; // 手上拿着零件、在敲：摸了也不躺
    this.endAct();
    if (r?.kind === "pet") { r.t = 0.9; return this.petFor > 5 ? "belly" : "pet"; }
    this.re = { kind: "pet", t: 0.9, age: 0, back: 0, sign: false, peek: 0 }; this.petFor = 0;
    return "pet";
  }
  drowsy = false; // 半夜被主人叫起来陪着：一脸困
  bed: { pos: THREE.Vector3; yaw: number; tree: boolean } | null = null; // 没家时露天睡在这儿（Brain 给；有家就是 null）：tree 靠着树坐着打盹，不然侧躺在空地上
  private outdoors = false; // 正露天睡着
  get sleeping() { return this.state === "inside" || this.outdoors; }
  /** 主人说「别闹了」：闹别扭、跺脚这些马上收起来 */
  calmDown() { if (!this.re || this.re.kind === "pet" || this.re.kind === "wave") return false; this.re = null; this.bump(0.5); this.face.blink(); return true; }
  /** 冲你挥挥手（鼠标停在他身上一会儿、主动找你） */
  wave(dur = 1.8) { if (this.busyElsewhere || this.re || ["hammer", "pick", "toSite", "act"].includes(this.state)) return false; this.re = { kind: "wave", t: dur, age: 0, back: 0, sign: false, peek: 0 }; this.face.blink(); return true; }
  /** 主人点了他一下（还没生气） */
  poke() { this.pokeT = 1.6; this.bump(0.9); this.face.blink(); if (this.state === "idle") { this.wander = null; this.t = 0; } }
  get face() { return this.rig.face; }
  /** 端杯茶到岛前面给主人，等主人点他（thank）或者过一会儿自己收回去 */
  serve(at: THREE.Vector3) { if (this.busyElsewhere || this.re || this.calling) return false; this.endAct(); this.dropCarry(); this.serveAt.copy(at); this.set("toServe"); return true; }
  thank() { if (this.serving) { this.set("cheer"); this.pokeT = 2.5; this.happy = Math.max(this.happy, 60); } }
  /** 跑到 at（岛前面）冲你招手，等 dur 秒；open：张开双手（整个心愿完工）。主人理他就 endCall(true) */
  call(at: THREE.Vector3, dur: number, icon: Icon = "heart", open = false) {
    if (this.busyElsewhere) return false;
    this.endAct(); this.dropCarry(); this.re = null;
    this.callAt.copy(at); this.callDur = dur; this.callIcon = icon; this.callOpen = open; this.set("toCall");
    return true;
  }
  endCall(answered: boolean) { if (!this.calling) return; this.set("idle"); this.onCallEnd(answered); }
  /** 马上去用这个东西（新造好的，他第一个试） */
  tryOut(a: Activity) { if (this.busyElsewhere) return false; this.re = null; if (this.calling) this.set("idle"); this.endAct(); this.dropCarry(); this.act = a; this.trying = true; this.set("toAct"); this.happy = Math.max(this.happy, 20); return true; }
  private trying = false; // 在试新东西：开着跟他说话的泡也不打断
  /** 好奇地小跑过去看看 */
  see(at: THREE.Vector3) { if (this.busyElsewhere || this.re || this.busy || this.calling || this.serving) return false; this.endAct(); this.seeAt.copy(at); this.set("toSee"); return true; }
  /** 这个东西要被挪走或收起：正在用它就起来 */
  leave(site?: Site) { if (site && this.act?.site === site) this.endAct(); }
  get pos() { return this.rig.group.position; }
  get kind() { return this.rig.kind; }

  get placed() { return this.site?.built.placed ?? 0; }
  get busy() { return !!this.site && this.placed < this.parts.length; }

  setSite(site: Site | null) {
    if (this.carrying) { this.carrying.removeFromParent(); this.carrying = null; }
    this.placing = [];
    this.site = site;
    this.parts = site ? this.arrange(site) : [];
    if (["toPile", "pick", "toSite", "hammer"].includes(this.state)) this.set("idle");
  }
  /** 没造完的工地：装好的在原位，没装的堆在材料堆上（停着的工地也这么摆） */
  arrange(site: Site) {
    const parts = (site.group.children.filter((o) => o.userData.target) as THREE.Mesh[]).sort((a, b) => a.userData.target.i - b.userData.target.i), n = site.built.placed;
    parts.forEach((m, i) => (i < n ? this.toTarget(m) : this.toPile(m, i - n, site)));
    return parts;
  }
  /** 一开始站在哪 */
  spawn(p: THREE.Vector3) { this.rig.group.position.copy(p); this.ground(this.rig.group.position); }

  private toTarget(m: THREE.Mesh) { m.position.copy(m.userData.target.pos); m.quaternion.copy(m.userData.target.quat); m.scale.setScalar(1); }
  private toPile(m: THREE.Mesh, k: number, s = this.site!) {
    const w = s.pile.clone().add(new THREE.Vector3((k % 3) * 0.32 - 0.32, 0.1 + Math.floor(k / 3) * 0.12, ((k * 7) % 3) * 0.14 - 0.14));
    s.group.worldToLocal(w);
    m.position.copy(w); m.rotation.set(Math.PI / 2, 0, k * 0.8); m.scale.setScalar(Math.min(0.7, 0.55 / m.userData.size));
  }
  private carryScale(m: THREE.Mesh) { return Math.min(0.5, 0.7 / m.userData.size); }
  private ground(p: THREE.Vector3) { p.y = this.height(p.x, p.z); return p; }
  private workSpot() {
    const s = this.site!, c = s.group.position, dir = s.pile.clone().sub(c).setY(0);
    const d = dir.length(); dir.normalize();
    return this.ground(c.clone().add(dir.multiplyScalar(Math.max(0.9, d - 0.8))));
  }
  private go(target: THREE.Vector3, dt: number, speed = 1.05) {
    const g = this.rig.group, d = target.clone().sub(g.position).setY(0), dist = d.length();
    if (dist < 0.06) return true;
    if (this.happy > 0) speed *= 1.25;
    const step = Math.min(dist, speed * dt);
    g.position.add(d.multiplyScalar(step / dist)); this.ground(g.position);
    this.face_(Math.atan2(target.x - g.position.x, target.z - g.position.z), dt);
    this.walk += dt * 9 * speed;
    return false;
  }
  private face_(yaw: number, dt: number, k = 8) {
    const g = this.rig.group; const diff = Math.atan2(Math.sin(yaw - g.rotation.y), Math.cos(yaw - g.rotation.y));
    g.rotation.y += diff * Math.min(1, dt * k);
  }
  private get camYaw() { return Math.atan2(this.camDir.x, this.camDir.z); }
  private set(s: State) { this.state = s; this.t = 0; }
  private bump(v: number) { this.sqV += v * 2.2; }
  private dropCarry() {
    if (!this.carrying || !this.site) return;
    this.site.group.add(this.carrying); this.toPile(this.carrying, 0); this.carrying = null;
  }

  update(dt: number, asleep: boolean) {
    const { rig, bubble } = this;
    this.t += dt;
    this.happy = Math.max(0, this.happy - dt);
    if (this.first && asleep && !this.bed) { rig.group.position.copy(this.door); rig.group.visible = false; this.set("inside"); }
    if (this.first && asleep && this.bed) this.ground(rig.group.position.copy(this.bed.pos));
    this.first = false;
    if (this.outdoors && (!asleep || !this.bed)) { this.outdoors = false; this.endAct(); } // 醒了（或者家摆回来了）就起来
    if (asleep && !this.outdoors && this.state !== "toDoor" && this.state !== "inside") {
      this.endAct(); this.dropCarry(); this.re = null; if (this.calling) this.onCallEnd(false);
      if (this.bed) { this.outdoors = true; this.act = { kind: "lie", pos: this.bed.pos.clone(), seat: 0, yaw: this.bed.yaw, dur: Infinity }; this.set("toAct"); } // 没家：靠着树打盹（附近没树就在空地上侧躺），人一直看得见
      else this.set("toDoor");
    }
    if (this.talking && !asleep && !this.trying && !["talk", "inside", "toDoor", "call", "toCall", "serve", "toServe"].includes(this.state)) { this.endAct(); this.dropCarry(); this.set("talk"); }
    let icon: Icon | null = null, walking = false, carry = !!this.carrying, hammering = false, hop = 0;
    let expr: Expr = "normal", blush = 0.35;
    // —— 反应（叠在别的事上面，这期间别的事停着）——
    const re = this.re && rig.group.visible && !asleep ? this.re : null;
    if (this.re && !re) this.re = null;
    if (re) {
      this.t -= dt;
      if (re.walk) { walking = !this.go(re.walk, dt, 1.3); if (!walking) re.walk = undefined; }
      else { re.t -= dt; re.age += dt; }
      const away = re.kind === "sulk" && !re.sign ? (re.back ? Math.PI * 0.92 : this.temper.turn) * (re.peek > 0 ? 0.3 : 1) : re.kind === "huh" && this.temper.ignore ? 1.3 : 0; // 举牌子时转过来给你看；小狐狸被戳先扭头装没看见
      if (!re.walk) this.face_(this.camYaw + away, dt, re.kind === "sulk" ? 3 : 8);
      const k = re.kind;
      if (k === "huh") { const w = this.temper.slow ? 0.9 : 0.45; icon = this.temper.ignore && re.age > w ? "note" : "huh"; expr = re.age < w ? "wow" : this.temper.ignore ? "smug" : this.temper.disdain ? "flat" : "pout"; }
      else if (k === "stomp") { icon = "anger"; expr = "angry"; blush = 0.6; hop = Math.max(0, Math.sin(re.age * 11)) * 0.06; if (Math.sin(re.age * 11) < -0.95) this.bump(0.15); }
      else if (k === "shrug") { icon = "sweat"; expr = "flat"; }
      else if (k === "sulk") {
        const st = this.temper.style, lying = (st === "sleep" || st === "fake") && !re.sign;
        icon = re.sign ? null : lying ? "sleep" : re.age % 5 < 1.6 ? "anger" : "think";
        expr = lying ? "closed" : this.tier === 0 && st !== "hop" ? "teary" : "pout";
        if (st === "hop") { blush = 1; hop = Math.abs(Math.sin(re.age * 5)) * 0.14; if (Math.abs(Math.sin(re.age * 5)) < 0.08) this.bump(0.35); } // 气鼓鼓原地蹦
        // 熟了以后赌气是演的：隔一会儿偷偷回头看你一眼
        if (this.temper.peek && this.tier >= 1 && !re.back && re.peek <= 0 && re.age > 3 && Math.random() < dt / 3) re.peek = 1.1;
        if (re.peek > 0) { re.peek -= dt; expr = st === "fake" ? "wow" : "normal"; icon = st === "fake" ? "huh" : null; }
      } else if (k === "makeup") { icon = "heart"; expr = re.age < 0.5 ? "wow" : re.age < 2.4 ? "closed" : "happy"; blush = re.age < 0.5 ? 0.6 : 1; }
      else if (k === "pet") { icon = "heart"; expr = this.petFor > 5 ? "happy" : "closed"; blush = 0.9; this.petFor += dt; }
      else if (k === "wave") { expr = "happy"; blush = 0.5; }
      if (re.t <= 0 && !re.walk) {
        if (k === "shrug") { this.re = { kind: "sulk", t: this.temper.sulk, age: 0, back: 0, sign: this.temper.style === "sign", peek: 0 }; this.dropCarry(); this.bump(0.7); }
        else {
          this.re = null; this.ground(rig.group.position);
          if (k === "sulk") this.onCalm();
          if (k === "makeup") { this.happy = Math.max(this.happy, 40); this.bump(0.8); }
          if (k === "pet") this.petFor = 0;
        }
      }
    }
    if (!re) switch (this.state) {
      case "idle": {
        icon = this.mood;
        if (this.busy && this.allow >= 1) { this.wander = null; this.set("toPile"); break; }
        if (!this.wander && this.t > 2.5) {
          const a = this.chooser();
          if (a) { this.act = a; this.set("toAct"); break; }
          this.wander = this.pickWander();
        }
        if (this.wander) { walking = !this.go(this.wander, dt, 0.7); if (!walking) { this.wander = null; this.t = 0; } }
        break;
      }
      case "toPile": walking = !this.go(this.site!.pile.clone().add(new THREE.Vector3(0.45, 0, 0.3)), dt); if (!walking) this.set("pick"); break;
      case "pick":
        if (this.t > 0.6) {
          const m = this.parts[this.placed];
          rig.hold.add(m); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.setScalar(this.carryScale(m));
          this.carrying = m; this.set("toSite"); this.bump(0.4);
        }
        break;
      case "toSite": walking = !this.go(this.workSpot(), dt); carry = true; if (!walking) this.set("hammer"); break;
      case "hammer": {
        icon = "hammer"; hammering = true;
        const c = this.site!.group.position;
        this.face_(Math.atan2(c.x - rig.group.position.x, c.z - rig.group.position.z), dt);
        if (this.carrying && this.t > 0.3) {
          const m = this.carrying, from = m.getWorldPosition(new THREE.Vector3()), site = this.site!;
          site.group.add(m); site.group.worldToLocal(from); m.position.copy(from); this.placing.push({ m, from, s0: m.scale.x * this.scale, k: 0 }); this.carrying = null;
          site.built.placed++; this.allow--; this.onPlaced();
        }
        if (this.t > (this.happy > 0 ? 1.8 : 2.4)) {
          if (!this.busy) this.set("admire");
          else this.set(this.allow >= 1 ? "toPile" : "idle");
        }
        break;
      }
      case "admire": { // 装完最后一件：退两步，抹把汗，歪头看看，点点头
        const c = this.site?.group.position;
        if (c) {
          const away = rig.group.position.clone().sub(c).setY(0).normalize();
          if (this.t < 0.7) { rig.group.position.addScaledVector(away, dt * 0.8); this.ground(rig.group.position); this.walk += dt * 6; walking = true; }
          this.face_(Math.atan2(c.x - rig.group.position.x, c.z - rig.group.position.z), dt);
        }
        icon = this.t > 0.7 && this.t < 1.9 ? "sweat" : null;
        expr = this.t < 1.9 ? "closed" : "happy"; blush = 0.5;
        if (this.t > 2.8) { this.set("idle"); this.onComplete(); }
        break;
      }
      case "cheer": icon = "heart"; expr = "happy"; hop = Math.abs(Math.sin(this.t * 7)) * 0.22; if (this.t > 3.2) this.set("idle"); break;
      case "talk": {
        this.face_(this.camYaw, dt);
        if (!this.talking) this.set("idle");
        break;
      }
      case "toAct": {
        const a = this.act!;
        walking = !this.go(a.pos, dt, this.happy > 0 ? 1.05 : 0.8);
        if (!walking) { this.set("act"); this.catchAt = 12 + Math.random() * 14; }
        break;
      }
      case "act": {
        const a = this.act!, g = rig.group;
        icon = a.kind === "lie" ? "sleep" : this.happy > 0 && this.t % 8 < 2 ? "note" : null;
        expr = a.kind === "lie" ? "closed" : a.kind === "swing" ? "happy" : a.kind === "sit" && this.t % 12 > 8 ? "closed" : "normal";
        g.rotation.y += Math.atan2(Math.sin(a.yaw - g.rotation.y), Math.cos(a.yaw - g.rotation.y)) * Math.min(1, dt * 4);
        if (a.kind === "swing" && a.site && a.local) {
          // 跟着秋千座一起荡
          const sw = a.site.group.userData.swing; a.site.group.userData.swingBoost = 1;
          const p = a.local.clone();
          if (sw) { const c = new THREE.Vector3(...(sw.center as [number, number, number])); p.sub(c).applyAxisAngle(new THREE.Vector3(...(sw.axis as [number, number, number])).normalize(), sw.ang).add(c); g.rotation.x = sw.ang * Math.sign(sw.axis[0] || 1); }
          g.position.copy(p.applyMatrix4(a.site.group.matrixWorld)).add(new THREE.Vector3(0, -rig.seatH * this.scale, 0));
        } else g.position.set(a.pos.x, this.height(a.pos.x, a.pos.z) + a.seat - (a.kind === "look" ? 0 : rig.seatH * this.scale), a.pos.z); // 站着看风景也可能站在台子上
        if (a.kind === "fish") this.fishing(dt);
        if (this.t > a.dur) this.endAct();
        break;
      }
      case "toServe": walking = !this.go(this.ground(this.serveAt.clone()), dt, 0.9); if (!walking) this.set("serve"); break;
      case "serve": this.face_(this.camYaw, dt); icon = this.t % 6 < 3 ? "heart" : null; expr = "happy"; if (this.t > 50) this.set("idle"); break;
      case "toCall": walking = !this.go(this.ground(this.callAt.clone()), dt, 1.35); expr = "happy"; if (!walking) { this.set("call"); this.bump(0.6); } break;
      case "call": {
        this.face_(this.camYaw, dt);
        icon = this.t % 4 < 2.6 ? this.callIcon : null; expr = this.callOpen || this.t % 6 < 3 ? "happy" : "normal"; blush = 0.55;
        if (this.callOpen) hop = Math.abs(Math.sin(this.t * 6)) * 0.12 * Math.max(0, 1 - this.t / 3);
        if (this.t > this.callDur) { this.set("idle"); this.onCallEnd(false); }
        break;
      }
      case "toSee": walking = !this.go(this.ground(this.seeAt.clone()), dt, 1.25); if (!walking) this.set("see"); break;
      case "see": expr = this.t < 1 ? "wow" : "normal"; icon = this.t < 0.8 ? "huh" : null; if (this.t > 2.2) { this.set("idle"); this.onSeen(); } break;
      case "toDoor": walking = !this.go(this.door, dt); if (!walking) { rig.group.visible = false; this.set("inside"); } break;
      case "inside":
        icon = "sleep";
        if (!asleep || this.bed) { rig.group.visible = true; this.ground(rig.group.position.copy(this.door)); this.set("idle"); }
        break;
    }
    // 装上去：从头顶飞到该在的位置，弹一下
    for (const p of this.placing) {
      p.k = Math.min(1, p.k + dt / 0.45);
      const e = 1 - Math.pow(1 - p.k, 3);
      p.m.position.lerpVectors(p.from, p.m.userData.target.pos, e).add(new THREE.Vector3(0, Math.sin(p.k * Math.PI) * 0.5, 0));
      p.m.quaternion.slerp(p.m.userData.target.quat, e);
      p.m.scale.setScalar(p.s0 + (1 - p.s0) * e);
      if (p.k >= 1) this.toTarget(p.m);
    }
    this.placing = this.placing.filter((p) => p.k < 1);
    this.pose(dt, re, walking, carry, hammering, hop);
    if (!re && this.pokeT > 0) { this.pokeT -= dt; icon = this.temper.disdain && this.tier < 2 ? null : "heart"; expr = this.temper.disdain && this.tier < 2 ? "smug" : "happy"; blush = 0.6; }
    if (!re && this.state === "act" && this.t < this.cheerUntil) { icon = "heart"; expr = "happy"; }
    if (!re && this.state === "idle" && this.happy > 0 && !icon) { icon = this.t % 9 < 2 ? "note" : null; if (!walking) expr = "happy"; }
    if (!re && (this.state === "talk" || this.hover > 0.6) && !walking && expr === "normal") blush = 0.5;
    if (!re && this.state === "hammer" && this.lastPart) expr = "smug";
    if (this.drowsy && !re && expr === "normal" && !walking) { expr = "sleepy"; if (this.t % 7 < 1.2) icon = "sleep"; } // 半夜被叫起来：困，时不时打个哈欠
    this.face.expr = expr;
    this.face.blush += (blush - this.face.blush) * Math.min(1, dt * 5);
    this.face.update(dt);
    // 头顶图标：睡觉时冒在家门上方；强烈的时刻（摊手、赌气、哄好、招手）大一号
    bubble.show(icon);
    const big = re && ["shrug", "sulk", "makeup"].includes(re.kind) || this.state === "call";
    bubble.scale.setScalar((big ? 1.05 : 0.8) * (1 + Math.max(0, this.sq) * 0.3));
    const lying = rig.group.rotation.z !== 0; // 侧躺（露天睡、赌气躺下）：从头那儿冒，不按站着的高度
    if (lying) rig.group.updateMatrixWorld(true);
    const lift = 0.5; // 顶着材料时，头顶图标升高的距离
    const anchor = this.state === "inside" && !rig.group.visible ? this.door.clone().add(new THREE.Vector3(0, 2.4, 0)) : lying ? rig.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.55 * this.scale, 0)) : rig.group.position.clone().add(new THREE.Vector3(0, (rig.top + 0.35) * this.scale + (carry ? lift : 0) + (re?.sign ? 0.45 : 0) - (re?.kind === "sulk" && this.temper.style !== "hop" || re?.kind === "makeup" && re.age < 2.4 ? rig.seatH * this.scale : 0), 0));
    bubble.position.copy(anchor);
    // 取料到敲完都给材料留位置，别让说话泡随着材料举起、放下而跳动。
    this.speechAnchor.copy(anchor);
    if (!carry && !re && ["toPile", "pick", "toSite", "hammer"].includes(this.state)) this.speechAnchor.y += lift;
  }

  /** 摆姿势：腿、手、身子、头、耳朵、尾巴，还有软乎乎的压扁回弹 */
  private pose(dt: number, re: React | null, walking: boolean, carry: boolean, hammering: boolean, hop: number) {
    const rig = this.rig, T = this.t;
    // 手：raise 往前抬（负数往上举），out 往外张（负数往里收）
    const arms = (rr: number, ro: number, lr = rr, lo = ro) => { rig.armR.rotation.set(rr, 0, ro); rig.armL.rotation.set(lr, 0, -lo); };
    const sw = walking ? Math.sin(this.walk) : 0;
    const a = this.state === "act" ? this.act : null, seated = !!a && a.kind !== "look";
    rig.body.rotation.set(0, 0, 0);
    if (seated) { const kick = a!.kind === "swing" ? Math.sin(T * 2) * 0.25 : Math.sin(T * 0.9) * 0.08; rig.legs[0].rotation.x = -1.45 + kick; rig.legs[1].rotation.x = -1.45 - kick; }
    else { rig.legs[0].rotation.x = sw * 0.7; rig.legs[1].rotation.x = -sw * 0.7; }
    const bounce = this.happy > 0 && walking ? 2.2 : 1; // 开心时走路一蹦一蹦
    rig.body.position.y = (walking ? Math.abs(Math.cos(this.walk)) * 0.05 * bounce : Math.sin(T * (a?.kind === "lie" ? 0.8 : 1.7)) * 0.012) + hop;
    rig.hammer.visible = !carry && !["talk", "call", "toCall", "see", "toSee"].includes(this.state) && !a && !this.serving && !re;
    rig.rod.visible = a?.kind === "fish";
    // 下雨：左手举伞（搬东西、敲锤子、欢呼时腾不出手就先不打）
    const brolly = this.rain && rig.group.visible && !carry && !hammering && this.state !== "cheer" && a?.kind !== "swing" && a?.kind !== "lie" && (!re || re.kind === "huh" || re.kind === "stomp");
    rig.umbrella.visible = brolly;
    this.cup.visible = this.serving;
    if (carry) arms(-2.8, -0.25);
    else if (hammering) { const k = (T * 2.6) % 1; arms(k < 0.7 ? -2.6 + k * 0.6 : -2.2 + (k - 0.7) * 4.5, 0.1, -0.3, 0.2); }
    else if (this.state === "cheer" || this.state === "call" && this.callOpen) { const w = Math.sin(T * 7) * 0.3; arms(-2.9 + w, this.callOpen ? 0.7 : 0.4, -2.9 - w, this.callOpen ? 0.7 : 0.4); }
    else if (this.state === "call") { const k = T % 6 < 3; arms(-2.8, 0.35 + (k ? Math.sin(T * 11) * 0.4 : 0), k ? -2.8 : 0.1, k ? 0.35 - Math.sin(T * 11) * 0.4 : 0.2); } // 双手举过头使劲挥，歇一下再挥
    else if (this.state === "admire") { if (T > 0.7 && T < 1.9) arms(-2.5, -0.55, 0.2, 0.45); else arms(0.25, 0.5); } // 抹汗 → 叉腰
    else if (a?.kind === "fish") { const k = T - this.catchAt; const lift = k > 0.6 && k < 1.6 ? -0.7 : 0; arms(-1.0 + lift + Math.sin(T * 0.7) * 0.04, -0.1, -0.9 + lift, -0.35); }
    else if (a?.kind === "swing") arms(-2.7, -0.15);
    else if (a?.kind === "lie") arms(-0.3, -0.5);
    else if (seated) arms(-0.55, -0.12);
    else if (this.serving) arms(-1.25, -0.35);
    else if (this.state === "see") arms(this.t < 1 ? 0.3 : -0.9, 0.35, 0.3, 0.35);
    else if (this.state === "talk") arms(-0.5 + Math.sin(T * 3) * 0.25, 0.2, 0, 0.18);
    else arms(-sw * 0.6, 0.18, sw * 0.6, 0.18);
    if (brolly) rig.armL.rotation.set(-2.95, 0, -0.12);
    // 头：默认
    let hz = this.state === "pick" ? 0.15 : this.state === "talk" ? Math.sin(T * 1.3) * 0.08 : a?.kind === "lie" ? 0.32 : a ? Math.sin(T * 0.45) * 0.1 : this.state === "admire" && T > 1.9 ? 0.2 : 0;
    let hx = a?.stars ? -0.45 + Math.sin(T * 0.3) * 0.08 : a?.kind === "lie" ? 0.2 : this.state === "see" ? 0.45 : this.state === "admire" && T > 2.2 ? Math.max(0, Math.sin((T - 2.2) * 10)) * 0.25 : this.state === "hammer" ? 0.2 : 0; // 晚上抬头看星星；低头看地上
    let hy = a?.kind === "look" || (a?.kind === "sit" && !a.stars) ? Math.sin(T * 0.35) * 0.45 : 0;
    let lean = 0, earLift = 0, tailAmp = 0.12, tailSpeed = 1.6, tailUp = 0;
    this.rig.group.rotation.x = a?.kind === "swing" ? this.rig.group.rotation.x : 0; this.rig.group.rotation.z = 0; this.rig.group.rotation.order = "XYZ";
    this.rig.sign.visible = false;
    if (re && !re.walk) {
      const k = re.kind, g = re.age;
      if (k === "huh") { arms(0.3, 0.55); hz = 0.25; lean = -0.08; earLift = g < 0.45 ? 0.4 : 0.1; tailAmp = 0.3; tailSpeed = 5; } // 叉腰歪头
      else if (k === "stomp") { // 跺脚、握拳、摇头
        const s = Math.sin(g * 11); arms(0.35 + Math.max(0, s) * 0.25, 0.32, 0.35 + Math.max(0, -s) * 0.25, 0.32);
        rig.legs[0].rotation.x = Math.max(0, s) * -0.7; rig.legs[1].rotation.x = Math.max(0, -s) * -0.7;
        hy = Math.sin(g * 9) * 0.3; earLift = this.temper.disdain ? -0.9 : -0.3; tailAmp = 0.6; tailSpeed = 9;
      } else if (k === "shrug") { // 双手一摊、耸肩、歪头
        const e = Math.min(1, g * 4); arms(-0.75 * e, 1.25 * e); hz = Math.sin(g * 3) * 0.28; hx = -0.1; earLift = -0.5 * e;
        rig.body.position.y += 0.04 * e; tailAmp = 0.05;
      } else if (k === "sulk") { // 一屁股坐地上，抱胳膊扭头；被戳狠了背过身捂耳朵；举「罢工中」；小熊、小狐狸躺倒（真睡 / 装睡），小兔站着气鼓鼓地蹦
        const st = this.temper.style;
        arms(-1.35, -0.8);
        if (st !== "hop") { rig.legs[0].rotation.x = -1.45; rig.legs[1].rotation.x = -1.45; }
        if (re.back >= 2 && !re.sign) arms(-2.55, 0.45);
        if (re.sign) { arms(-2.95, -0.32); rig.sign.visible = true; }
        hy = re.sign ? (st === "sign" ? 0 : 0.5) : re.peek > 0 ? -this.temper.turn * 0.8 : re.back ? 0 : this.temper.turn > 1 ? 0 : 0.5; // 举牌子：牌子冲你，脸扭开（小企鹅一本正经看着你）
        hx = re.peek > 0 ? 0 : -0.18; hz = 0;
        earLift = re.peek > 0 ? 0.3 : -0.6; tailAmp = 0.55; tailSpeed = 4.5;
        if ((st === "sleep" || st === "fake") && !re.sign) { rig.group.rotation.order = "YXZ"; rig.group.rotation.z = 1.35; // 侧躺、脸朝你，身子不会倒进后面的东西里
          arms(-0.4, 0.5); rig.legs[0].rotation.x = -0.3; rig.legs[1].rotation.x = -0.2; hz = 0.35; hx = 0; hy = 0; tailAmp = 0.05; if (re.peek > 0) hx = -0.4; }
      } else if (k === "makeup") { // 先僵一下，再往你手上靠、耳朵耷拉、脸红；然后站起来拍拍土
        const sit = g < 2.4;
        if (g < 0.5) { arms(-1.35, -0.8); earLift = 0.5; }
        else if (sit) { arms(-0.3, 0.15); lean = 0.22 * Math.sin(Math.min(1, (g - 0.5) * 2) * Math.PI / 2); hz = 0.3; earLift = -0.8; tailAmp = 0.3; tailSpeed = 2; tailUp = 0.5; }
        else { arms(0.6 + Math.sin(g * 18) * 0.3, 0.2, 0.6 - Math.sin(g * 18) * 0.3, 0.2); hop = 0; earLift = 0.3; tailUp = 0.7; tailAmp = 0.4; tailSpeed = 7; }
        if (sit) { rig.legs[0].rotation.x = -1.45; rig.legs[1].rotation.x = -1.45; }
      } else if (k === "pet") { // 眯眼往你手上靠；摸久了往地上一躺露肚皮
        if (this.petFor > 5) {
          rig.group.rotation.x = -1.35; arms(-2.6 + Math.sin(T * 5) * 0.2, 0.5); rig.legs[0].rotation.x = -1.2 + Math.sin(T * 6) * 0.3; rig.legs[1].rotation.x = -1.2 - Math.sin(T * 6) * 0.3; hz = Math.sin(T * 2) * 0.2;
        } else { arms(-0.2, 0.1); lean = 0.15 + Math.sin(T * 3) * 0.05; hz = 0.28; }
        earLift = -0.7; tailUp = 0.6; tailAmp = 0.35; tailSpeed = 3;
      } else if (k === "wave") { arms(-2.75, 0.35 + Math.sin(g * 12) * 0.45, -0.1, 0.18); hz = 0.12; earLift = 0.3; tailUp = 0.4; tailAmp = 0.3; tailSpeed = 6; }
      if (k === "huh" || k === "stomp") rig.hammer.visible = false;
      if (brolly && k === "stomp") rig.armL.rotation.set(-2.6, 0, -0.5); // 用伞挡你
    }
    // 坐地上（赌气、哄好前半段）：整个人往下放
    const lie = !!re && !re.walk && (re.kind === "pet" && this.petFor > 5 || re.kind === "sulk" && (this.temper.style === "sleep" || this.temper.style === "fake") && !re.sign);
    const sitDown = !lie && re && !re.walk && (re.kind === "sulk" && this.temper.style !== "hop" || re.kind === "makeup" && re.age < 2.4);
    if (sitDown) rig.group.position.y = this.height(rig.group.position.x, rig.group.position.z) - rig.seatH * this.scale;
    else if (lie) rig.group.position.y = this.height(rig.group.position.x, rig.group.position.z) + 0.3 * this.scale;
    else if (!a && rig.group.visible && !walking) this.ground(rig.group.position);
    if (!lie && a?.kind !== "swing") rig.group.rotation.x = 0;
    if (this.outdoors && a && !this.bed?.tree) { // 附近没树可靠：跟赌气躺下一样侧躺、脸朝你
      rig.group.rotation.order = "YXZ"; rig.group.rotation.z = 1.35; rig.group.position.y = this.height(rig.group.position.x, rig.group.position.z) + 0.3 * this.scale;
      arms(-0.4, 0.5); rig.legs[0].rotation.x = -0.3; rig.legs[1].rotation.x = -0.2;
    }
    rig.body.rotation.z = lean;
    // 眼睛和头跟着主人的鼠标（干活时只偶尔瞟一眼）；鼠标停在他身上、跟他说话时看着你
    this.glance -= dt;
    if (this.glance < -5 - Math.random() * 3) this.glance = 0.9;
    const free = !re && (["idle", "talk", "serve", "call", "cheer"].includes(this.state) || a?.kind === "sit" || a?.kind === "look" || a?.kind === "swing") || re?.kind === "wave" || re?.kind === "huh";
    const working = !re && ["hammer", "toSite", "toPile", "pick"].includes(this.state);
    let look: THREE.Vector3 | null = null;
    if (this.hover > 0.5 || this.state === "talk" || this.state === "call" || this.state === "serve" || re?.kind === "huh" || re?.kind === "wave") look = rig.group.position.clone().addScaledVector(this.camDir, 30).add(new THREE.Vector3(0, 14, 0));
    else if (this.gaze && (free || working && this.glance > 0)) look = this.gaze;
    const fl = this.face.look;
    if (look) {
      const head = rig.head.getWorldPosition(new THREE.Vector3());
      const loc = rig.group.worldToLocal(look.clone()), hl = rig.group.worldToLocal(head.clone());
      const dx = loc.x - hl.x, dz = loc.z - hl.z, dy = (loc.y - hl.y) / this.scale;
      const yaw = Math.atan2(dx, dz), pitch = -Math.atan2(dy, Math.hypot(dx, dz) / this.scale);
      const cy = THREE.MathUtils.clamp(yaw, -0.75, 0.75), cp = THREE.MathUtils.clamp(pitch, -0.4, 0.35);
      hy = hy * 0.2 + cy; hx = hx * 0.3 + cp;
      fl.x += (THREE.MathUtils.clamp((yaw - cy) / 0.6 + cy * 0.4, -1, 1) - fl.x) * Math.min(1, dt * 10);
      fl.y += (THREE.MathUtils.clamp((pitch - cp) / 0.4 + cp, -1, 1) - fl.y) * Math.min(1, dt * 10);
    } else { fl.x *= 1 - Math.min(1, dt * 4); fl.y += ((this.state === "hammer" ? 0.6 : 0) - fl.y) * Math.min(1, dt * 4); }
    const h = rig.head.rotation, kk = Math.min(1, dt * 9);
    h.x += (hx - h.x) * kk; h.y += (hy - h.y) * kk; h.z += (hz - h.z) * kk;
    // 耳朵：跟着情绪立起来 / 耷拉，偶尔抖一下
    const tw = Math.sin(this.t * 23) * (((this.t * 0.37) % 4) < 0.15 ? 0.25 : 0);
    rig.ears.forEach((e, i) => { const s = i ? 1 : -1, target = e.userData.base + s * (earLift + tw); e.rotation.z += (target - e.rotation.z) * Math.min(1, dt * 12); });
    // 尾巴：一节节跟着甩（小猫长尾巴是条波浪；小鹿那团白毛开心时抖得快）
    rig.tail.forEach((t, i) => { t.rotation.z = Math.sin(this.t * tailSpeed - i * 0.8) * tailAmp * (i ? 0.8 : 0.5); const tx = t.userData.base - (i === 0 ? tailUp : tailUp * 0.15); t.rotation.x += (tx - t.rotation.x) * Math.min(1, dt * 6); });
    // 压扁回弹（弹簧），落地、被戳、蹦起来都会挤一下
    for (let n = Math.ceil(dt / 0.02), h = dt / n; n > 0; n--) { this.sqV += (-140 * this.sq - 9 * this.sqV) * h; this.sq += this.sqV * h; } // 分小步算，掉帧时不炸
    if (walking && Math.abs(Math.cos(this.walk)) < 0.12 && bounce > 1) this.sqV += 0.25;
    rig.body.scale.set(1 + this.sq * 0.5, 1 - this.sq, 1 + this.sq * 0.5);
  }

  private endAct() {
    const a = this.act; this.act = null; this.trying = false;
    if (a?.site) a.site.group.userData.swingBoost = 0.35;
    this.extras.visible = false; this.fish.visible = false;
    this.rig.group.rotation.x = 0;
    if (a) this.ground(this.rig.group.position.set(a.pos.x, 0, a.pos.z));
    if (this.state === "act" || this.state === "toAct") this.set("idle");
  }
  /** 钓鱼：浮漂在前面水上一点一点，隔一阵一沉，钓上一条小鱼 */
  private fishing(dt: number) {
    const g = this.rig.group, a = this.act!;
    this.extras.visible = true;
    const bx = a.bob!.x, bz = a.bob!.z;
    const water = this.height(bx, bz) + (pondMask(bx, bz) > 0.5 ? 0.17 : 0.03);
    const k = this.t - this.catchAt;
    const dip = k > 0 && k < 0.7 ? -0.07 : 0;
    this.bobber.position.set(bx, water + 0.02 + Math.sin(this.t * 2.2) * 0.012 + dip, bz);
    const tip = this.rig.rodTip.getWorldPosition(new THREE.Vector3());
    (this.line.geometry as THREE.BufferGeometry).setFromPoints([tip, this.bobber.position]);
    if (k > 0.7 && k < 1.9) { // 小鱼划一道弧落到他手边
      const u = (k - 0.7) / 1.2; this.fish.visible = true;
      this.fish.position.lerpVectors(this.bobber.position, g.position.clone().add(new THREE.Vector3(0, 0.9, 0)), u).add(new THREE.Vector3(0, Math.sin(u * Math.PI) * 1.0, 0));
      this.fish.rotation.z = u * 6;
    } else this.fish.visible = false;
    if (k > 1.9) { this.catchAt = this.t + 14 + Math.random() * 16; this.cheerUntil = this.t + 2; this.bump(0.6); }
    void dt;
  }
  private pickWander() {
    const base = this.site && this.busy ? this.workSpot() : this.door;
    const a = Math.random() * Math.PI * 2, r = 0.6 + Math.random() * 1.6;
    const p = base.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
    const d = Math.hypot(p.x, p.z); if (d > 4.5) p.multiplyScalar(4.5 / d);
    return this.ground(p);
  }
}
