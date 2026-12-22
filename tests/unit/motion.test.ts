import { describe, expect, it } from "vitest";
import { screenDirection } from "../../src/components/motion";

describe("画面を移るときの向き", () => {
  it("深い画面へは右から、戻るときは左から", () => {
    expect(screenDirection("top", "home")).toBe(1);
    expect(screenDirection("home", "setup")).toBe(1);
    expect(screenDirection("en", "en/study")).toBe(1);
    expect(screenDirection("setup", "home")).toBe(-1);
    expect(screenDirection("en/result", "en")).toBe(-1);
    expect(screenDirection("settings", "top")).toBe(-1);
  });
  it("同じ深さはその場で切り替える", () => {
    expect(screenDirection("answer", "grading")).toBe(0);
    expect(screenDirection("en/grade", "en/result")).toBe(0);
  });
  it("手書きの欄がある画面は横に動かさない", () => {
    expect(screenDirection("setup", "answer")).toBe(0);
    expect(screenDirection("en", "en/write")).toBe(0);
    expect(screenDirection("en", "en/sheet")).toBe(0);
    expect(screenDirection("home", "practice")).toBe(0);
    expect(screenDirection("settings", "trial")).toBe(0);
  });
});
