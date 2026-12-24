import { expect, it } from "vitest";
import { parseQuestions } from "../../src/domain/kanji/questions";

it("問題の番号は数値として並ぶ（10 は 2 の後）", () => {
  const { questions } = parseQuestions({
    "50": {
      "10": { kanji: "a", yomi: "ア", furu: "ア", imi: "x" },
      "2": { kanji: "b", yomi: "イ", furu: "イ", imi: "x" },
    },
    "9": { "1": { kanji: "c", yomi: "ウ", furu: "ウ", imi: "x" } },
  });
  expect(questions.map((q) => q.id)).toEqual(["9-1", "50-2", "50-10"]);
});

it("不正な問題データをエラーにする", () => {
  const { questions, errors } = parseQuestions({
    "49": {
      "1": { kanji: "a", yomi: "ア", furu: "アア", imi: "x" },
      "2": { kanji: "a", yomi: "ア", furu: "イ", imi: "x" },
      "3": { kanji: "a", yomi: "ア", furu: "ア" },
      x: { kanji: "a", yomi: "ア", furu: "ア", imi: "x" },
    },
    bad: {},
  });
  expect(questions).toEqual([]);
  expect(errors).toHaveLength(5);
  expect(parseQuestions([]).errors).toHaveLength(1);
});
