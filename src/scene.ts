// 生活化像素场景：天空昼夜、草地花草、宠物专属道具、随机漫步、交互动画。
import { traitOf, type PetState, type Species } from "./game";
import { BASE_COLORS, SPECIES_COLORS, SPRITES, type Sprite } from "./sprites";

export const SCENE_W = 160;
export const SCENE_H = 152;
/** 地平线（远景与陆地的分界） */
export const GROUND_Y = 92;
/** 屏幕底部交互栏起始位置：陆地可活动区为 GROUND_Y ~ DOCK_TOP */
export const DOCK_TOP = 128;
export const LAND_TOP = GROUND_Y + 2;
export const LAND_BOTTOM = DOCK_TOP - 3;

export type AnimKind = "eat" | "drink" | "shot" | "play" | "clean" | "pet" | "sleep" | "wake" | "none";
export interface Anim { kind: AnimKind; start: number; dur: number; color: string; }
export interface Actor {
  x: number;
  /** 脚底所在的 scene y，陆地范围内可上下移动 */
  y: number;
  dir: 1 | -1;
  state: "idle" | "walk" | "run";
  until: number;
  targetX: number;
  targetY: number;
  step: number;
}
export interface SceneOpts {
  now: number;
  pet: PetState | null;
  mode: string;
  actor: Actor;
  anim: Anim;
  chooseIdx: number;
  speciesOrder: Species[];
  hour: number;
  cheerUntil: number;
}

type Ctx = CanvasRenderingContext2D;
const rect = (c: Ctx, x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const ell = (c: Ctx, x: number, y: number, rx: number, ry: number, col: string) => {
  c.fillStyle = col; c.beginPath(); c.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, Math.PI * 2); c.fill();
};

// ---------- 昼夜 ----------
type Sky = { top: string; bottom: string; cloud: string; ground: string; grass: string; grass2: string; dark: boolean };
const SKY_DAY: Sky = { top: "#a9d8ec", bottom: "#d7edf5", cloud: "#ffffff", ground: "#7fb85a", grass: "#5d9b42", grass2: "#9ed073", dark: false };
const SKY_DUSK: Sky = { top: "#e8895a", bottom: "#f7cf8a", cloud: "#ffe6c4", ground: "#6f9e50", grass: "#537f3a", grass2: "#8bbd63", dark: false };
const SKY_NIGHT: Sky = { top: "#263a63", bottom: "#4a5d86", cloud: "#7d8db0", ground: "#4a6b48", grass: "#365138", grass2: "#5f8257", dark: true };
function skyFor(hour: number): Sky {
  if (hour >= 6 && hour < 16) return SKY_DAY;
  if (hour >= 16 && hour < 19) return SKY_DUSK;
  if (hour >= 19 || hour < 5) return SKY_NIGHT;
  return SKY_DUSK; // 5~6 黎明
}

// ---------- 天空 / 天体 ----------
function drawSky(c: Ctx, now: number, sky: Sky, hour: number) {
  rect(c, 0, 0, SCENE_W, GROUND_Y, sky.top);
  rect(c, 0, GROUND_Y - 14, SCENE_W, 14, sky.bottom);
  if (sky.dark) {
    for (let i = 0; i < 24; i++) {
      const sx = (i * 47 + 13) % SCENE_W;
      const sy = (i * 29 + 7) % (GROUND_Y - 30);
      const tw = (Math.floor(now / 500) + i) % 3 === 0 ? 2 : 1;
      rect(c, sx, sy, tw, tw, "#fdfbe8");
    }
    const mx = Math.round(20 + (hour - 20) * 5);
    ell(c, mx, 20, 9, 9, "#fff6cf");
    ell(c, mx + 4, 17, 7, 7, sky.top); // 月牙
    ell(c, mx - 2, 22, 2, 2, "#e6dcae");
  } else {
    const t = Math.max(0, Math.min(1, (hour - 6) / 13));
    const sx = Math.round(18 + t * (SCENE_W - 36));
    const sy = Math.round(26 - Math.sin(t * Math.PI) * 10);
    const sun = hour >= 16 ? "#ff8a3d" : "#ffd94a";
    ell(c, sx, sy, 13, 13, hour >= 16 ? "#ffb26b" : "#fff0a8");
    ell(c, sx, sy, 9, 9, sun);
    const drift = Math.floor(now / 90) % (SCENE_W + 40);
    for (let k = 0; k < 2; k++) {
      const cx = ((drift + k * 82) % (SCENE_W + 50)) - 25;
      const cy = 18 + k * 16;
      ell(c, cx, cy, 11, 5, sky.cloud);
      ell(c, cx + 8, cy - 3, 8, 6, sky.cloud);
      ell(c, cx + 16, cy, 9, 5, sky.cloud);
    }
  }
}

// ---------- 地面 / 草 / 花 ----------
function drawGround(c: Ctx, now: number, sky: Sky) {
  rect(c, 0, GROUND_Y, SCENE_W, SCENE_H - GROUND_Y, sky.ground);
  rect(c, 0, GROUND_Y, SCENE_W, 3, "#6b4f34"); // 土层线
  // 草叶（固定分布 + 轻微摆动）
  for (let i = 0; i < 32; i++) {
    const gx = (i * 19 + 5) % SCENE_W;
    const gy = GROUND_Y + 6 + (i % 6) * 7;
    const sway = Math.floor(now / 700 + i) % 2;
    rect(c, gx, gy, 2, 5, sky.grass);
    rect(c, gx + sway, gy - 2, 2, 3, sky.grass2);
  }
  // 小花（白天开花，夜里收拢）
  const flowers: [number, number, string][] = [
    [12, GROUND_Y + 20, "#e8607a"], [40, GROUND_Y + 32, "#ffd94a"],
    [96, GROUND_Y + 18, "#ffffff"], [140, GROUND_Y + 30, "#c07ad8"],
    [70, GROUND_Y + 24, "#e8607a"], [122, GROUND_Y + 14, "#ffffff"],
  ];
  for (const [fx, fy, col] of flowers) {
    rect(c, fx, fy, 1, 6, sky.grass);
    if (!sky.dark) {
      rect(c, fx - 2, fy - 2, 5, 4, col);
      rect(c, fx - 1, fy - 3, 3, 6, col);
      rect(c, fx, fy - 1, 1, 1, "#ffd94a");
    }
  }
}

// ---------- 宠物专属道具 ----------
function drawProps(c: Ctx, species: Species | null, now: number) {
  if (!species) return;
  c.save();
  c.translate(0, GROUND_Y - 80); // 道具原来按 GROUND_Y=80 布局，整体下移
  if (species === "dog") {
    rect(c, 8, 62, 30, 18, "#8a5a34");
    rect(c, 6, 58, 34, 6, "#6b4426");
    ell(c, 23, 74, 9, 7, "#3a2a1a");
    rect(c, 10, 64, 4, 14, "#a2713f");
    rect(c, 32, 64, 4, 14, "#a2713f");
    ell(c, 138, 78, 11, 4, "#5b9bd5");
    rect(c, 128, 74, 20, 5, "#4a86bd");
    ell(c, 138, 74, 9, 3, "#8ec5e8");
    rect(c, 96, 92, 12, 3, "#f0ead6");
    ell(c, 95, 91, 3, 3, "#f0ead6"); ell(c, 95, 95, 3, 3, "#f0ead6");
    ell(c, 109, 91, 3, 3, "#f0ead6"); ell(c, 109, 95, 3, 3, "#f0ead6");
  } else if (species === "cat") {
    ell(c, 20, 76, 16, 6, "#e88ba0");
    ell(c, 20, 75, 13, 4, "#f4b3c2");
    ell(c, 138, 86, 7, 7, "#d4584a");
    rect(c, 134, 84, 8, 1, "#a8382c"); rect(c, 135, 88, 7, 1, "#a8382c");
    rect(c, 92, 94, 9, 3, "#9fb8c4");
    ell(c, 101, 94, 3, 4, "#9fb8c4"); rect(c, 91, 92, 3, 5, "#9fb8c4");
  } else if (species === "rabbit") {
    ell(c, 18, 74, 15, 9, "#6b8f4a");
    ell(c, 18, 76, 8, 6, "#2f3a24");
    rect(c, 134, 84, 5, 10, "#e8973a");
    rect(c, 133, 82, 3, 4, "#5d9b42"); rect(c, 137, 82, 3, 4, "#5d9b42");
    rect(c, 135, 87, 1, 2, "#c26a1a"); rect(c, 136, 91, 1, 2, "#c26a1a");
  } else if (species === "penguin") {
    ell(c, 20, 74, 16, 13, "#dcecf2");
    ell(c, 20, 76, 7, 6, "#5a7a9a");
    rect(c, 16, 72, 2, 6, "#bcd6e2"); rect(c, 24, 72, 2, 6, "#bcd6e2");
    rect(c, 128, 82, 12, 10, "#bcd6e2");
    rect(c, 130, 80, 8, 4, "#dcecf2");
    rect(c, 92, 94, 9, 3, "#9fb8c4"); ell(c, 101, 94, 3, 4, "#9fb8c4");
  } else if (species === "dino") {
    const vx = 132;
    rect(c, vx - 12, 62, 24, 18, "#6b6b63");
    rect(c, vx - 5, 56, 10, 8, "#6b6b63");
    ell(c, vx, 56, 5, 3, "#d4584a");
    const lava = Math.floor(now / 300) % 2;
    rect(c, vx - 1, 50 - lava, 2, 6, "#ff8a3d");
    for (const fx of [12, 26]) {
      rect(c, fx, 68, 2, 12, "#5b8a47");
      rect(c, fx - 5, 70, 5, 2, "#83b96d"); rect(c, fx + 2, 73, 5, 2, "#83b96d");
      rect(c, fx - 4, 76, 4, 2, "#83b96d"); rect(c, fx + 2, 79, 4, 2, "#83b96d");
    }
    ell(c, 96, 90, 5, 6, "#f0ead6");
    rect(c, 94, 88, 2, 2, "#d8cfb8"); rect(c, 97, 91, 2, 2, "#d8cfb8");
  }
  c.restore();
}

// ---------- 精灵绘制（复用 sprites 网格） ----------
function resolveColor(ch: string, species: string | null): string {
  const base: Record<string, string> = { ...BASE_COLORS };
  if (species && SPECIES_COLORS[species]) {
    base.c = SPECIES_COLORS[species].c; base.d = SPECIES_COLORS[species].d; base.l = SPECIES_COLORS[species].l;
  }
  return base[ch] ?? "#ff00ff";
}
function drawGrid(c: Ctx, grid: string[], x: number, y: number, species: string | null, scale: number) {
  for (let r = 0; r < grid.length; r++) for (let col = 0; col < grid[r].length; col++) {
    const ch = grid[r][col];
    if (ch !== ".") rect(c, x + col * scale, y + r * scale, scale, scale, resolveColor(ch, species));
  }
}
type Mood = "dead" | "sleep" | "sick" | "happy" | "sad" | "normal";
function drawFace(c: Ctx, sprite: Sprite, dx: number, dy: number, mood: Mood, species: string | null, scale: number) {
  const dark = resolveColor("k", species);
  if (sprite.eyes) for (const [ex, ey] of sprite.eyes) {
    const x = ex * scale + dx, y = ey * scale + dy;
    if (mood === "dead") { rect(c, x, y, scale, scale, dark); rect(c, x + scale, y + scale, scale, scale, dark); }
    else if (mood === "sleep" || mood === "sick") rect(c, x, y + scale, scale * 2, scale, dark);
    else if (mood === "happy") { rect(c, x, y + scale, scale, scale, dark); rect(c, x + scale, y, scale, scale, dark); }
    else { rect(c, x, y, scale * 2, scale * 2, dark); rect(c, x, y, scale, scale, resolveColor("w", species)); }
    if (mood === "sad") rect(c, x + scale / 2, y + 3 * scale, scale, scale, "#5b9bd5");
  }
  if (sprite.mouth) {
    const mx = sprite.mouth[0] * scale + dx, my = sprite.mouth[1] * scale + dy;
    if (mood === "happy") { rect(c, mx - scale, my, scale, scale, dark); rect(c, mx + scale * 2, my, scale, scale, dark); rect(c, mx, my + scale, scale * 2, scale, dark); }
    else if (mood === "sad") { rect(c, mx - scale, my + scale, scale, scale, dark); rect(c, mx + scale * 2, my + scale, scale, scale, dark); rect(c, mx, my, scale * 2, scale, dark); }
    else if (mood === "normal" || (mood === "sick" && Math.floor(Date.now() / 500) % 2 === 0)) rect(c, mx, my, scale * 2, scale, dark);
  }
}
function drawSprite(c: Ctx, name: string, x: number, y: number, mood: Mood, species: string | null, scale: number, elder: boolean) {
  const sprite = SPRITES[name];
  if (!sprite) return;
  drawGrid(c, sprite.grid, x, y, species, scale);
  if (mood !== "dead" || name === "ghost") drawFace(c, sprite, x, y, name === "ghost" ? "dead" : mood, species, scale);
  if (elder) {
    const g = resolveColor("g", species);
    for (let i = 0; i < 2; i++) {
      const ex = (sprite.eyes?.[i][0] ?? 8) * scale + x, ey = (sprite.eyes?.[i][1] ?? 8) * scale + y;
      rect(c, ex - scale, ey - scale, scale * 3, scale, g);
    }
    const mx = (sprite.mouth?.[0] ?? 15) * scale + x, my = (sprite.mouth?.[1] ?? 21) * scale + y;
    rect(c, mx - scale * 3, my, scale * 2, scale, g); rect(c, mx + scale * 3, my, scale * 2, scale, g);
  }
}

function moodOf(pet: PetState, cheering: boolean): Mood {
  if (!pet.alive) return "dead";
  if (pet.asleep) return "sleep";
  if (pet.sick) return "sick";
  if (cheering) return "happy";
  if (pet.happy < 30 || pet.hunger > 75 || pet.thirst > 75) return "sad";
  return "normal";
}

// ---------- 物种专属移动动作 ----------
function gaitMotion(species: Species, now: number, moving: boolean, run: boolean) {
  if (!moving) return { dx: 0, dy: 0, phase: 0 };
  const interval = run ? 110 : 190;
  const t = now / interval;
  const phase = Math.floor(t) % 2;
  switch (traitOf(species).gait) {
    case "hop": return { dx: 0, dy: -Math.abs(Math.sin(t * Math.PI)) * 7, phase };
    case "waddle": return { dx: Math.sin(t * Math.PI) * 2, dy: 0, phase };
    case "strut": return { dx: 0, dy: phase ? -1 : 0, phase };
    case "stomp": return { dx: 0, dy: phase ? -2 : 0, phase };
    case "run": return { dx: 0, dy: phase ? -2 : 0, phase };
  }
}
function drawGait(c: Ctx, species: Species, px0: number, footY: number, scale: number, phase: number) {
  const leg = resolveColor("k", species);
  switch (traitOf(species).gait) {
    case "run": // 小狗四条腿交替跑
      rect(c, px0 + (phase ? 8 : 9) * scale, footY - 3, 4 * scale, 5, leg);
      rect(c, px0 + (phase ? 13 : 12) * scale, footY - 3, 4 * scale, 5, leg);
      rect(c, px0 + (phase ? 20 : 19) * scale, footY - 3, 4 * scale, 5, leg);
      rect(c, px0 + (phase ? 25 : 24) * scale, footY - 3, 4 * scale, 5, leg);
      break;
    case "hop": // 兔子后腿蹬地
      rect(c, px0 + 10 * scale, footY - 2, 5 * scale, 3, leg);
      rect(c, px0 + (phase ? 19 : 17) * scale, footY - 2, 6 * scale, 3, leg);
      break;
    case "waddle": // 企鹅橙色脚掌左右摇摆
      rect(c, px0 + (phase ? 9 : 12) * scale, footY - 2, 6 * scale, 3, "#e8973a");
      rect(c, px0 + (phase ? 19 : 16) * scale, footY - 2, 6 * scale, 3, "#e8973a");
      break;
    case "strut": // 猫轻巧踱步
      rect(c, px0 + (phase ? 10 : 12) * scale, footY - 3, 4 * scale, 4, leg);
      rect(c, px0 + (phase ? 19 : 17) * scale, footY - 3, 4 * scale, 4, leg);
      break;
    case "stomp": // 恐龙沉重踏步
      rect(c, px0 + (phase ? 9 : 11) * scale, footY - 4, 6 * scale, 6, leg);
      rect(c, px0 + (phase ? 21 : 19) * scale, footY - 4, 6 * scale, 6, leg);
      break;
  }
}

// ---------- 交互动画 ----------
function drawAnim(c: Ctx, o: SceneOpts, petX: number, petY: number, scale: number) {
  const a = o.anim;
  if (a.kind === "none") return;
  const p = Math.min(1, (o.now - a.start) / a.dur);
  const mouthX = petX + 15 * scale, mouthY = petY + 20 * scale;
  if (a.kind === "eat" || a.kind === "drink") {
    const fx = petX + 34 * scale * (1 - p);
    const fy = mouthY - 6;
    if (p < 0.8) {
      rect(c, fx, fy, 7, 7, a.color);
      rect(c, fx + 1, fy + 1, 5, 2, "#ffffff");
    }
    if (p > 0.5 && p < 0.95) rect(c, mouthX + ((Math.floor(o.now / 120) % 3) - 1) * 3, mouthY - 4, 2, 2, a.color);
    if (p > 0.7) heart(c, mouthX + 6, mouthY - 12 - (p - 0.7) * 20, "#e8607a");
  } else if (a.kind === "shot") {
    const sx = petX + 40 * scale * (1 - p);
    const sy = mouthY + 6;
    rect(c, sx, sy, 14, 4, "#edf2f4");
    rect(c, sx + 14, sy + 1, 6, 2, a.color);
    rect(c, sx - 3, sy + 1, 3, 2, "#8a94a0");
    if (p > 0.55 && p < 0.7) ell(c, mouthX + 2, sy + 2, 10, 10, "rgba(255,255,255,.55)");
    if (p > 0.7) heart(c, mouthX + 6, mouthY - 12 - (p - 0.7) * 20, "#e8607a");
  } else if (a.kind === "play") {
    const bx = petX + 8 + (p < 0.5 ? p * 40 : (1 - p) * 40);
    const by = GROUND_Y + 8 - Math.sin(p * Math.PI * 2) * 12;
    ell(c, bx, by, 6, 6, a.color);
    rect(c, bx - 2, by - 5, 4, 10, "#ffffff");
    rect(c, bx - 5, by - 2, 10, 4, "#ffffff");
  } else if (a.kind === "clean") {
    const sw = (p * 30) % 20;
    rect(c, petX + 30 - sw, GROUND_Y + 4, 3, 12, "#d5a25c");
    rect(c, petX + 28 - sw, GROUND_Y + 14, 7, 4, "#8a5a34");
    if (p > 0.3) star(c, petX + 22, GROUND_Y - 4, "#ffd94a");
  } else if (a.kind === "pet") {
    heart(c, mouthX + ((Math.floor(o.now / 200) % 3) - 1) * 4, mouthY - 10 - p * 22, "#e8607a");
  } else if (a.kind === "sleep" || a.kind === "wake") {
    if (a.kind === "sleep") for (let i = 0; i < 2; i++) {
      const zy = petY - 4 - p * 20 - i * 8;
      rect(c, mouthX + i * 5, zy, 6, 2, "#8fa0c0");
      rect(c, mouthX + i * 5 + 4, zy - 2, 2, 2, "#8fa0c0");
      rect(c, mouthX + i * 5 + 2, zy - 4, 2, 2, "#8fa0c0");
    }
  }
}
function heart(c: Ctx, x: number, y: number, col: string) {
  rect(c, x - 3, y - 3, 3, 3, col); rect(c, x + 1, y - 3, 3, 3, col);
  rect(c, x - 4, y, 9, 3, col); rect(c, x - 2, y + 3, 5, 2, col); rect(c, x - 1, y + 5, 3, 1, col);
}
function star(c: Ctx, x: number, y: number, col: string) {
  rect(c, x - 1, y - 4, 2, 8, col); rect(c, x - 4, y - 1, 8, 2, col);
  rect(c, x - 3, y - 3, 2, 2, col); rect(c, x + 2, y + 2, 2, 2, col); rect(c, x + 2, y - 3, 2, 2, col); rect(c, x - 3, y + 2, 2, 2, col);
}

// ---------- 主绘制 ----------
export function drawScene(c: Ctx, o: SceneOpts) {
  const sky = skyFor(o.hour);
  drawSky(c, o.now, sky, o.hour);
  drawGround(c, o.now, sky);
  drawProps(c, o.pet?.species ?? null, o.now);

  const cx = Math.round((SCENE_W - 64) / 2);
  const cy = 36;
  const bob = Math.floor(o.now / 600) % 2;

  if (o.mode === "hatch") {
    const wob = Math.floor(o.now / 420) % 2;
    drawGrid(c, SPRITES.egg.grid, cx + wob, cy + 8, null, 2);
    return;
  }
  if (o.mode === "dead") {
    const float = Math.floor(o.now / 800) % 2;
    drawSprite(c, "ghost", cx, cy - float, "dead", o.pet?.species ?? null, 2, false);
    return;
  }
  if (o.mode === "choose") {
    const sp = o.speciesOrder[o.chooseIdx];
    drawSprite(c, sp, cx, cy, "normal", sp, 2, false);
    return;
  }
  const pet = o.pet;
  if (!pet || !pet.species) return;

  const stage = petStage(pet, o.now);
  const scale = stage === "baby" ? 1.5 : stage === "child" ? 1.6 : stage === "teen" ? 1.8 : 2;
  const spriteName = stage === "baby" ? `${pet.species}_baby` : pet.species;
  const cheer = o.now < o.cheerUntil || o.anim.kind === "pet" || (o.anim.kind === "eat" && o.now - o.anim.start < o.anim.dur);
  const mood = moodOf(pet, cheer);
  const actor = o.actor;
  const moving = actor.state !== "idle" && !pet.asleep;
  const motion = moving ? gaitMotion(pet.species, o.now, true, actor.state === "run") : { dx: 0, dy: 0, phase: 0 };
  const footY = actor.y;
  const spriteH = 32 * scale;
  const px0 = Math.round(actor.x - 16 * scale + motion.dx);
  const py0 = Math.round(footY - spriteH + 4 + motion.dy + (actor.state === "idle" ? 0 : bob));

  // 物种专属腿部动作（画在精灵下方）
  if (moving) drawGait(c, pet.species, px0, footY, scale, motion.phase);
  // 影子
  ell(c, actor.x, footY + 2, 13, 3, "rgba(0,0,0,.16)");
  drawSprite(c, spriteName, px0, py0, mood, pet.species, scale, stage === "elder");

  // 便便（固定在地面上方，分布在宠物两侧空白区）
  if (!pet.asleep && pet.poop > 0) {
    const poses: [number, number][] = [[6, GROUND_Y - 2], [SCENE_W - 14, GROUND_Y - 2], [SCENE_W / 2 - 6, GROUND_Y - 2]];
    for (let i = 0; i < Math.min(pet.poop, 3); i++) drawGrid(c, SPRITES.poop.grid, poses[i][0], poses[i][1] - 24, null, 0.8);
  }

  drawAnim(c, o, px0, py0, scale);
}

function petStage(pet: PetState, now: number): string {
  const d = Math.max(0, (now - pet.born) / 3.6e6);
  if (d < 1) return "baby";
  if (d < 3) return "child";
  if (d < 7) return "teen";
  if (d < 21) return "adult";
  return "elder";
}

// ---------- 漫步状态机（外部每帧调用） ----------
export function stepActor(a: Actor, now: number, pet: PetState, enabled: boolean) {
  if (!pet || !pet.species || !pet.alive || pet.asleep || !enabled) { a.state = "idle"; return; }
  const trait = traitOf(pet.species);
  const arrived = Math.abs(a.x - a.targetX) < 2 && Math.abs(a.y - a.targetY) < 2;
  if (a.state === "idle" || arrived || now > a.until) {
    if (a.state !== "idle" && !arrived && now <= a.until) return; // 仍有未完成的点击目标
    const r = Math.random();
    const idleP = Math.max(0.12, Math.min(0.6, 0.35 / trait.moveFreq));
    const runP = Math.max(0.05, Math.min(0.35, 0.12 * trait.moveFreq));
    if (r < idleP) {
      a.state = "idle";
      a.until = now + (1200 + Math.random() * 2200) / trait.moveFreq;
      a.targetX = a.x; a.targetY = a.y;
    } else {
      a.state = r > 1 - runP ? "run" : "walk";
      a.targetX = 22 + Math.random() * (SCENE_W - 44);
      a.targetY = LAND_TOP + Math.random() * (LAND_BOTTOM - LAND_TOP);
      a.dir = a.targetX >= a.x ? 1 : -1;
      a.until = now + 15000;
    }
  }
  if (a.state !== "idle") {
    const spd = (a.state === "run" ? 0.22 : 0.11) * trait.speed;
    const dx = a.targetX - a.x;
    const dy = a.targetY - a.y;
    if (Math.abs(dx) < 2 && Math.abs(dy) < 2) {
      a.state = "idle";
      a.until = now + (1000 + Math.random() * 2000) / trait.moveFreq;
    } else {
      const len = Math.hypot(dx, dy) || 1;
      const stepX = (dx / len) * spd;
      a.x = Math.max(22, Math.min(SCENE_W - 22, a.x + stepX));
      a.y = Math.max(LAND_TOP, Math.min(LAND_BOTTOM, a.y + (dy / len) * spd * 0.6));
      a.dir = stepX >= 0 ? 1 : -1;
      a.step++;
    }
  }
}

/** 点击陆地：设置移动目标 */
export function moveActorTo(a: Actor, x: number, y: number, now: number) {
  a.targetX = Math.max(22, Math.min(SCENE_W - 22, x));
  a.targetY = Math.max(LAND_TOP, Math.min(LAND_BOTTOM, y));
  a.state = "walk";
  a.dir = a.targetX >= a.x ? 1 : -1;
  a.until = now + 15000;
}
