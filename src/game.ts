// 电子宠物核心玩法：纯逻辑，页面/后台/面板共用。所有时间用 Unix 毫秒。

export type Species = "cat" | "dog" | "rabbit" | "penguin" | "dino";
export const SPECIES: Species[] = ["cat", "dog", "rabbit", "penguin", "dino"];
export const SPECIES_NAMES: Record<Species, string> = {
  cat: "小猫", dog: "小狗", rabbit: "兔子", penguin: "企鹅", dino: "恐龙",
};
export const SPECIES_EMOJI: Record<Species, string> = {
  cat: "🐱", dog: "🐶", rabbit: "🐰", penguin: "🐧", dino: "🦖",
};
export const DEFAULT_NAMES = ["毛毛", "豆豆", "皮皮", "布丁", "团子", "球球", "煤球", "雪球", "馒头", "年糕"];

/** 物种习性：activity 消耗倍率，moveFreq 随机移动频率，speed 移动速度，gait 步态 */
export type Gait = "run" | "strut" | "hop" | "waddle" | "stomp";
export interface SpeciesTrait {
  activity: number;
  moveFreq: number;
  speed: number;
  gait: Gait;
  poopFactor: number;
  desc: string;
}
export const TRAITS: Record<Species, SpeciesTrait> = {
  dog:    { activity: 1.25, moveFreq: 1.35, speed: 1.25, gait: "run",    poopFactor: 1.2, desc: "活泼好动，消耗快，四条腿跑" },
  rabbit: { activity: 1.15, moveFreq: 1.25, speed: 1.5,  gait: "hop",    poopFactor: 1.1, desc: "蹦蹦跳跳，跑得快" },
  cat:    { activity: 0.9,  moveFreq: 0.85, speed: 1.05, gait: "strut",  poopFactor: 0.9, desc: "慵懒优雅，慢悠悠踱步" },
  dino:   { activity: 1.0,  moveFreq: 0.7,  speed: 0.8,  gait: "stomp",  poopFactor: 1.0, desc: "慢吞吞，步伐沉重" },
  penguin:{ activity: 0.7,  moveFreq: 0.5,  speed: 0.6,  gait: "waddle", poopFactor: 0.8, desc: "慢条斯理，一摇一摆" },
};
export function traitOf(species: Species | null | undefined): SpeciesTrait {
  return species ? TRAITS[species] : TRAITS.cat;
}

export type Stage = "baby" | "child" | "teen" | "adult" | "elder";
export const STAGE_NAMES: Record<Stage, string> = {
  baby: "幼崽", child: "幼年", teen: "少年", adult: "成年", elder: "老年",
};
/** 阶段开始时发提醒 */
export const STAGE_DAYS: Record<Exclude<Stage, "baby">, number> = {
  child: 1, teen: 3, adult: 7, elder: 21,
};

/** 作息：7:00 起床，22:00 睡觉 */
export const WAKE_HOUR = 7;
export const SLEEP_HOUR = 22;
/** 睡觉时段手动起床后，无交互多久自动接着睡 */
export const AUTO_SLEEP_MS = 5 * 60 * 1000;
/** 恢复宠物后的宽限期：这段时间内切换记录不重复把刚恢复的宠物存档 */
export const RESTORE_GRACE_MS = 5 * 60 * 1000;
export function isSleepHour(hour: number): boolean {
  return hour >= SLEEP_HOUR || hour < WAKE_HOUR;
}

export interface PetState {
  v: 3;
  generation: number;
  species: Species | null;
  name: string;
  born: number;
  lastTick: number;
  /** 0 饱，100 饿坏 */
  hunger: number;
  /** 0 不渴，100 渴坏 */
  thirst: number;
  /** 0 难过，100 开心 */
  happy: number;
  /** 0 陌生，100 亲密 */
  bond: number;
  /** 0 病危，100 健康 */
  health: number;
  sick: boolean;
  sickSince: number | null;
  sickNotified: boolean;
  /** 便便 0~3 */
  poop: number;
  lastPoop: number;
  asleep: boolean;
  /** 睡觉时段被手动叫醒；无交互 5 分钟后自动睡回 */
  manualWake: boolean;
  lastInteractAt: number;
  injections: number;
  alive: boolean;
  diedAt: number | null;
  /** 起死回生次数 */
  reviveCount: number;
  /** 上次玩耍的时刻（用于"想玩了"提醒） */
  lastPlayAt: number;
  /** 已经提醒过的进化阶段 */
  stageNotified: Stage | null;
  gameWins: number;
  gamePlays: number;
  /** 上次从历史恢复的时刻：宽限期内切换记录不再重复存档这只宠物 */
  restoredAt: number | null;
}

/** 插件设置：存 nt.storage 的 settings 键 */
export interface Settings {
  /** 总开关（数据兼容用，界面已隐藏，默认开） */
  enabled: boolean;
  /** 在"接下来"顶部显示状态（由 NextTodo 自带面板开关控制，这里恒为开） */
  showNext: boolean;
  /** 消息弹窗提醒 */
  remind: boolean;
}
export const DEFAULT_SETTINGS: Settings = { enabled: true, showNext: true, remind: true };

// 每小时基础变化速率（再乘以物种 activity 与清醒/睡眠系数）
export const HUNGER_RATE = 9;
export const THIRST_RATE = 12;
export const HAPPY_RATE = 6;
export const BOND_RATE = 3;
/** 清醒时每 4 小时拉一坨 */
export const POOP_HOURS = 4;
/** 睡眠时的消耗系数 */
export const SLEEP_FACTOR = 0.4;

export interface HourlyRates {
  hunger: number; thirst: number; happy: number; bond: number; poopHours: number;
}
/** 当前状态下每小时的实际变化速率，供 tick 与"接下来"预览共用 */
export function hourlyRates(species: Species | null | undefined, asleep: boolean): HourlyRates {
  const t = traitOf(species);
  const awake = asleep ? SLEEP_FACTOR : 1;
  return {
    hunger: HUNGER_RATE * t.activity * awake,
    thirst: THIRST_RATE * t.activity * awake,
    happy: HAPPY_RATE * t.activity * awake,
    bond: BOND_RATE * t.activity * awake,
    poopHours: POOP_HOURS / t.poopFactor / awake,
  };
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export function newEgg(generation: number, now: number): PetState {
  return {
    v: 3, generation, species: null, name: "", born: 0, lastTick: now,
    hunger: 0, thirst: 0, happy: 80, bond: 30, health: 100,
    sick: false, sickSince: null, sickNotified: false,
    poop: 0, lastPoop: now, asleep: false, manualWake: false, lastInteractAt: now,
    injections: 0, alive: true, diedAt: null, reviveCount: 0, lastPlayAt: now,
    stageNotified: null, gameWins: 0, gamePlays: 0, restoredAt: null,
  };
}

/** 旧版数据迁移到 v3 */
export function migrate(raw: unknown): PetState | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.v === 3) {
    // 补齐后续版本新增的字段，避免旧存档缺字段
    const p = raw as PetState;
    if (p.restoredAt === undefined) p.restoredAt = null;
    return p;
  }
  const now = Date.now();
  if (r.v === 2 || r.v === 1) {
    return {
      ...(raw as unknown as PetState), v: 3,
      manualWake: false,
      restoredAt: null,
      lastInteractAt: typeof r.lastTick === "number" ? r.lastTick : now,
    };
  }
  return null;
}

export function parseSettings(raw: unknown): Settings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_SETTINGS };
  const r = raw as Record<string, unknown>;
  return {
    enabled: typeof r.enabled === "boolean" ? r.enabled : DEFAULT_SETTINGS.enabled,
    // NextTodo 自带的"接下来"开关才是真正控制权，这里恒开，避免重复开关
    showNext: true,
    remind: typeof r.remind === "boolean" ? r.remind : DEFAULT_SETTINGS.remind,
  };
}

export type TickEvent =
  | { type: "sick" }
  | { type: "dead" }
  | { type: "poop" }
  | { type: "stage"; stage: Stage }
  | { type: "autoSleep" }
  | { type: "autoWake" };

/** 按当前时间自动起床/睡觉，直接改状态。 */
function applySchedule(s: PetState, now: number, events: TickEvent[]) {
  if (!s.alive || !s.species) return;
  const hour = new Date(now).getHours();
  if (isSleepHour(hour)) {
    if (!s.asleep) {
      if (s.manualWake && now - s.lastInteractAt <= AUTO_SLEEP_MS) return; // 手动叫醒且还在互动宽限期
      s.asleep = true;
      s.manualWake = false;
      events.push({ type: "autoSleep" });
    }
  } else if (s.asleep) {
    s.asleep = false;
    s.manualWake = false;
    events.push({ type: "autoWake" });
  }
}

/** 手动切换睡/醒：睡眠时段手动起床会进入 5 分钟宽限期 */
export function toggleSleep(s: PetState, now: number) {
  s.asleep = !s.asleep;
  if (s.asleep) s.manualWake = false;
  else s.manualWake = isSleepHour(new Date(now).getHours());
  s.lastTick = now;
  noteInteraction(s, now);
}
/** 任何互动都刷新宽限期计时 */
export function noteInteraction(s: PetState, now: number) {
  s.lastInteractAt = now;
}

/** 切换记录时是否该把当前宠物存档：刚恢复的宠物在 5 分钟宽限期内不重复存档 */
export function shouldArchive(s: PetState, now: number): boolean {
  return !(s.restoredAt !== null && now - s.restoredAt < RESTORE_GRACE_MS);
}

/** 把时间流逝结算进状态（直接改传入对象）。最多一次补算 3 天。 */
export function tick(s: PetState, now: number): TickEvent[] {
  const events: TickEvent[] = [];
  if (!s.alive || !s.species) {
    s.lastTick = now;
    return events;
  }
  applySchedule(s, now, events);
  const hours = Math.min(72, (now - s.lastTick) / 3.6e6);
  if (hours <= 0) return events;
  s.lastTick = now;

  const rates = hourlyRates(s.species, s.asleep);
  s.hunger = clamp(s.hunger + rates.hunger * hours, 0, 100);
  s.thirst = clamp(s.thirst + rates.thirst * hours, 0, 100);
  if (!s.asleep) {
    s.happy = clamp(s.happy - rates.happy * hours, 0, 100);
    s.bond = clamp(s.bond - rates.bond * hours, 0, 100);
  }

  if (!s.asleep && s.poop < 3 && (now - s.lastPoop) / 3.6e6 > rates.poopHours) {
    s.poop += 1;
    s.lastPoop = now;
    events.push({ type: "poop" });
  }

  // 生病：越饿、越渴、越不开心、越脏越容易，好感度高时略抗病
  if (!s.sick) {
    const p = Math.min(0.8,
      (s.hunger > 70 ? 0.3 : 0) + (s.thirst > 70 ? 0.25 : 0) +
      (s.happy < 25 ? 0.25 : 0) + 0.18 * s.poop - (s.bond > 70 ? 0.1 : 0));
    if (p > 0 && Math.random() < 1 - Math.pow(1 - p, hours)) {
      s.sick = true;
      s.sickSince = now;
      s.sickNotified = false;
      events.push({ type: "sick" });
    }
  }

  let dh = 0;
  if (s.sick) dh -= 12 * hours;
  if (s.hunger >= 90) dh -= 5 * hours;
  if (s.thirst >= 90) dh -= 5 * hours;
  if (s.hunger <= 50 && s.thirst <= 50 && !s.sick) dh += (s.asleep ? 2 : 3) * hours;
  s.health = clamp(s.health + dh, 0, 100);

  if (s.health <= 0 && s.alive) {
    s.alive = false;
    s.diedAt = now;
    events.push({ type: "dead" });
  }

  // 进化阶段变化（死了就不再进化）
  if (s.alive) {
    const st = stageOf(s, now);
    if (st !== s.stageNotified && st !== "baby") {
      s.stageNotified = st;
      events.push({ type: "stage", stage: st });
    }
  }
  return events;
}

export function ageDays(s: PetState, now: number): number {
  const end = s.alive ? now : (s.diedAt ?? now);
  return Math.max(0, (end - s.born) / 3.6e6);
}

/** 不改状态，只看。 */
export function stageOf(s: PetState, now: number): Stage {
  const d = ageDays(s, now);
  if (d < STAGE_DAYS.child) return "baby";
  if (d < STAGE_DAYS.teen) return "child";
  if (d < STAGE_DAYS.adult) return "teen";
  if (d < STAGE_DAYS.elder) return "adult";
  return "elder";
}

export function moodOf(s: PetState, cheering: boolean): "dead" | "sleep" | "sick" | "happy" | "sad" | "normal" {
  if (!s.alive) return "dead";
  if (s.asleep) return "sleep";
  if (s.sick) return "sick";
  if (cheering) return "happy";
  if (s.happy < 30 || s.hunger > 75 || s.thirst > 75) return "sad";
  return "normal";
}

/** 起死回生：恢复同一只宠物，不清空好感度与代数 */
export function revive(s: PetState, now: number) {
  s.alive = true;
  s.diedAt = null;
  s.health = 45;
  s.hunger = 35;
  s.thirst = 35;
  s.happy = 45;
  s.bond = Math.max(15, s.bond - 15);
  s.sick = false;
  s.sickSince = null;
  s.sickNotified = false;
  s.asleep = false;
  s.manualWake = false;
  s.poop = 0;
  s.reviveCount += 1;
  s.lastTick = now;
  s.lastPoop = now;
  s.lastPlayAt = now;
  noteInteraction(s, now);
}

export type Rps = "rock" | "scissors" | "paper";
export const RPS_NAMES: Record<Rps, string> = { rock: "石头", scissors: "剪刀", paper: "布" };
/** 猜拳小游戏：返回宠物出的拳、结果、加的好感度 */
export function playRps(s: PetState, mine: Rps): { pet: Rps; result: "win" | "tie" | "lose"; gain: number } {
  const all: Rps[] = ["rock", "scissors", "paper"];
  const pet = all[Math.floor(Math.random() * 3)];
  const result: "win" | "tie" | "lose" =
    mine === pet ? "tie" :
    (mine === "rock" && pet === "scissors") || (mine === "scissors" && pet === "paper") || (mine === "paper" && pet === "rock") ? "win" : "lose";
  const gain = result === "win" ? 10 : result === "tie" ? 4 : 2;
  s.bond = clamp(s.bond + gain, 0, 100);
  s.happy = clamp(s.happy + (result === "win" ? 12 : 6), 0, 100);
  s.gamePlays += 1;
  if (result === "win") s.gameWins += 1;
  noteInteraction(s, Date.now());
  return { pet, result, gain };
}

/** 好感等级 */
export function bondLevel(bond: number): string {
  if (bond >= 85) return "形影不离";
  if (bond >= 65) return "亲密";
  if (bond >= 40) return "友好";
  if (bond >= 20) return "熟悉";
  return "陌生";
}
