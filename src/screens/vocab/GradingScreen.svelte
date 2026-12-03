<script lang="ts">
  import GradingFrame from "../../components/GradingFrame.svelte";
  import InkView from "../../handwriting/InkView.svelte";
  import { ENGLISH_ASPECT } from "../../handwriting/guides";
  import { MODE_INFO } from "../../domain/vocab/modes";
  import { expectedAnswer } from "../../domain/vocab/paper";
  import { normalizeAnswer } from "../../domain/vocab/words";
  import { router } from "../../state/router.svelte";
  import { btn } from "../../components/buttons";
  import { vocabWords } from "../../state/vocab/words.svelte";
  import { vocabQuiz } from "../../state/vocab/quiz.svelte";
  import Meaning from "./Meaning.svelte";
  import Sentence from "./Sentence.svelte";
  import SheetCrop from "./SheetCrop.svelte";
  import SheetPaper from "./SheetPaper.svelte";
  import { gradingRect } from "../../handwriting/crop";
  import { sheetAnswerText } from "../../domain/vocab/sheet";
  import { downloadBytes, sheetPdf } from "./sheet-render";
  import { sheetFileName } from "./sheet-make";

  /**
   * 英単語のテストの自己採点（仕様書 13.4）: 正しい答え、自分の答え（手書きかキーボード）、例文と和訳。
   * A・B は例文の中の形が答え、C は日本語の訳が答え。枠は漢字と共通の GradingFrame
   */
  const index = $derived(vocabQuiz.quiz?.index ?? 0);
  const word = $derived(
    vocabWords.get(vocabQuiz.quiz?.questionIds[index] ?? ""),
  );
  const kind = $derived(vocabQuiz.kindAt(index));
  const typedHere = $derived(vocabQuiz.methods[index] === "type");
  const graded = $derived(vocabQuiz.quiz?.grades[index] ?? null);
  const choiceWords = $derived(
    (vocabQuiz.choices[index] ?? [])
      .map((n) => vocabWords.get(n))
      .filter((w) => w !== undefined),
  );
  let box = $state({ w: 0, h: 0 });
  // 紙の小テスト（仕様書 13.4.1）: 答えの場所を広げて紙面ごと見せる（はみ出した字も入れる）
  const sheet = $derived(vocabQuiz.sheet);
  const cropRect = $derived.by(() => {
    const r = sheet?.answers[index];
    return r && sheet ? gradingRect(r, vocabQuiz.pageInk, sheet.height) : null;
  });
  const cropWidth = $derived(
    cropRect
      ? Math.min(
          box.w,
          900,
          Math.max(box.w * 0.7, (box.h * 0.85) / (cropRect.h / cropRect.w)),
        )
      : 0,
  );
  let whole = $state(false);
  let pdfBusy = $state(false);
  let menuOpen = $state(false);
  let pdfError = $state("");
  const sheetAnswers = $derived(
    (vocabQuiz.quiz?.questionIds ?? []).map((id, i) => {
      const w = vocabWords.get(id);
      return w ? sheetAnswerText(w, vocabQuiz.kindAt(i)) : "";
    }),
  );

  async function download(withInk: boolean) {
    if (!sheet || pdfBusy) return;
    pdfBusy = true;
    pdfError = "";
    menuOpen = false;
    try {
      const bytes = await sheetPdf(sheet, {
        answers: sheetAnswers,
        ...(withInk ? { ink: vocabQuiz.pageInk } : {}),
      });
      downloadBytes(
        bytes,
        sheetFileName(withInk ? "written-answers" : "answers"),
      );
    } catch (e) {
      pdfError = `PDF を作れませんでした: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      pdfBusy = false;
    }
  }
  const inkWidth = $derived(
    Math.max(200, Math.min(box.w, (box.h * 0.9) / ENGLISH_ASPECT, 900)),
  );

  $effect(() => {
    if (vocabQuiz.route !== "en/grade") router.go(vocabQuiz.route, true);
  });
</script>

{#if word}
  {@const answer = expectedAnswer(word, kind)}
  <GradingFrame
    quiz={vocabQuiz}
    onconfirmed={() => router.go("en/result")}
    class="mx-auto max-w-5xl"
  >
    <div class="rounded-2xl bg-white p-4">
      <p class="text-xs text-stone-500">
        <span
          class="mr-1 inline-block rounded border border-stone-400 px-1.5 font-bold text-stone-700"
          >{MODE_INFO[kind].short}</span
        >正しい答え
      </p>
      {#if kind === "tmean"}
        <p class="text-3xl font-bold" data-testid="correct-word">
          <Meaning ja={word.ja} />
        </p>
        <p class="mt-1 text-lg text-stone-600" lang="en">{word.en}</p>
      {:else}
        <p
          class="text-5xl font-bold break-all"
          lang="en"
          data-testid="correct-word"
        >
          {answer}
        </p>
        <p class="mt-1 text-stone-600">
          {#if normalizeAnswer(answer) !== normalizeAnswer(word.en)}<span
              class="mr-3"
              lang="en">原形 {word.en}</span
            >{/if}<Meaning ja={word.ja} />
        </p>
        {#if kind === "tchoose" && choiceWords.length}
          <p class="mt-1 text-sm text-stone-500" lang="en">
            語群: {choiceWords.map((c) => c.en).join(" / ")}
          </p>
        {/if}
      {/if}
    </div>

    <div
      class="flex min-h-0 flex-1 flex-col items-center justify-center"
      bind:clientWidth={box.w}
      bind:clientHeight={box.h}
    >
      {#if sheet && whole}
        <div
          class="h-full w-full overflow-auto rounded-xl bg-stone-200 p-2"
          data-testid="sheet-whole"
        >
          <div
            class="relative mx-auto bg-white shadow"
            style:width="{Math.max(200, box.w - 16)}px"
            style:height="{Math.max(200, box.w - 16) * sheet.height}px"
          >
            <SheetPaper layout={sheet} answers={sheetAnswers} />
            <div class="absolute inset-0">
              <InkView
                ops={vocabQuiz.pageInk}
                size={Math.max(200, box.w - 16)}
                aspect={sheet.height}
                plain
              />
            </div>
          </div>
        </div>
      {:else if sheet && cropRect}
        <p class="text-xs text-stone-500">自分の手書き（紙面）</p>
        <SheetCrop
          layout={sheet}
          rect={cropRect}
          ops={vocabQuiz.pageInk}
          width={cropWidth}
        />
      {:else if typedHere}
        <p class="text-xs text-stone-500">
          {#if graded === null}
            自分の答え（キーボード。自動では判定できなかったので、○×を付けてください）
          {:else}
            自分の答え（キーボード。自動で○×を付けました。違っていたら付け直せます）
          {/if}
        </p>
        <p
          class="min-h-16 w-full max-w-3xl rounded-xl border-2 border-stone-300 bg-white px-4 py-2 text-center text-4xl break-all"
          lang={kind === "tmean" ? "ja" : "en"}
          data-testid="typed-answer"
        >
          {vocabQuiz.typed[index] || "（未記入）"}
        </p>
      {:else}
        <p class="text-xs text-stone-500">自分の手書き</p>
        <InkView
          ops={vocabQuiz.inks[index] ?? []}
          size={inkWidth}
          aspect={ENGLISH_ASPECT}
          guide={kind === "tmean" ? null : "english"}
        />
      {/if}
    </div>

    {#if sheet}
      <div class="flex flex-wrap items-center gap-2">
        <button class={btn.small} onclick={() => (whole = !whole)}
          >{whole ? "この問題だけ見る" : "紙面全体（赤で解答）"}</button
        >
        <details class="relative" bind:open={menuOpen}>
          <summary
            class="{btn.small} cursor-pointer list-none [&::-webkit-details-marker]:hidden"
            >PDF</summary
          >
          <div
            class="absolute bottom-full left-0 z-20 mb-1 grid w-56 gap-1 rounded-xl border border-stone-300 bg-white p-2 shadow-lg"
          >
            <button
              class={btn.small}
              disabled={pdfBusy}
              onclick={() => download(false)}>解答のPDF</button
            >
            <button
              class={btn.small}
              disabled={pdfBusy}
              onclick={() => download(true)}>書き込み＋解答のPDF</button
            >
          </div>
        </details>
        {#if pdfError}<span class="text-sm text-red-700" role="alert"
            >{pdfError}</span
          >{/if}
      </div>
    {/if}
    {#if !whole}
      <Sentence {word} class="rounded-2xl bg-white p-3" />
    {/if}
  </GradingFrame>
{/if}
