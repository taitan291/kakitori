import { describe, expect, it } from "vitest";
import {
  contextHits,
  contextLabel,
  contextMeanings,
  gradeMeaning,
  meaningItems,
  senses,
} from "../../src/domain/vocab/meaning";
import { sheetAnswerText } from "../../src/domain/vocab/sheet";
import type { Word } from "../../src/domain/vocab/words";

/** COCET の実際の形の単語（訳と例文の和訳だけ使う） */
const word = (en: string, ja: string, exja: string): Word => ({
  n: 1,
  en,
  ja,
  ex: `The ${en}.`,
  exja,
  form: en,
});

describe("C（意味）の答えは例文の中の意味だけ", () => {
  it("訳を品詞ごとに分ける。【名】の形も、裸の「名」「接」の形も読む", () => {
    expect(senses("【名】順序，命令，注文【他】命令する，注文する")).toEqual([
      { pos: "名", items: ["順序", "命令", "注文"] },
      { pos: "他", items: ["命令する", "注文する"] },
    ]);
    expect(senses("【他】支持する　名 支持，支援")).toEqual([
      { pos: "他", items: ["支持する"] },
      { pos: "名", items: ["支持", "支援"] },
    ]);
    expect(senses("接 ～する間に，～なのに　名（しばらくの）時間")).toEqual([
      { pos: "接", items: ["～する間に", "～なのに"] },
      { pos: "名", items: ["（しばらくの）時間"] },
    ]);
    // 先頭の発音記号の切れ端は捨てる
    expect(meaningItems("dáirekt］ 形 直接の【他】指図する")).toEqual([
      "直接の",
      "指図する",
    ]);
  });

  it("例文の和訳に出てくる訳を、例文の中の意味にする（活用した形でも）", () => {
    const system = word(
      "system",
      "【名】システム，体系",
      "私たちの学校には最新のコンピューターシステムがあります",
    );
    expect(contextMeanings(system)).toEqual(["システム"]);
    const drop = word(
      "drop",
      "【自】落ちる，したたる【他】落とす　名 しずく",
      "機械の出力が10パーセント落ちた",
    );
    expect(contextMeanings(drop)).toEqual(["落ちる"]);
    const hurry = word(
      "hurry",
      "【自】急ぐ【他】急がせる　名 急ぐこと",
      "電話の後，彼女は病院へ急いだ",
    );
    expect(contextMeanings(hurry)).toEqual(["急ぐ"]);
    const thin = word(
      "thin",
      "【形】薄い，やせた【他】薄める",
      "このフィルムはとても薄いけれど丈夫です",
    );
    expect(contextMeanings(thin)).toEqual(["薄い"]);
    const reverse = word(
      "reverse",
      "【他】逆にする【形】逆の【名】逆",
      "数字の順序を逆にしなさい",
    );
    expect(contextMeanings(reverse)).toEqual(["逆にする"]);
    // かっこの中の言い方でも見つける
    const project = word(
      "project",
      "【名】計画（プロジェクト）【他】投影する",
      "かれらは世界最速のスーパーコンピューターを作るプロジェクトを立ち上げた",
    );
    expect(contextMeanings(project)).toEqual(["計画（プロジェクト）"]);
    // 比べ方が同じ訳はいっしょにし、表示は短い方
    const variable = word(
      "variable",
      "【名】変数【形】変化しやすい，変数の",
      "このグラフは２つの変数の関係を示している",
    );
    expect(contextMeanings(variable)).toEqual(["変数", "変数の"]);
    expect(contextLabel(variable)).toBe("変数");
    // 見つからなければ空
    const size = word(
      "size",
      "【名】サイズ，規模",
      "その画像の大きさはこれと同じでなければならない",
    );
    expect(contextMeanings(size)).toEqual([]);
    expect(contextLabel(size)).toBeNull();
    // 訳が1つだけなら探さない
    expect(
      contextMeanings(word("science", "【名】科学", "科学の研究")),
    ).toEqual([]);
  });

  it("キーボードの答えは、例文の中の意味なら○、ほかの訳なら×、どれとも違えば自分で採点", () => {
    const system = word(
      "system",
      "【名】システム，体系",
      "私たちの学校には最新のコンピューターシステムがあります",
    );
    expect(gradeMeaning(system, "システム")).toBe(true);
    expect(gradeMeaning(system, "体系")).toBe(false);
    expect(gradeMeaning(system, "しくみ")).toBeNull();
    expect(gradeMeaning(system, " ")).toBe(false);
    const drop = word(
      "drop",
      "【自】落ちる，したたる【他】落とす　名 しずく",
      "機械の出力が10パーセント落ちた",
    );
    expect(gradeMeaning(drop, "落ちる")).toBe(true);
    expect(gradeMeaning(drop, "落とす")).toBe(false);
    expect(gradeMeaning(drop, "しずく")).toBe(false);
    // 終わりの「する・な・の」はそろえる
    const control = word(
      "control",
      "【他】制御する，管理する【名】制御，管理",
      "そのロボットの動きはプログラムで制御されている",
    );
    expect(gradeMeaning(control, "制御")).toBe(true);
    expect(gradeMeaning(control, "制御する")).toBe(true);
    expect(gradeMeaning(control, "管理する")).toBe(false);
    // かっこの中の言い方でも○
    const project = word(
      "project",
      "【名】計画（プロジェクト）【他】投影する",
      "かれらは世界最速のスーパーコンピューターを作るプロジェクトを立ち上げた",
    );
    expect(gradeMeaning(project, "プロジェクト")).toBe(true);
    expect(gradeMeaning(project, "計画")).toBe(true);
    expect(gradeMeaning(project, "投影する")).toBe(false);
    // 例文の中の意味が分からない単語は、どの訳でも○
    const size = word(
      "size",
      "【名】サイズ，規模",
      "その画像の大きさはこれと同じでなければならない",
    );
    expect(gradeMeaning(size, "規模")).toBe(true);
    expect(gradeMeaning(size, "大きさ")).toBeNull();
  });

  it("和訳の中の場所を強調し、紙面の答えも例文の中の意味にする", () => {
    const drop = word(
      "drop",
      "【自】落ちる，したたる【他】落とす　名 しずく",
      "機械の出力が10パーセント落ちた",
    );
    expect(
      contextHits(drop).map((h) =>
        drop.exja.slice(h.start, h.start + h.length),
      ),
    ).toEqual(["落ち"]);
    expect(sheetAnswerText(drop, "tmean")).toBe("落ちる");
    const size = word("size", "【名】サイズ，規模", "その画像の大きさ");
    expect(contextHits(size)).toEqual([]);
    expect(sheetAnswerText(size, "tmean")).toBe("サイズ，規模");
  });
});
