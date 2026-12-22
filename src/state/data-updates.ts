import { isHomeRoute, router } from "./router.svelte";

/**
 * 端末に保存した問題データで先に画面を出し、あとから新しいデータが届いたときの反映（設計計画書 4.2）。
 * 解答中などに問題が入れかわらないように、トップかホームにいるときだけ反映し、ほかの画面では戻るまで待つ。
 */
let waiting: (() => void)[] = [];

export function whenAtHome(action: () => void) {
  if (isHomeRoute(router.current)) action();
  else waiting.push(action);
}

/** トップかホームに戻ったときに App が呼ぶ */
export function applyWaitingUpdates() {
  const actions = waiting;
  waiting = [];
  for (const a of actions) a();
}
