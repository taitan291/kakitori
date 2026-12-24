import {
  ERASER_WIDTH,
  PEN_WIDTHS,
  clearAll,
  redoStep,
  undoStep,
  type InkHistory,
  type Op,
  type Tool,
} from "../handwriting/strokes";
import { settings } from "./settings.svelte";

/** 手書きの置き場所（回の状態や、画面の中だけの状態） */
interface InkSource {
  ops: () => Op[];
  save: (ops: Op[]) => void;
  /** 今書いている欄の名前。「やり直し」の列は欄ごとに持つ（欄が1つだけなら要らない） */
  key?: () => string | number;
  /** 線の太さの倍率（欄の形に合わせて細くする） */
  scale?: number;
}

/**
 * 手書きの欄の道具（ペン／消しゴム）と、1つ戻す・やり直す・全部消す。書く画面で共通。
 * 「やり直し」の列は画面を離れたら消える。
 */
export class InkEditor {
  tool = $state<Tool>("pen");
  #redos = $state.raw<Record<string, Op[]>>({});
  readonly #source: InkSource;

  constructor(source: InkSource) {
    this.#source = source;
  }

  get #key() {
    return String(this.#source.key?.() ?? "");
  }
  get ops(): Op[] {
    return this.#source.ops();
  }
  get redos(): Op[] {
    return this.#redos[this.#key] ?? [];
  }
  /** 今の道具の線の太さ（欄の幅に対する割合） */
  get width(): number {
    const w =
      this.tool === "pen" ? PEN_WIDTHS[settings.value.penWidth] : ERASER_WIDTH;
    return w * (this.#source.scale ?? 1);
  }

  /** 書いたあとの操作の列にする。やり直しの列は空になる */
  write = (ops: Op[]) => this.#set({ ops, redo: [] });
  undo = () => this.#set(undoStep(this.ops, this.redos));
  redo = () => this.#set(redoStep(this.ops, this.redos));
  clear = () => this.write(clearAll(this.ops));
  toggleTool = () => {
    this.tool = this.tool === "pen" ? "eraser" : "pen";
  };

  #set({ ops, redo }: InkHistory) {
    this.#source.save(ops);
    this.#redos = { ...this.#redos, [this.#key]: redo };
  }
}
