/** 記録・回の id（UUID。古いブラウザでは時刻と乱数） */
export const newId = () =>
  typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
