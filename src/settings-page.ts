// 插件设置页：样式对齐 NextTodo 原生设置（分组标题 + 圆角卡片行 + 卡片外说明）。
// 开关用原生 <nt-switch>，独立预览时降级为固定尺寸开关，避免被压变形。
import "./settings-page.css";
import { applyPalette } from "./palette";
import { loadSettings, saveSettings } from "./settings-data";
import type { Settings } from "./game";

applyPalette();

const root = document.querySelector<HTMLDivElement>("#settings")!;

type SwitchEl = HTMLElement & { checked: boolean };

/** 造一个开关：原生组件优先，未注册时降级；两者都固定比例，不变形 */
function makeSwitch(on: boolean, key: keyof Settings): HTMLElement {
  const persist = (next: boolean) => void (async () => {
    const cur = await loadSettings();
    cur[key] = next;
    await saveSettings(cur);
  })();

  if (customElements.get("nt-switch")) {
    const el = document.createElement("nt-switch") as SwitchEl;
    el.checked = on;
    el.setAttribute("checked", String(on));
    el.addEventListener("change", (e) => {
      const detail = (e as CustomEvent).detail;
      let next: boolean;
      if (typeof detail === "boolean") next = detail;
      else if (detail && typeof detail === "object" && typeof (detail as { checked?: unknown }).checked === "boolean")
        next = (detail as { checked: boolean }).checked;
      else next = !el.checked;
      el.checked = next;
      el.setAttribute("checked", String(next));
      persist(next);
    });
    return el;
  }

  const el = document.createElement("button");
  el.type = "button";
  el.className = "switch" + (on ? " on" : "");
  el.setAttribute("role", "switch");
  el.setAttribute("aria-checked", String(on));
  const knob = document.createElement("span");
  knob.className = "knob";
  el.append(knob);
  el.addEventListener("click", () => {
    const next = !el.classList.contains("on");
    el.classList.toggle("on", next);
    el.setAttribute("aria-checked", String(next));
    persist(next);
  });
  return el;
}

/** 一张开关卡片：圆角卡片内只有 label + 开关 */
function card(label: string, on: boolean, key: keyof Settings): HTMLElement {
  const box = document.createElement("div");
  box.className = "card";
  const row = document.createElement("div");
  row.className = "row";
  const t = document.createElement("span");
  t.className = "label";
  t.textContent = label;
  row.append(t, makeSwitch(on, key));
  box.append(row);
  return box;
}

/** 卡片外下方的说明文字 */
function desc(text: string): HTMLElement {
  const p = document.createElement("p");
  p.className = "desc";
  p.textContent = text;
  return p;
}

function section(text: string): HTMLElement {
  const h = document.createElement("div");
  h.className = "section";
  h.textContent = text;
  return h;
}

async function render() {
  const s = await loadSettings();
  root.replaceChildren();

  // "在接下来顶部显示"由 NextTodo 面板自带开关控制，这里只放我们的消息提醒开关
  root.append(
    card("消息弹窗提醒", s.remind, "remind"),
    desc("进化、想玩、饿了、渴了、生病、起床睡觉或快撑不住时弹窗提醒；默认开启。"),
    section("关于"),
    desc("提醒需设备支持弹窗。开启后宠物需要照顾时会自动弹窗；关掉后不会再发。"),
  );
}

void render();
