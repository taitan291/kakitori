import { normalizePoint, type StrokeOp, type Tool } from "./strokes";

export interface InputOptions {
  getTool: () => Tool;
  getWidth: () => number;
  /** true なら Apple Pencil などのペン入力だけを受け付ける */
  getPenOnly: () => boolean;
  /** 書いている途中（点が増えるたび）。from は新しく増えた最初の点の位置 */
  onProgress: (op: StrokeOp, from: number) => void;
  /** 1画を書き終えた */
  onStrokeEnd: (op: StrokeOp) => void;
  /** y の最大（高さ ÷ 幅）。省略は 1（正方形・横長の欄） */
  maxY?: number;
  /** 紙面（拡大縮小できる）のときの、移動と拡大の操作（仕様書 13.4.1） */
  gestures?: Gestures;
}

export interface Gestures {
  /** true なら1本指（またはマウス・ペン）で紙面を動かす（「移動」の道具） */
  getPanMode: () => boolean;
  /** 紙面を動かす量（画面の px） */
  onPan: (dx: number, dy: number) => void;
  /** 2本指が触れた。cx・cy は指の中心（画面の座標） */
  onPinchStart: (cx: number, cy: number) => void;
  /** 2本指で拡大・縮小・移動する。ratio は前回からの倍率、cx・cy は今の指の中心 */
  onPinch: (ratio: number, cx: number, cy: number) => void;
  /** 指が離れて2本指の操作が終わった */
  onPinchEnd: () => void;
  /** 書きかけの線を捨てた（2本目の指が触れたとき）。描き直してもらう */
  onCancel: () => void;
}

/**
 * Pointer Events を受けて点を集める（設計計画書 4.2）。保存はしない。
 * スクロール・拡大・長押しメニュー・文字選択を止める。戻り値は後片付けの関数。
 */
export function attachInput(
  canvas: HTMLCanvasElement,
  o: InputOptions,
): () => void {
  let current: StrokeOp | null = null;
  let pointerId: number | null = null;
  const g = o.gestures;
  /** 紙面のときの、触れている指 */
  const touches = new Map<number, { x: number; y: number }>();
  let mode: "none" | "draw" | "pan" | "pinch" = "none";
  let last = { x: 0, y: 0 };
  let pinchDist = 0;
  let pinching = false;

  const toPoint = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const pt = normalizePoint(
      e.clientX - r.left,
      e.clientY - r.top,
      r.width || 1,
      o.maxY ?? 1,
    );
    // 筆圧はペンのときだけ使う（マウスや指は 0.5 などの決まった値なので、速さから決める）
    if (e.pointerType === "pen" && e.pressure > 0) pt.p = e.pressure;
    return pt;
  };
  const capture = (e: PointerEvent) => {
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // 合成イベントなどで捕捉できなくても書ける
    }
  };
  const pair = () => {
    const [a, b] = [...touches.values()];
    if (!a || !b) return null;
    return {
      dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      cx: (a.x + b.x) / 2,
      cy: (a.y + b.y) / 2,
    };
  };

  const accept = (e: PointerEvent) => {
    if (o.getPenOnly() && e.pointerType !== "pen") return false;
    if (e.pointerType === "mouse" && e.button !== 0) return false;
    return true;
  };

  const down = (e: PointerEvent) => {
    e.preventDefault();
    if (g && e.pointerType === "touch") {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size >= 2) {
        // 2本目の指: 書きかけの線を捨てて拡大・縮小にする
        if (current) {
          current = null;
          g.onCancel();
        }
        pointerId = null;
        mode = "pinch";
        const p = pair();
        pinchDist = p?.dist ?? 1;
        if (p && !pinching) {
          pinching = true;
          g.onPinchStart(p.cx, p.cy);
        }
        capture(e);
        return;
      }
    }
    if (current || mode !== "none") return;
    if (g && (g.getPanMode() || (o.getPenOnly() && e.pointerType !== "pen"))) {
      mode = "pan";
      pointerId = e.pointerId;
      last = { x: e.clientX, y: e.clientY };
      capture(e);
      return;
    }
    if (!accept(e)) return;
    mode = "draw";
    pointerId = e.pointerId;
    capture(e);
    current = { type: o.getTool(), width: o.getWidth(), points: [toPoint(e)] };
    o.onProgress(current, 0);
  };

  const move = (e: PointerEvent) => {
    if (g && touches.has(e.pointerId))
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g && mode === "pinch") {
      e.preventDefault();
      const p = pair();
      if (!p) return;
      g.onPinch(p.dist / pinchDist, p.cx, p.cy);
      pinchDist = p.dist;
      return;
    }
    if (g && mode === "pan" && e.pointerId === pointerId) {
      e.preventDefault();
      g.onPan(last.x - e.clientX, last.y - e.clientY);
      last = { x: e.clientX, y: e.clientY };
      return;
    }
    if (!current || e.pointerId !== pointerId) return;
    e.preventDefault();
    const events =
      typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
    const from = current.points.length;
    for (const ev of events.length ? events : [e])
      current.points.push(toPoint(ev));
    o.onProgress(current, from);
  };

  const up = (e: PointerEvent) => {
    touches.delete(e.pointerId);
    if (mode === "pinch") {
      if (pinching && touches.size < 2) {
        pinching = false;
        g?.onPinchEnd();
      }
      // 指がすべて離れるまで、残った指では書かない
      if (touches.size === 0) mode = "none";
      return;
    }
    if (mode === "pan" && e.pointerId === pointerId) {
      mode = "none";
      pointerId = null;
      return;
    }
    if (!current || e.pointerId !== pointerId) return;
    e.preventDefault();
    const op = current;
    current = null;
    pointerId = null;
    mode = "none";
    o.onStrokeEnd(op);
  };

  const prevent = (e: Event) => e.preventDefault();
  // iOS Safari: 長押しの拡大鏡・ダブルタップ拡大・ピンチを止める
  const touchPrevent = (e: TouchEvent) => {
    if (e.cancelable) e.preventDefault();
  };

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("contextmenu", prevent);
  canvas.addEventListener("selectstart", prevent);
  canvas.addEventListener("gesturestart", prevent);
  canvas.addEventListener("touchstart", touchPrevent, { passive: false });
  canvas.addEventListener("touchmove", touchPrevent, { passive: false });

  return () => {
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    canvas.removeEventListener("contextmenu", prevent);
    canvas.removeEventListener("selectstart", prevent);
    canvas.removeEventListener("gesturestart", prevent);
    canvas.removeEventListener("touchstart", touchPrevent);
    canvas.removeEventListener("touchmove", touchPrevent);
  };
}
