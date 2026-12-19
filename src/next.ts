// "接下来"列表上方的面板：开关打开时显示宠物各项状态（一行纯百分比）
import "./next.css";
import { applyPalette } from "./palette";
import { SPECIES_NAMES, STAGE_NAMES, bondLevel, hourlyRates, stageOf, type PetState } from "./game";
import { loadSettings } from "./settings-data";

applyPalette();

const KEY = "pet";
const root = document.querySelector<HTMLDivElement>("#next")!;

const palette = {
  ok: "var(--nt-success)",
  warn: "var(--nt-warn)",
  bad: "var(--nt-error)",
};
function colorFor(v: number, higherIsBetter: boolean): string {
  const good = higherIsBetter ? v : 100 - v;
  return good >= 60 ? palette.ok : good >= 30 ? palette.warn : palette.bad;
}
function esc(s: string): string {
  const map: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return s.replace(/[&<>"']/g, (c) => map[c] ?? c);
}

async function render() {
  const settings = await loadSettings();
  // 面板是否显示由 NextTodo 自带的"在接下来顶部显示"开关控制，这里不再重复判断
  if (!settings.enabled) {
    root.innerHTML = "";
    root.hidden = true;
    return;
  }
  const raw = (await nt.storage.get(KEY)) as unknown as PetState | undefined;
  if (!raw || !raw.species) { root.hidden = true; return; }
  const pet = raw;
  const now = Date.now();
  // 只预览，不写回：按物种习性与睡/醒速率算当前状态
  const hours = Math.max(0, (now - pet.lastTick) / 3.6e6);
  const snap: PetState = { ...pet };
  if (pet.alive && hours > 0) {
    const r = hourlyRates(pet.species, pet.asleep);
    snap.hunger = Math.min(100, snap.hunger + r.hunger * hours);
    snap.thirst = Math.min(100, snap.thirst + r.thirst * hours);
    snap.happy = Math.max(0, snap.happy - r.happy * hours);
    snap.bond = Math.max(0, snap.bond - r.bond * hours);
  }

  root.hidden = false;
  const stage = stageOf(snap, now);
  const status = !snap.alive ? "已离开" : snap.asleep ? "睡梦中" : snap.sick ? "生病了" : "状态不错";
  const statusColor = !snap.alive ? palette.bad : snap.sick ? palette.bad : snap.asleep ? "var(--nt-text-variant)" : palette.ok;

  // 一行：名字 + 种类·阶段·代数 + 状态 + 五项百分比
  const cell = (label: string, v: number, hib: boolean) =>
    `<span class="kv"><span class="k">${label}</span><b style="color:${colorFor(v, hib)}">${Math.round(v)}%</b></span>`;
  let html = `<span class="np">🐾 ${esc(snap.name)}</span>`;
  html += `<span class="meta">${SPECIES_NAMES[pet.species as NonNullable<typeof pet.species>]} · ${STAGE_NAMES[stage]} · 第${snap.generation}代</span>`;
  html += `<span class="stats">`;
  html += cell("健康", snap.health, true);
  html += cell("饱腹", 100 - snap.hunger, true);
  html += cell("解渴", 100 - snap.thirst, true);
  html += cell("心情", snap.happy, true);
  html += cell("好感", snap.bond, true);
  html += `</span>`;
  html += `<span class="status" style="color:${statusColor}">${status} · ${bondLevel(snap.bond)}</span>`;
  root.innerHTML = html;
}

void render();
nt.on("data", () => void render());
setInterval(() => void render(), 60_000);
