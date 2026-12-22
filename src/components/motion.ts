import type { Action } from "svelte/action";
import type { Route } from "../state/router.svelte";

/**
 * 画面の動き（仕様書 3.5）。CSS だけで足りる動きは app.css にあり、ここは「変わったとき」に動かすもの。
 * - 動きを待たせない。動いている間も押せて、書ける。
 * - 手書きの欄は動かさない（書いた位置がずれるため）。
 * - OS の「視差効果を減らす」がオンなら動かさない。
 */
const EASE = "cubic-bezier(0.2, 0, 0, 1)";

export const reducedMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

function play(node: Element, keyframes: Keyframe[], duration: number) {
  if (!reducedMotion()) node.animate(keyframes, { duration, easing: EASE });
}

/** 横から入る。真っ白な一瞬が見えないように、少し見えている所から始める */
const slideIn = (dir: number, px: number): Keyframe[] => [
  { opacity: 0.3, transform: `translateX(${dir * px}px)` },
  { opacity: 1, transform: "none" },
];

/** 画面の深さ。深い画面へは右から、浅い画面へは左から入る。同じ深さはその場で切り替わる */
function depth(r: Route): number {
  if (r === "top") return 0;
  if (r === "home" || r === "en") return 1;
  if (
    /^(answer|grading|result|trial|en\/(study|write|sheet|grade|result))$/.test(
      r,
    )
  )
    return 3;
  return 2;
}

/** 手書きの欄がある画面。横に動かさない */
const hasCanvas = (r: Route) =>
  /^(answer|practice|trial|en\/(write|sheet))$/.test(r);

/** 画面を移るときの向き（1: 右から、-1: 左から、0: 横には動かさない） */
export function screenDirection(from: Route, to: Route): -1 | 0 | 1 {
  if (hasCanvas(to)) return 0;
  return Math.sign(depth(to) - depth(from)) as -1 | 0 | 1;
}

/** 画面を移ったとき、新しい画面を入れる */
export function enterScreen(node: Element, from: Route, to: Route) {
  play(node, slideIn(screenDirection(from, to), 16), 200);
}

/** 問題の番号が変わったとき、次なら右から、前なら左から入れる */
export const slideOnChange: Action<HTMLElement, number> = (node, index) => {
  let now = index;
  return {
    update(next) {
      if (next === now) return;
      play(node, slideIn(next > now ? 1 : -1, 24), 200);
      now = next;
    },
  };
};

/** ○× が付いた・変わったときに、小さくはずませる */
export const popOnChange: Action<HTMLElement, unknown> = (node, value) => {
  let now = value;
  return {
    update(next) {
      if (next === now) return;
      now = next;
      if (next === null) return;
      play(
        node,
        [
          { transform: "scale(0.8)" },
          { transform: "scale(1.2)", offset: 0.6 },
          { transform: "none" },
        ],
        260,
      );
    },
  };
};

/** カードをめくる。次のカードに変わったときはめくらない（slideOnChange が動く） */
export const flipOnChange: Action<
  HTMLElement,
  { card: number; flipped: boolean }
> = (node, value) => {
  let now = value;
  return {
    update(next) {
      const flip = next.card === now.card && next.flipped !== now.flipped;
      now = next;
      if (!flip) return;
      const from = next.flipped ? -70 : 70;
      // 手前に来る端が大きくなって上下で切れないように、少し縮めて始める
      play(
        node,
        [
          { transform: `perspective(1600px) rotateY(${from}deg) scale(0.9)` },
          { transform: "perspective(1600px) rotateY(0deg) scale(1)" },
        ],
        260,
      );
    },
  };
};
