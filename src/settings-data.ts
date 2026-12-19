// 插件设置：存 nt.storage 的 settings 键。所有页面共用。界面只暴露"消息弹窗提醒"。
import { DEFAULT_SETTINGS, parseSettings, type Settings } from "./game";

export const SETTINGS_KEY = "settings";

export async function loadSettings(): Promise<Settings> {
  const raw = await nt.storage.get(SETTINGS_KEY);
  return parseSettings(raw);
}

export async function saveSettings(s: Settings): Promise<void> {
  await nt.storage.set(SETTINGS_KEY, s as unknown as NonNullable<import("@nexttodo/plugin").Json>);
}

export { DEFAULT_SETTINGS };
