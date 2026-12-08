/**
 * 英語の読み上げ（ブラウザの Web Speech API の speechSynthesis）。仕様書 13.1。
 * 声は端末（OS）のもの。アメリカ英語（en-US）の声を選び、端末の中にある声（オフラインでも鳴る）を優先する。
 * 読み上げに対応していないブラウザでは canSpeak() が false になり、ボタンを出さない。
 */

/** 読み上げの声のうち、選ぶのに使うところ（SpeechSynthesisVoice と同じ形） */
export interface VoiceLike {
  name: string;
  lang: string;
  localService: boolean;
}

const LANG = "en-US";
/** 聞き取りやすい声（端末の中にあるもの）。上ほど優先 */
const PREFERRED = [
  "Samantha",
  "Ava",
  "Allison",
  "Susan",
  "Microsoft Aria",
  "Microsoft Jenny",
  "Microsoft Zira",
];

const norm = (lang: string) => lang.replace("_", "-").toLowerCase();

/**
 * アメリカ英語の声を1つ選ぶ。en-US の声を、端末の中にある・聞き取りやすい名前の順に選ぶ。
 * en-US がなければほかの英語、英語の声がなければ undefined（ブラウザに任せる）。
 */
export function pickVoice<V extends VoiceLike>(
  voices: readonly V[],
): V | undefined {
  const us = voices.filter((v) => norm(v.lang) === "en-us");
  const pool =
    us.length > 0 ? us : voices.filter((v) => norm(v.lang).startsWith("en"));
  const rank = (v: V) => {
    const i = PREFERRED.findIndex((p) => v.name.startsWith(p));
    return (v.localService ? 0 : 100) + (i < 0 ? PREFERRED.length : i);
  };
  return [...pool].sort((a, b) => rank(a) - rank(b))[0];
}

let voice: SpeechSynthesisVoice | undefined;

function synth(): SpeechSynthesis | undefined {
  return typeof window !== "undefined" && "speechSynthesis" in window
    ? window.speechSynthesis
    : undefined;
}

function loadVoice() {
  const s = synth();
  if (s) voice = pickVoice(s.getVoices());
}

// 声の一覧は少し遅れて届くことがあるので、届いたら選び直す
const s0 = synth();
if (s0) {
  loadVoice();
  s0.addEventListener?.("voiceschanged", loadVoice);
}

/** この端末で読み上げができるか */
export function canSpeak(): boolean {
  return (
    synth() !== undefined && typeof SpeechSynthesisUtterance !== "undefined"
  );
}

/**
 * 英語を読み上げる。読んでいる途中なら止めてから読む。
 * iPhone・iPad では、ボタンを押したときに呼ぶ必要がある（勝手には鳴らせない）。
 */
export function speak(text: string, rate = 0.9): void {
  const s = synth();
  if (!s || !text.trim()) return;
  if (!voice) loadVoice();
  s.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = voice?.lang ?? LANG;
  if (voice) u.voice = voice;
  u.rate = rate;
  s.speak(u);
}
