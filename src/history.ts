// 宠物历史档案：更换宠物前先把当前宠物存档，之后可从档案恢复继续养。
import { migrate, type PetState } from "./game";

const KEY = "petHistory";
const MAX_RECORDS = 24;

export interface HistoryRecord {
  id: string;
  savedAt: number;
  pet: PetState;
}

const asJson = (v: unknown) => v as unknown as NonNullable<import("@nexttodo/plugin").Json>;

export async function loadHistory(): Promise<HistoryRecord[]> {
  const raw = await nt.storage.get(KEY);
  if (!Array.isArray(raw)) return [];
  const out: HistoryRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const pet = migrate(r.pet);
    if (!pet || !pet.species) continue;
    out.push({
      id: typeof r.id === "string" ? r.id : String(r.savedAt ?? Math.random()),
      savedAt: typeof r.savedAt === "number" ? r.savedAt : Date.now(),
      pet,
    });
  }
  return out;
}

export async function saveHistory(list: HistoryRecord[]): Promise<void> {
  await nt.storage.set(KEY, asJson(list.slice(0, MAX_RECORDS)));
}

/** 存档一只宠物（当前宠物），返回新列表。same pet 不重复存。 */
export async function archivePet(pet: PetState, now: number): Promise<HistoryRecord[]> {
  if (!pet.species) return loadHistory();
  const list = await loadHistory();
  const record: HistoryRecord = {
    id: nt.id(),
    savedAt: now,
    pet: JSON.parse(JSON.stringify(pet)) as PetState,
  };
  const next = [record, ...list].slice(0, MAX_RECORDS);
  await saveHistory(next);
  return next;
}

/** 从档案恢复：把时间轴整体平移到现在，避免存档期间被离线结算扣光。 */
export function restorePet(record: HistoryRecord, now: number): PetState {
  const pet: PetState = JSON.parse(JSON.stringify(record.pet)) as PetState;
  const delta = Math.max(0, now - record.savedAt);
  const shift = (t: number | null) => (t === null ? null : t + delta);
  pet.born += delta;
  pet.lastTick = now;
  pet.lastPoop += delta;
  pet.lastPlayAt += delta;
  pet.lastInteractAt = now;
  pet.sickSince = shift(pet.sickSince);
  pet.diedAt = shift(pet.diedAt);
  pet.manualWake = false;
  // 标记刚恢复：宽限期内再切换记录不重复存档这只宠物
  pet.restoredAt = now;
  return pet;
}

export async function removeHistory(id: string): Promise<HistoryRecord[]> {
  const list = (await loadHistory()).filter((r) => r.id !== id);
  await saveHistory(list);
  return list;
}
