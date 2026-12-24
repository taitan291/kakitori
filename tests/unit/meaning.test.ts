import { describe, expect, it } from "vitest";
import {
  contextMeanings,
  gradeMeaning,
  senses,
} from "../../src/domain/vocab/meaning";
import type { Word } from "../../src/domain/vocab/words";

/** COCET の実際の形の単語（訳と例文の和訳だけ使う） */
const word = (ja: string, exja: string): Word => ({
  n: 1,
  en: "x",
  ja,
  ex: "The x.",
  exja,
  form: "x",
});

const drop = word(
  "【自】落ちる，したたる【他】落とす　名 しずく",
  "機械の出力が10パーセント落ちた",
);
const control = word(
  "【他】制御する，管理する【名】制御，管理",
  "そのロボットの動きはプログラムで制御されている",
);
const project = word(
  "【名】計画（プロジェクト）【他】投影する",
  "世界最速のスーパーコンピューターを作るプロジェクトを立ち上げた",
);
const size = word(
  "【名】サイズ，規模",
  "その画像の大きさはこれと同じでなければならない",
);

describe("C（意味）の答えは例文の中の意味だけ", () => {
  it("訳を品詞ごとに分ける。【名】の形も、裸の「名」「接」の形も読む", () => {
    expect(senses("【名】順序，命令【他】命令する")).toEqual([
      { pos: "名", items: ["順序", "命令"] },
      { pos: "他", items: ["命令する"] },
    ]);
    expect(senses("接 ～する間に，～なのに　名（しばらくの）時間")).toEqual([
      { pos: "接", items: ["～する間に", "～なのに"] },
      { pos: "名", items: ["（しばらくの）時間"] },
    ]);
  });

  it("例文の和訳に出てくる訳を、例文の中の意味にする（活用した形でも）", () => {
    expect(contextMeanings(drop)).toEqual(["落ちる"]);
    expect(contextMeanings(project)).toEqual(["計画（プロジェクト）"]);
    expect(contextMeanings(size)).toEqual([]);
  });

  it.each([
    [drop, "落ちる", true],
    [drop, "落とす", false], // ほかの訳は ×
    [drop, "こぼす", null], // どれとも違えば自分で採点
    [drop, " ", false],
    [control, "制御", true], // 終わりの「する」はそろえる
    [control, "管理する", false],
    [project, "プロジェクト", true], // かっこの中の言い方でも ○
    [project, "投影する", false],
    [size, "規模", true], // 例文の中の意味が分からない単語は、どの訳でも ○
    [size, "大きさ", null],
  ])("キーボードの答えの採点 %#", (w, typed, result) => {
    expect(gradeMeaning(w, typed)).toBe(result);
  });
});
