import { describe, expect, it } from "vitest";
import {
  joinSentences,
  parseWords,
  splitSentences,
  type Word,
} from "../../src/domain/vocab/words";

const words: Word[] = [
  {
    n: 1,
    en: "river",
    ja: "【名】川",
    ex: "Two Rivers meet here.",
    exja: "ここで2つの川が合わさる",
    form: "Rivers",
    ipa: "ˈrɪvər",
  },
  {
    n: 2,
    en: "quiet",
    ja: "【形】静かな",
    ex: "The room is quiet.",
    exja: "その部屋は静かだ",
    form: "quiet",
  },
];

describe("単語と例文を分けて読む", () => {
  const { heads, sentences } = splitSentences(words);

  it("分けて合わせると元に戻る", () => {
    expect(parseWords(joinSentences(heads, sentences))).toEqual({
      words,
      errors: [],
    });
  });

  it("例文が届く前は、例文が空のまま単語を出せる", () => {
    const r = parseWords(joinSentences(heads, null), {
      sentences: "optional",
    });
    expect(r.errors).toEqual([]);
    expect(r.words.map((w) => [w.n, w.en, w.ex, w.exja])).toEqual([
      [1, "river", "", ""],
      [2, "quiet", "", ""],
    ]);
  });

  it("例文にない番号の単語も残す（単語だけ先に新しくなったとき）", () => {
    const r = parseWords(joinSentences(heads, sentences.slice(0, 1)), {
      sentences: "optional",
    });
    expect(r.words.map((w) => w.ex)).toEqual(["Two Rivers meet here.", ""]);
  });

  it("ビルドの検査では、例文がなければエラーにする", () => {
    expect(parseWords(heads).errors).toHaveLength(2);
  });
});
