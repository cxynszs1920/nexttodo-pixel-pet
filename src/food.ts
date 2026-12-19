// 食物 / 玩具菜单：每种效果不同，供二级选择与进食动画使用
export interface Food {
  id: string;
  name: string;
  emoji: string;
  color: string;
  hunger?: number;
  thirst?: number;
  happy?: number;
  bond?: number;
  health?: number;
  desc: string;
}

export const MEALS: Food[] = [
  { id: "rice", name: "米饭", emoji: "🍚", color: "#f7f5ea", hunger: 30, desc: "管饱的基础口粮" },
  { id: "meat", name: "牛排", emoji: "🥩", color: "#b4553f", hunger: 50, happy: 4, desc: "能量满满 +50" },
  { id: "fish", name: "小鱼干", emoji: "🐟", color: "#9fb8c4", hunger: 42, happy: 6, desc: "爱吃 +42" },
  { id: "salad", name: "蔬菜沙拉", emoji: "🥗", color: "#7fb05a", hunger: 26, health: 8, desc: "健康 +8" },
];

export const SNACKS: Food[] = [
  { id: "cookie", name: "饼干", emoji: "🍪", color: "#d5a25c", hunger: 12, happy: 10, desc: "开心 +10" },
  { id: "candy", name: "糖果", emoji: "🍬", color: "#e88ba0", happy: 16, hunger: 6, desc: "超开心 +16" },
  { id: "cake", name: "蛋糕", emoji: "🍰", color: "#f4d3d9", hunger: 20, happy: 14, bond: 3, desc: "好感 +3" },
  { id: "carrot", name: "胡萝卜", emoji: "🥕", color: "#e8973a", hunger: 16, health: 5, desc: "健康 +5" },
];

export const DRINKS: Food[] = [
  { id: "water", name: "清水", emoji: "💧", color: "#5b9bd5", thirst: 45, desc: "解渴 +45" },
  { id: "juice", name: "果汁", emoji: "🧃", color: "#e8b84b", thirst: 30, happy: 8, desc: "解渴又开心" },
  { id: "milk", name: "牛奶", emoji: "🥛", color: "#f7f5ea", thirst: 35, health: 6, desc: "健康 +6" },
];

export const TOYS: Food[] = [
  { id: "ball", name: "小皮球", emoji: "⚽", color: "#e8b84b", happy: 14, bond: 8, desc: "好感 +8" },
  { id: "frisbee", name: "飞盘", emoji: "🥏", color: "#5b9bd5", happy: 16, bond: 10, desc: "好感 +10" },
  { id: "teaser", name: "逗猫棒", emoji: "🪶", color: "#e88ba0", happy: 18, bond: 12, desc: "好感 +12" },
];

/** 针剂 */
export const SHOTS: Food[] = [
  { id: "normal", name: "普通针", emoji: "💉", color: "#f7f5ea", health: 20, desc: "治病 +20" },
  { id: "vitamin", name: "营养针", emoji: "💊", color: "#7fb05a", health: 30, happy: 5, desc: "治病 +30" },
];

export const MEAL_BY_ID = Object.fromEntries([...MEALS, ...SNACKS, ...DRINKS, ...TOYS, ...SHOTS].map((f) => [f.id, f])) as Record<string, Food>;
