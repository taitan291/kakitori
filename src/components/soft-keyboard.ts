import type { Action } from "svelte/action";

/** これより大きく縮んだら、画面のキーボードが出ているとみなす（アドレスバーの出入りと区別する） */
const MIN_KEYBOARD_PX = 120;

/**
 * スマホ・タブレットの画面のキーボードが出ている間、画面の枠を見えている高さに縮める。
 * dvh はキーボードの分を引かないので、そのままだと下のボタン（前・次）がキーボードに隠れる。
 * 出ている間は data-keyboard を付けるので、中の要素は group-data-keyboard: で見た目を変えられる。
 */
export const fitAboveKeyboard: Action<HTMLElement> = (node) => {
  const vv = window.visualViewport;
  if (!vv) return;

  const update = () => {
    const hidden = document.documentElement.clientHeight - vv.height;
    // 指で拡大しているときも見える高さは縮むので、そのときは何もしない
    const open = vv.scale < 1.05 && hidden > MIN_KEYBOARD_PX;
    node.toggleAttribute("data-keyboard", open);
    node.style.height = open ? `${vv.height}px` : "";
    // iOS は入力欄を見せるために画面をずらすので、その分だけ下げる
    node.style.transform =
      open && vv.pageTop > 0 ? `translateY(${vv.pageTop}px)` : "";
  };

  update();
  vv.addEventListener("resize", update);
  vv.addEventListener("scroll", update);
  return {
    destroy() {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    },
  };
};

/** 中のボタンを押しても入力欄からカーソルを外さない（キーボードが閉じて、ボタンの位置がずれるのを防ぐ） */
export const keepInputFocus: Action<HTMLElement> = (node) => {
  const onDown = (e: MouseEvent) => {
    if (document.activeElement instanceof HTMLInputElement) e.preventDefault();
  };
  node.addEventListener("mousedown", onDown);
  return { destroy: () => node.removeEventListener("mousedown", onDown) };
};
