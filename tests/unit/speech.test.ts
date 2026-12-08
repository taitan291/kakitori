import { describe, expect, it } from "vitest";
import { pickVoice } from "../../src/state/speech";

const v = (name: string, lang: string, localService = true) => ({
  name,
  lang,
  localService,
});

describe("読み上げの声を選ぶ", () => {
  it("アメリカ英語の、端末の中にある声を選ぶ", () => {
    const voices = [
      v("Google US English", "en-US", false),
      v("Daniel", "en-GB"),
      v("Fred", "en-US"),
      v("Kyoko", "ja-JP"),
    ];
    expect(pickVoice(voices)?.name).toBe("Fred");
  });

  it("聞き取りやすい名前の声を先に選ぶ", () => {
    const voices = [v("Fred", "en-US"), v("Samantha", "en-US")];
    expect(pickVoice(voices)?.name).toBe("Samantha");
  });

  it("端末の中に en-US がなければネットの声、それもなければほかの英語", () => {
    expect(
      pickVoice([v("Google US English", "en-US", false), v("Daniel", "en-GB")])
        ?.name,
    ).toBe("Google US English");
    expect(pickVoice([v("Daniel", "en_GB"), v("Kyoko", "ja-JP")])?.name).toBe(
      "Daniel",
    );
  });

  it("英語の声がなければ選ばない", () => {
    expect(pickVoice([v("Kyoko", "ja-JP")])).toBeUndefined();
    expect(pickVoice([])).toBeUndefined();
  });
});
