import "./style.css";
import { applyPalette } from "./palette";
import {
  DEFAULT_NAMES, RPS_NAMES, SPECIES, SPECIES_NAMES, STAGE_NAMES, bondLevel,
  newEgg, noteInteraction, playRps, revive, stageOf, tick, ageDays, toggleSleep, shouldArchive,
  type PetState, type Rps, type Settings, type TickEvent,
} from "./game";
import { loadSettings } from "./settings-data";
import { archivePet, loadHistory, removeHistory, restorePet, type HistoryRecord } from "./history";
import { BASE_COLORS, ICONS, ICON_ORDER } from "./sprites";
import {
  drawScene, stepActor, moveActorTo, SCENE_W, SCENE_H, GROUND_Y, DOCK_TOP,
  type Actor, type Anim, type AnimKind,
} from "./scene";
import { MEALS, SNACKS, DRINKS, TOYS, SHOTS, type Food } from "./food";

applyPalette();

const KEY = "pet";
const SCALE = 4;
const ICON_SCALE = 2;

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const canvas = $<HTMLCanvasElement>("#lcd");
const ctx = canvas.getContext("2d")!;
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false;

type Mode = "hatch" | "choose" | "name" | "main" | "stats" | "game" | "dead" | "settings" | "menu" | "rename";
type SubGame = "menu" | "rps" | "memory" | null;
type MenuKind = "meal" | "snack" | "water" | "play" | "medic" | null;

let mode: Mode = "hatch";
let pet: PetState = newEgg(1, Date.now());
let settings: Settings = { enabled: true, showNext: true, remind: false };
let history: HistoryRecord[] = [];
let chooseIdx = 0;
let nameInput = "";
let cheerUntil = 0;
let lastSaved = 0;
let bubbleTimer = 0;
let subGame: SubGame = null;
let memTarget = -1;
let memFlashUntil = 0;
let rpsMsg = "";
let menuKind: MenuKind = null;

const actor: Actor = {
  x: SCENE_W / 2, y: GROUND_Y + 18, dir: 1, state: "idle",
  until: 0, targetX: SCENE_W / 2, targetY: GROUND_Y + 18, step: 0,
};
const anim: Anim = { kind: "none", start: 0, dur: 0, color: "#fff" };
function playAnim(kind: AnimKind, color: string, dur: number) {
  anim.kind = kind; anim.start = Date.now(); anim.dur = dur; anim.color = color;
}

// ---------- 声音 ----------
let ac: AudioContext | null = null;
function beep(freq = 880, dur = 0.07) {
  try {
    ac ??= new AudioContext();
    const o = ac.createOscillator(); const g = ac.createGain();
    o.type = "square"; o.frequency.value = freq; g.gain.value = 0.03;
    o.connect(g); g.connect(ac.destination);
    o.start(); o.stop(ac.currentTime + dur);
  } catch { /* 没声音也能玩 */ }
}
function cheerSound() { beep(660); setTimeout(() => beep(880), 90); setTimeout(() => beep(1100), 180); }

// ---------- DOM ----------
const bubble = $("#bubble");
const panel = $("#panel");
const dock = $("#dock");
const infoName = $<HTMLButtonElement>("#infoName");
const infoNameText = $("#infoNameText");
const infoMeta = $("#infoMeta");
const infoStats = $("#infoStats");
const petActionBtn = $<HTMLButtonElement>("#petActionBtn");
const historyBarList = $("#historyBarList");
const clockEl = $("#clock");
const led = $("#led");

function showBubble(text: string, sound?: () => void) {
  bubble.textContent = text; bubble.hidden = false;
  clearTimeout(bubbleTimer);
  bubbleTimer = window.setTimeout(() => (bubble.hidden = true), 1900);
  sound?.();
}
function btn(label: string, onclick: () => void, cls = ""): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = "pbtn " + cls; b.textContent = label;
  b.addEventListener("click", onclick);
  return b;
}
function menuBtn(food: Food, onclick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = "pbtn";
  const left = document.createElement("span");
  left.textContent = `${food.emoji} ${food.name}`;
  const d = document.createElement("span");
  d.className = "d"; d.textContent = food.desc;
  b.append(left, d);
  b.addEventListener("click", onclick);
  return b;
}
function bar(value: number, label: string): HTMLDivElement {
  const row = document.createElement("div"); row.className = "row";
  const name = document.createElement("span"); name.textContent = label;
  const v = document.createElement("b"); v.className = "bar";
  const filled = Math.round((value / 100) * 10);
  v.textContent = "█".repeat(filled) + "░".repeat(10 - filled);
  row.append(name, v); return row;
}
function statRow(label: string, value: string): HTMLDivElement {
  const row = document.createElement("div"); row.className = "row";
  const l = document.createElement("span"); l.textContent = label;
  const v = document.createElement("b"); v.textContent = value;
  row.append(l, v); return row;
}
function header(text: string, big = false): HTMLDivElement {
  const d = document.createElement("div"); d.textContent = text;
  if (big) d.className = "big"; return d;
}

// ---------- 覆盖面板 ----------
function renderPanel(now: number) {
  panel.replaceChildren();
  const solid = ["stats", "game", "settings", "menu", "rename"].includes(mode);
  panel.classList.toggle("solid", solid);

  if (mode === "hatch") {
    panel.append(header("一颗神秘的蛋"), btn("敲一敲 🥚", () => {
      mode = "choose"; chooseIdx = 0; cheerSound(); playAnim("pet", "#fff", 500); updateUI(Date.now());
    }, "wide"));
  } else if (mode === "choose") {
    const choices = document.createElement("div"); choices.className = "choices";
    SPECIES.forEach((sp, i) => {
      const b = btn(SPECIES_NAMES[sp], () => { chooseIdx = i; updateUI(Date.now()); }, i === chooseIdx ? "on" : "");
      choices.append(b);
    });
    panel.append(header("选一只小伙伴"), choices, btn("就它了 ▶", () => {
      mode = "name"; nameInput = DEFAULT_NAMES[Math.floor(Math.random() * DEFAULT_NAMES.length)]; updateUI(Date.now());
    }, "wide"));
  } else if (mode === "name" || mode === "rename") {
    const renaming = mode === "rename";
    const input = document.createElement("input");
    input.className = "name-input"; input.maxLength = 8; input.value = nameInput; input.placeholder = "最多8个字";
    input.addEventListener("input", () => (nameInput = input.value));
    input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) (renaming ? confirmRename : confirmName)(); });
    const quick = document.createElement("div"); quick.className = "choices";
    DEFAULT_NAMES.slice(0, 5).forEach((n) => quick.append(btn(n, () => { nameInput = n; input.value = n; updateUI(Date.now()); })));
    panel.append(header(renaming ? "给它改个名字" : "给它起个名字"), input, quick,
      btn("确定 ▶", renaming ? confirmRename : confirmName, "wide"));
    if (renaming) panel.append(btn("取消", () => { mode = "main"; updateUI(Date.now()); }, "wide"));
  } else if (mode === "stats") {
    const age = ageDays(pet, now).toFixed(1);
    panel.append(
      header(`${pet.name} 的状态`),
      statRow("种类/阶段", pet.species ? `${SPECIES_NAMES[pet.species]} · ${STAGE_NAMES[stageOf(pet, now)]}` : "-"),
      statRow("年龄", `${age} 天 · 第 ${pet.generation} 代`),
      bar(pet.health, "健康"), bar(100 - pet.hunger, "饱腹"), bar(100 - pet.thirst, "解渴"),
      bar(pet.happy, "心情"), bar(pet.bond, "好感"),
      statRow("好感等级", bondLevel(pet.bond)),
      statRow("生病", pet.sick ? "是！快打针" : "否"),
      statRow("打针/复活", `${pet.injections} / ${pet.reviveCount}`),
      btn("返回", () => { mode = "main"; updateUI(Date.now()); }, "wide"),
    );
  } else if (mode === "menu") {
    renderMenu();
  } else if (mode === "game") {
    renderGamePanel();
  } else if (mode === "settings") {
    renderSettingsPanel();
  } else if (mode === "dead") {
    panel.append(
      header(`${pet.name} 去了很远的地方`, true),
      document.createTextNode(`陪伴了 ${ageDays(pet, pet.diedAt ?? Date.now()).toFixed(1)} 天`),
      btn("💖 起死回生", () => {
        revive(pet, Date.now()); mode = "main"; void save();
        playAnim("pet", "#fff", 900); showBubble("它又回来了！", cheerSound); updateUI(Date.now());
      }, "wide"),
      btn("🥚 更换宠物", () => { void changePet(); }, "wide"),
    );
  }
  panel.hidden = mode === "main";
}

function confirmName() {
  const n = (nameInput || "").trim();
  if (!n) { showBubble("起个名字吧"); return; }
  pet.species = SPECIES[chooseIdx]; pet.name = n.slice(0, 8);
  const now = Date.now();
  pet.born = now; pet.lastTick = now; pet.lastPoop = now; pet.lastPlayAt = now; pet.lastInteractAt = now;
  mode = "main"; void save();
  playAnim("pet", "#fff", 700);
  showBubble(`我是${pet.name}，照顾我吧！`, cheerSound);
  updateUI(now);
}
function confirmRename() {
  const n = (nameInput || "").trim();
  if (!n) { showBubble("起个名字吧"); return; }
  pet.name = n.slice(0, 8);
  noteInteraction(pet, Date.now());
  mode = "main"; void save();
  showBubble("改好名字啦！", cheerSound);
  updateUI(Date.now());
}

/** 更换宠物：先存档，再从蛋开始新的一代 */
async function changePet() {
  if (!pet.species) { showBubble("先领养一只吧"); return; }
  const yes = await nt.ui.confirm("把现在的宠物存入历史档案，重新领养一只新的？");
  if (!yes) return;
  const now = Date.now();
  // 刚恢复的宠物在 5 分钟宽限期内不重复存档
  if (shouldArchive(pet, now)) history = await archivePet(pet, now);
  pet = newEgg(pet.generation + 1, now);
  mode = "hatch"; menuKind = null; subGame = null;
  await save();
  showBubble("新的生命开始啦！", cheerSound);
  updateUI(now);
}

/** 恢复一条历史记录：当前宠物在宽限期内不重复存档 */
async function restoreRecord(rec: HistoryRecord) {
  const now = Date.now();
  if (pet.species && shouldArchive(pet, now)) history = await archivePet(pet, now);
  pet = restorePet(rec, now);
  mode = "main"; subGame = null; menuKind = null;
  await save();
  showBubble(`${pet.name} 回来啦！`, cheerSound);
  updateUI(now);
}

/** 底部历史栏：显示最近 3 条存档，可直接恢复或删除 */
function renderHistoryBar() {
  historyBarList.replaceChildren();
  const recent = history.slice(0, 3);
  if (!recent.length) {
    const empty = document.createElement("div");
    empty.className = "history-empty";
    empty.textContent = "更换宠物时会自动存档，最近 3 条会显示在这里";
    historyBarList.append(empty);
    return;
  }
  for (const rec of recent) {
    const p = rec.pet;
    const row = document.createElement("div"); row.className = "history-row";
    const txt = document.createElement("div"); txt.className = "hr-txt";
    const status = p.alive ? `${SPECIES_NAMES[p.species!]} · 第${p.generation}代` : `${SPECIES_NAMES[p.species!]} · 已离开`;
    const b = document.createElement("b"); b.textContent = p.name;
    const small = document.createElement("small");
    small.textContent = ` ${status} · ${new Date(rec.savedAt).toLocaleDateString()}`;
    txt.append(b, small);
    const restore = document.createElement("button");
    restore.className = "mini"; restore.textContent = "恢复";
    restore.title = "恢复这只宠物继续养";
    restore.addEventListener("click", () => { void restoreRecord(rec); });
    const del = document.createElement("button");
    del.className = "mini ghost"; del.textContent = "×";
    del.title = "删除这条存档";
    del.addEventListener("click", () => {
      void (async () => {
        const yes = await nt.ui.confirm(`确定删除「${p.name}」这条历史记录吗？删除后无法恢复。`);
        if (!yes) return;
        history = await removeHistory(rec.id);
        updateUI(Date.now());
      })();
    });
    row.append(txt, restore, del);
    historyBarList.append(row);
  }
}

// ---------- 二级菜单（二级选择 + 动画） ----------
function renderMenu() {
  const list = document.createElement("div"); list.className = "menu-list";
  let title = "";
  let items: Food[] = [];
  if (menuKind === "meal") { title = "正餐 · 选一样"; items = MEALS; }
  else if (menuKind === "snack") { title = "零食 · 选一样"; items = SNACKS; }
  else if (menuKind === "water") { title = "喝点什么"; items = DRINKS; }
  else if (menuKind === "play") { title = "玩什么"; items = TOYS; }
  else if (menuKind === "medic") { title = "选一支针"; items = SHOTS; }
  panel.append(header(title));
  for (const f of items) {
    list.append(menuBtn(f, () => {
      if (menuKind === "medic") { doShot(f); return; }
      if (menuKind === "play") { doPlay(f); return; }
      playAnim(DRINKS.some((d) => d.id === f.id) ? "drink" : "eat", f.color, 1200);
      showBubble(`正在${DRINKS.some((d) => d.id === f.id) ? "喝" : "吃"}${f.name}…`, () => beep(520));
      window.setTimeout(() => { applyFood(f); }, 900);
      mode = "main"; updateUI(Date.now());
    }));
  }
  panel.append(list, btn("返回", () => { mode = "main"; updateUI(Date.now()); }, "wide"));
}
function applyFood(f: Food) {
  const now = Date.now();
  pet.hunger = Math.max(0, pet.hunger - (f.hunger ?? 0));
  pet.thirst = Math.max(0, pet.thirst - (f.thirst ?? 0));
  pet.happy = Math.min(100, pet.happy + (f.happy ?? 0));
  pet.bond = Math.min(100, pet.bond + (f.bond ?? 0));
  pet.health = Math.min(100, pet.health + (f.health ?? 0));
  cheerUntil = now + 2000;
  noteInteraction(pet, now);
  void save(); updateUI(now);
}
function doShot(f: Food) {
  if (!pet.sick) { showBubble("没有生病呀"); mode = "main"; updateUI(Date.now()); return; }
  playAnim("shot", f.color, 1300);
  showBubble("打针中…", () => beep(440));
  window.setTimeout(() => {
    const now = Date.now();
    pet.sick = false; pet.sickSince = null; pet.sickNotified = false;
    pet.health = Math.min(100, pet.health + (f.health ?? 20));
    pet.happy = Math.min(100, pet.happy + (f.happy ?? 0));
    pet.injections += 1; cheerUntil = now + 2000;
    noteInteraction(pet, now);
    void save(); showBubble("打完针，好多了！", cheerSound); updateUI(now);
  }, 1000);
  mode = "main"; updateUI(Date.now());
}
function doPlay(f: Food) {
  if (pet.sick) { showBubble("生病了，没力气玩…"); mode = "main"; updateUI(Date.now()); return; }
  playAnim("play", f.color, 1100);
  showBubble(`玩${f.name}！`, cheerSound);
  pet.happy = Math.min(100, pet.happy + (f.happy ?? 10));
  pet.bond = Math.min(100, pet.bond + (f.bond ?? 5));
  pet.hunger = Math.min(100, pet.hunger + 5);
  const now = Date.now();
  pet.lastPlayAt = now; cheerUntil = now + 2500;
  noteInteraction(pet, now);
  void save(); mode = "main"; updateUI(now);
}

function renderGamePanel() {
  if (subGame === null || subGame === "menu") {
    panel.append(
      header("小游戏 · 加好感"),
      btn("✊ 猜拳", () => { subGame = "rps"; rpsMsg = ""; updateUI(Date.now()); }, "wide"),
      btn("🧠 记忆闪牌", () => { subGame = "memory"; startMemory(); updateUI(Date.now()); }, "wide"),
      btn("返回", () => { mode = "main"; subGame = null; updateUI(Date.now()); }, "wide"),
    );
  } else if (subGame === "rps") {
    panel.append(header("猜拳 · 赢了加好感"), document.createTextNode(rpsMsg || "出拳吧！"));
    const row = document.createElement("div"); row.className = "grid3";
    (["rock", "scissors", "paper"] as Rps[]).forEach((r) => {
      const b = btn(`${["✊", "✌️", "🖐️"][["rock", "scissors", "paper"].indexOf(r)]} ${RPS_NAMES[r]}`, () => {
        const res = playRps(pet, r);
        rpsMsg = `你${RPS_NAMES[r]} · 它${RPS_NAMES[res.pet]} · ${res.result === "win" ? "你赢了！" : res.result === "tie" ? "平局" : "输了"}好感+${res.gain}`;
        playAnim("pet", "#fff", 800); cheerUntil = Date.now() + 2000;
        void save(); updateUI(Date.now());
      });
      row.append(b);
    });
    panel.append(row, btn("换个游戏", () => { subGame = "menu"; updateUI(Date.now()); }, "wide"));
  } else if (subGame === "memory") {
    panel.append(header("记住亮起的格子"), document.createTextNode(memTarget < 0 ? "准备..." : "点刚才亮起的格子！"));
    const grid = document.createElement("div"); grid.className = "grid3";
    for (let i = 0; i < 9; i++) {
      const b = btn(memTarget === i && Date.now() < memFlashUntil ? "⭐" : "·", () => {
        if (i === memTarget) {
          pet.bond = Math.min(100, pet.bond + 12); pet.happy = Math.min(100, pet.happy + 10);
          const now = Date.now(); pet.lastPlayAt = now; noteInteraction(pet, now);
          playAnim("pet", "#fff", 800);
          showBubble("答对啦！好感+12", cheerSound); void save();
        } else showBubble("猜错了～");
        subGame = "menu"; updateUI(Date.now());
      });
      grid.append(b);
    }
    panel.append(grid, btn("换个游戏", () => { subGame = "menu"; updateUI(Date.now()); }, "wide"));
  }
}
function startMemory() {
  memTarget = Math.floor(Math.random() * 9); memFlashUntil = Date.now() + 1200;
  setTimeout(() => updateUI(Date.now()), 1300);
}

function renderSettingsPanel() {
  panel.append(header("设置"), document.createTextNode("在插件详情页的“设置”里调整消息提醒"));
  panel.append(btn("返回", () => { mode = "main"; updateUI(Date.now()); }, "wide"));
}

// ---------- 屏幕底部交互栏 ----------
function makeIconCanvas(name: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 16 * ICON_SCALE; c.height = 16 * ICON_SCALE;
  const g = c.getContext("2d")!;
  g.setTransform(ICON_SCALE, 0, 0, ICON_SCALE, 0, 0);
  g.imageSmoothingEnabled = false;
  const grid = ICONS[name];
  for (let r = 0; r < grid.length; r++) for (let col = 0; col < grid[r].length; col++) {
    const ch = grid[r][col];
    if (ch !== ".") { g.fillStyle = BASE_COLORS[ch] ?? "#263018"; g.fillRect(col, r, 1, 1); }
  }
  return c;
}
const DOCK_LABELS: Record<string, string> = {
  meal: "正餐", snack: "零食", water: "喝水", play: "玩耍",
  clean: "打扫", medic: "打针", sleep: "睡觉", game: "游戏",
};
function renderDock() {
  dock.replaceChildren();
  if (mode !== "main") { dock.hidden = true; return; }
  dock.hidden = false;
  for (const name of ICON_ORDER) {
    const b = document.createElement("button");
    b.className = "dockbtn";
    b.append(makeIconCanvas(name), document.createTextNode(DOCK_LABELS[name] ?? name));
    if (name === "sleep" && pet.asleep) b.classList.add("off");
    b.addEventListener("click", () => runAction(name));
    dock.append(b);
  }
}

function requireAlive(): boolean {
  if (!pet.alive || !pet.species) return false;
  return true;
}
function runAction(name: string) {
  if (!settings.enabled) { showBubble("总开关已关闭"); return; }
  const now = Date.now();
  switch (name) {
    case "meal": case "snack": case "water": case "play": case "medic":
      if (!requireAlive()) return;
      if (pet.asleep) { showBubble("睡着呢…"); return; }
      menuKind = name as MenuKind; mode = "menu"; updateUI(now); break;
    case "clean":
      if (!requireAlive()) return;
      if (pet.asleep) { showBubble("睡着呢…"); return; }
      if (pet.poop > 0) {
        playAnim("clean", "#fff", 900);
        showBubble("打扫中…", () => beep(720));
        window.setTimeout(() => {
          pet.poop = 0; pet.happy = Math.min(100, pet.happy + 4);
          noteInteraction(pet, Date.now());
          void save(); showBubble("洗干净啦！"); updateUI(Date.now());
        }, 700);
      } else showBubble("很干净呀");
      break;
    case "sleep":
      if (!pet.alive || !pet.species) return;
      toggleSleep(pet, now);
      playAnim(pet.asleep ? "sleep" : "wake", "#fff", 1000);
      showBubble(pet.asleep ? "晚安…" : "起床啦！", () => beep(pet.asleep ? 440 : 660));
      void save(); updateUI(now); break;
    case "game":
      if (!requireAlive()) return;
      if (pet.asleep) { showBubble("睡着呢…"); return; }
      noteInteraction(pet, now);
      subGame = "menu"; mode = "game"; updateUI(now); break;
  }
}

// ---------- 机身外信息区（已上移到模拟器上方） ----------
function statCell(k: string, v: number, higherIsBetter: boolean): string {
  const good = higherIsBetter ? v : 100 - v;
  const cls = good >= 60 ? "ok" : good >= 30 ? "warn" : "bad";
  return `<div class="st"><span class="k">${k}</span><span class="v ${cls}">${Math.round(v)}%</span></div>`;
}
function renderInfo(now: number) {
  if (!pet.species) {
    infoNameText.textContent = "电子宠物";
    infoMeta.textContent = "孵化你的第一只宠物";
    infoStats.innerHTML = "";
    petActionBtn.hidden = true;
  } else {
    const stage = stageOf(pet, now);
    const status = !pet.alive ? "已离开" : pet.asleep ? "睡梦中" : pet.sick ? "生病了" : "状态不错";
    infoNameText.textContent = pet.name;
    infoMeta.textContent = `${SPECIES_NAMES[pet.species]} · ${STAGE_NAMES[stage]} · 第${pet.generation}代 · ${status}`;
    infoStats.innerHTML =
      statCell("健康", pet.health, true) +
      statCell("饱腹", 100 - pet.hunger, true) +
      statCell("解渴", 100 - pet.thirst, true) +
      statCell("心情", pet.happy, true) +
      statCell("好感", pet.bond, true) +
      statCell("亲密度", bondLevel(pet.bond).length * 20, true);
    petActionBtn.hidden = false;
    const dead = !pet.alive;
    petActionBtn.textContent = dead ? "起死回生" : "更换宠物";
    petActionBtn.classList.toggle("danger", dead);
    petActionBtn.classList.toggle("primary", !dead);
  }
  led.classList.toggle("sleep", !settings.enabled || pet.asleep || !pet.alive);
  led.querySelector("span")!.textContent = !settings.enabled ? "OFF" : pet.asleep ? "SLEEP" : pet.alive ? "READY" : "BYE";
}

// ---------- 数据 ----------
async function save() {
  pet.lastTick = Date.now(); lastSaved = pet.lastTick;
  await nt.storage.set(KEY, pet as unknown as NonNullable<import("@nexttodo/plugin").Json>);
}
function handleEvents(events: TickEvent[]) {
  for (const e of events) {
    if (e.type === "sick") showBubble("生病了！快打针！", () => beep(300, 0.2));
    if (e.type === "dead") { mode = "dead"; beep(200, 0.4); }
    if (e.type === "poop" && mode === "main") showBubble("呃…拉便便了");
    if (e.type === "stage") showBubble(`进化成${STAGE_NAMES[e.stage]}啦！`, cheerSound);
    if (e.type === "autoSleep") showBubble("到点啦，晚安…", () => beep(440));
    if (e.type === "autoWake") showBubble("早上好，起床啦！", cheerSound);
  }
}
async function tickAndSave() {
  if (settings.enabled) {
    const now = Date.now();
    const events = tick(pet, now);
    handleEvents(events);
    if (events.length > 0 || now - lastSaved > 120_000) await save();
  }
  updateUI(Date.now());
}
function updateUI(now: number) {
  renderInfo(now);
  renderPanel(now);
  renderDock();
  renderHistoryBar();
}

/** 顶部日期时间：XXXX-XX-XX XX:XX */
let lastClockText = "";
function updateClock() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  const text = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  if (text !== lastClockText) { clockEl.textContent = text; lastClockText = text; }
}

// ---------- 名字点击改名 / 更换宠物 / 历史 ----------
infoName.addEventListener("click", () => {
  if (!pet.species) { showBubble("先领养一只宠物吧"); return; }
  nameInput = pet.name; mode = "rename"; updateUI(Date.now());
});
petActionBtn.addEventListener("click", () => {
  if (!pet.alive) {
    revive(pet, Date.now()); mode = "main"; void save();
    playAnim("pet", "#fff", 900); showBubble("它又回来了！", cheerSound); updateUI(Date.now());
  } else void changePet();
});
// ---------- 屏幕点击：点宠物摸摸，点陆地走过去 ----------
canvas.addEventListener("click", (e) => {
  if (mode !== "main" || !pet.alive || !pet.species) return;
  const rect = canvas.getBoundingClientRect();
  const lx = ((e.clientX - rect.left) / rect.width) * SCENE_W;
  const ly = ((e.clientY - rect.top) / rect.height) * SCENE_H;
  if (ly < GROUND_Y || ly >= DOCK_TOP) return; // 只响应陆地范围
  if (pet.asleep) { showBubble("嘘…睡着呢"); return; }
  const scale = 2;
  const onPet = Math.abs(lx - actor.x) < 18 * scale && ly > actor.y - 32 * scale - 4 && ly < actor.y + 6;
  if (onPet) {
    pet.happy = Math.min(100, pet.happy + 2); pet.bond = Math.min(100, pet.bond + 1);
    cheerUntil = Date.now() + 1500;
    playAnim("pet", "#fff", 800);
    showBubble("好舒服～", () => beep(980));
  } else {
    moveActorTo(actor, lx, ly, Date.now());
    beep(620, 0.05);
  }
  noteInteraction(pet, Date.now());
  void save();
});

// ---------- 启动 ----------
async function boot() {
  const [stored, st, hist] = await Promise.all([
    nt.storage.get(KEY), loadSettings(), loadHistory(),
  ]);
  settings = st;
  history = hist;
  const now = Date.now();
  if (stored) {
    const migrated = (await import("./game")).migrate(stored);
    if (migrated) {
      pet = migrated;
      if (settings.enabled) handleEvents(tick(pet, now));
      lastSaved = now; await save();
      mode = !pet.alive ? "dead" : pet.species ? "main" : "hatch";
      actor.x = Math.max(22, Math.min(SCENE_W - 22, SCENE_W / 2));
      actor.y = GROUND_Y + 18; actor.targetX = actor.x; actor.targetY = actor.y;
    }
  } else { pet = newEgg(1, now); await save(); }
  updateUI(now);
}

setInterval(() => void tickAndSave(), 30_000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) void tickAndSave(); });
nt.on("context", () => updateUI(Date.now()));

function frame() {
  const now = Date.now();
  updateClock();
  stepActor(actor, now, pet, settings.enabled && mode === "main");
  const hour = new Date().getHours();
  drawScene(ctx, {
    now, pet, mode, actor, anim, chooseIdx,
    speciesOrder: SPECIES, hour, cheerUntil,
  });
  requestAnimationFrame(frame);
}
void boot().then(() => frame());
