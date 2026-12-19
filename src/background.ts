import type { Json } from "@nexttodo/plugin";
import {
  HUNGER_RATE, THIRST_RATE, STAGE_NAMES, WAKE_HOUR, SLEEP_HOUR, isSleepHour,
  noteInteraction, tick, type PetState, type TickEvent,
} from "./game";
import { loadSettings } from "./settings-data";

const KEY = "pet";
const asJson = (s: PetState) => s as unknown as NonNullable<Json>;

/** 提醒事件 kinds，用固定 id 便于后台重启后对照 */
type RemindKind = "sick" | "feed" | "drink" | "play" | "stage" | "dying" | "wake" | "sleep";
const ALL_IDS: RemindKind[] = ["sick", "feed", "drink", "play", "stage", "dying", "wake", "sleep"];

interface NotifyOpts {
  id: RemindKind;
  title: string;
  body: string;
  action?: { action: string; title: string };
}
async function popup(o: NotifyOpts) {
  if (!nt.context.can.notify) return;
  const n: import("@nexttodo/plugin").Notification = {
    id: o.id,
    at: Date.now(),
    title: o.title,
    body: o.body,
    card: true,
    window: false,
  };
  if (o.action && nt.context.can.notifyActions) n.actions = [o.action];
  await nt.notify.schedule(n);
}

async function clearAll() {
  if (!nt.context.can.notify) return;
  const list = await nt.notify.list();
  for (const n of list) {
    if (ALL_IDS.includes(n.id as RemindKind)) await nt.notify.cancel(n.id);
  }
}

/** 本地时区的下一个整点（用本地日期方法，不用 toISOString） */
function nextHourAt(now: number, hour: number): number {
  const d = new Date(now);
  d.setHours(hour, 0, 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime();
}

async function run() {
  const [raw, settings] = await Promise.all([
    nt.storage.get(KEY) as Promise<unknown>,
    loadSettings(),
  ]);
  const s = (await import("./game")).migrate(raw);
  if (!s) return;

  const now = Date.now();
  const events: TickEvent[] = settings.enabled ? tick(s, now) : [];
  let dirty = events.length > 0;

  // 总开关关闭或提醒关闭：取消所有提醒，只保留状态结算
  if (!settings.enabled || !settings.remind) {
    await clearAll();
    if (dirty) await nt.storage.set(KEY, asJson(s));
    return;
  }

  const canNotify = nt.context.can.notify;
  const alive = s.alive && s.species;

  // 1) 生病：立刻弹窗
  if (canNotify && alive && s.sick && !s.sickNotified) {
    await popup({ id: "sick", title: `${s.name}生病了！`, body: "它很难受，快打开电子宠物给它打一针。" });
    s.sickNotified = true; dirty = true;
  }
  if (s.sickNotified && !s.sick) {
    s.sickNotified = false; dirty = true;
    if (canNotify) await nt.notify.cancel("sick");
  }

  // 2) 快撑不住：健康危险
  if (canNotify && alive && s.health <= 22 && !s.sick) {
    await popup({ id: "dying", title: `${s.name}快撑不住了`, body: "健康度很低，快去照顾它，别让它离开你。", action: { action: "feed", title: "喂饭" } });
  } else if (canNotify) {
    const list = await nt.notify.list();
    if (list.some((n) => n.id === "dying")) await nt.notify.cancel("dying");
  }

  // 3) 饿了：预约到点提醒
  if (canNotify) {
    const list = await nt.notify.list();
    const feedAt = list.find((n) => n.id === "feed");
    const wantFeed = alive && !s.asleep && s.hunger < 55 && !s.sick;
    if (wantFeed) {
      const at = Math.round(now + ((55 - s.hunger) / HUNGER_RATE) * 3.6e6);
      if (!feedAt || Math.abs(feedAt.at - at) > 15 * 60e3) {
        await nt.notify.schedule({
          id: "feed", at, card: true, window: false,
          title: `${s.name}快饿了`, body: "该喂饭啦，点开看看它吧。",
          actions: nt.context.can.notifyActions ? [{ action: "feed", title: "喂饭" }] : undefined,
        });
        dirty = true;
      }
    } else if (feedAt) { await nt.notify.cancel("feed"); dirty = true; }
  }

  // 4) 渴了：预约到点提醒
  if (canNotify) {
    const list = await nt.notify.list();
    const drinkAt = list.find((n) => n.id === "drink");
    const wantDrink = alive && !s.asleep && s.thirst < 55 && !s.sick;
    if (wantDrink) {
      const at = Math.round(now + ((55 - s.thirst) / THIRST_RATE) * 3.6e6);
      if (!drinkAt || Math.abs(drinkAt.at - at) > 15 * 60e3) {
        await nt.notify.schedule({ id: "drink", at, card: true, window: false, title: `${s.name}口渴了`, body: "给它喝点水吧。" });
        dirty = true;
      }
    } else if (drinkAt) { await nt.notify.cancel("drink"); dirty = true; }
  }

  // 5) 想玩了：太久没陪它玩
  if (canNotify && alive && !s.asleep && !s.sick && (now - s.lastPlayAt) / 3.6e6 > 10) {
    await popup({ id: "play", title: `${s.name}想你了`, body: "好久没陪它玩了，去猜拳或玩记忆游戏加好感吧。" });
    s.lastPlayAt = now; dirty = true;
  }

  // 6) 进化阶段
  for (const e of events) {
    if (e.type === "stage" && canNotify) {
      await popup({ id: "stage", title: `${s.name}进化了！`, body: `它长大成了${STAGE_NAMES[e.stage]}阶段，快去看看。` });
    }
    if (e.type === "autoWake" && canNotify) {
      await popup({ id: "wake", title: `${s.name}起床啦`, body: "早上好，新的一天记得照顾它。" });
    }
    if (e.type === "autoSleep" && canNotify) {
      await popup({ id: "sleep", title: `${s.name}该睡觉了`, body: "到点啦，让它好好休息，睡得慢一点消耗。" });
    }
  }

  // 7) 定时起床 / 睡觉：提前预约下一次 7:00 / 22:00
  if (canNotify && alive) {
    const list = await nt.notify.list();
    for (const [id, hour, title, body] of [
      ["wake", WAKE_HOUR, `${s.name}起床啦`, "早上好，新的一天记得照顾它。"],
      ["sleep", SLEEP_HOUR, `${s.name}该睡觉了`, "到点啦，让它好好休息，睡得慢一点消耗。"],
    ] as const) {
      const at = nextHourAt(now, hour);
      const old = list.find((n) => n.id === id);
      if (!old || Math.abs(old.at - at) > 15 * 60e3) {
        await nt.notify.schedule({ id, at, title, body, card: true, window: false });
        dirty = true;
      }
    }
    // 若已不在睡觉时段，取消睡前提醒的遗留
    if (!isSleepHour(new Date(now).getHours())) {
      const stray = (await nt.notify.list()).find((n) => n.id === "sleep" && n.at <= now);
      if (stray) { await nt.notify.cancel("sleep"); dirty = true; }
    }
  }

  if (dirty) await nt.storage.set(KEY, asJson(s));
}

// 通知按钮"喂饭"：直接喂一次正餐
nt.on("notification", async ({ id, action }) => {
  if (action !== "feed") return;
  const raw = (await nt.storage.get(KEY)) as unknown;
  const s = (await import("./game")).migrate(raw);
  if (!s || !s.alive || !s.species) return;
  const now = Date.now();
  tick(s, now);
  if (s.asleep) {
    s.asleep = false;
    s.manualWake = isSleepHour(new Date(now).getHours());
  }
  s.hunger = Math.max(0, s.hunger - 35);
  s.thirst = Math.max(0, s.thirst - 8);
  noteInteraction(s, now);
  await nt.storage.set(KEY, asJson(s));
  if (nt.context.can.notify) await nt.notify.cancel(id);
});

// 设置开关变化时立刻重算提醒
nt.on("context", () => void run());

void run();
setInterval(() => void run(), 60_000);
