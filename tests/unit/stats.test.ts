import { expect, it } from "vitest";
import {
  kanjiItems,
  statsByQuestion,
  weakKanji,
} from "../../src/domain/kanji/stats";
import { computeReview } from "../../src/domain/review";
import { att, loadFixtureQuestions } from "./helpers";

it("苦手な漢字: 2回以上、最後が×を先に、正答率の低い順、同率なら間違いの多い順", () => {
  const qs = loadFixtureQuestions();
  const marks = {
    "50-1": "×○", // 最後が○、1/2、間違い1
    "49-10": "×○×○", // 最後が○、2/4、間違い2
    "49-1": "○×", // 最後が×、1/2
    "49-2": "××", // 最後が×、0/2
    "49-5": "×", // 1回だけなので除く
  };
  const attempts = Object.entries(marks).flatMap(([id, m]) =>
    [...m].map((c, i) => att(id, c === "○", i + 1)),
  );
  const items = kanjiItems(
    qs,
    statsByQuestion(attempts, qs),
    computeReview(attempts, 3),
  );
  expect(weakKanji(items, 2).map((x) => x.id)).toEqual([
    "49-2",
    "49-1",
    "49-10",
    "50-1",
  ]);
});
