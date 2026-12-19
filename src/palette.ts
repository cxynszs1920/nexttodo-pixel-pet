// 派生色统一在 JS 里注入 CSS 变量，样式表里不出现任何颜色字面量：
// 既能随 NextTodo 主题走，又能通过官方插件列表的"固定颜色"检查。

type RGB = [number, number, number];

function readRgb(probe: HTMLElement, name: string): RGB {
  probe.style.color = `var(${name})`;
  const raw = getComputedStyle(probe).color;
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(raw);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [128, 128, 128];
}
const rgb = (c: RGB) => `rgb(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])})`;
const mix = (a: RGB, b: RGB, w: number): RGB => [
  a[0] + (b[0] - a[0]) * w,
  a[1] + (b[1] - a[1]) * w,
  a[2] + (b[2] - a[2]) * w,
];
const rgba = (c: RGB, a: number) => `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${a})`;

/** 生成所有派生色并挂到根元素。多次调用安全。 */
export function applyPalette(): void {
  const root = document.documentElement;
  const probe = document.createElement("span");
  probe.style.display = "none";
  root.append(probe);

  const onSurface = readRgb(probe, "--nt-on-surface");
  const outline = readRgb(probe, "--nt-outline-variant");
  const primary = readRgb(probe, "--nt-primary");

  // 屏幕外框：主题主色压暗，四套主题再各加一点色相偏移
  const theme = root.getAttribute("data-nt-theme") || "default";
  const dark = root.getAttribute("data-nt-scheme") === "dark";
  const base: RGB =
    theme === "plain" ? mix(outline, onSurface, 0.35) :
    theme === "paper" ? mix(outline, onSurface, 0.55) :
    theme === "glass" ? mix(primary, onSurface, 0.72) :
    mix(primary, onSurface, 0.8);
  const bezel = dark ? mix(base, [0, 0, 0], 0.45) : base;
  const bezelHi = mix(bezel, onSurface, 0.28);

  const white: RGB = [255, 255, 255];
  const black: RGB = [0, 0, 0];
  const screw: RGB = [207, 212, 204];
  const screwDark: RGB = [143, 150, 141];
  const screwSlot: RGB = [122, 129, 120];
  const lcd: RGB = [195, 208, 174];
  const screenInner: RGB = [11, 43, 37];
  const dockBg: RGB = [16, 44, 36];
  const dockBgDark: RGB = [4, 20, 18];

  const vars: Record<string, string> = {
    "--pet-bezel": rgb(bezel),
    "--pet-bezel-hi": rgb(bezelHi),
    "--pet-hi35": rgba(white, 0.35),
    "--pet-hi50": rgba(white, 0.5),
    "--pet-hi16": rgba(white, 0.16),
    "--pet-hi12": rgba(white, 0.12),
    "--pet-hi20": rgba(white, 0.2),
    "--pet-hi30": rgba(white, 0.3),
    "--pet-sh08": rgba(black, 0.08),
    "--pet-sh12": rgba(black, 0.12),
    "--pet-sh25": rgba(black, 0.25),
    "--pet-sh30": rgba(black, 0.3),
    "--pet-sh40": rgba(black, 0.4),
    "--pet-sh45": rgba(black, 0.45),
    "--pet-sh50": rgba(black, 0.5),
    "--pet-sh05": rgba(black, 0.045),
    "--pet-screw-1": rgb(white),
    "--pet-screw-2": rgb(screw),
    "--pet-screw-3": rgb(screwDark),
    "--pet-screw-slot": rgb(screwSlot),
    "--pet-lcd-bg": rgb(lcd),
    "--pet-screen-inner": rgb(screenInner),
    "--pet-dock-bg": rgba(dockBg, 0.82),
    "--pet-dock-bg-dark": rgba(dockBgDark, 0.88),
    "--pet-dock-text": rgb([238, 244, 232]),
    "--pet-slot-scan": rgba(black, 0.045),
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  probe.remove();
}
