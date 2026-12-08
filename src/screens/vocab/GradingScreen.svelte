<script lang="ts">
  import GradingFrame from "../../components/GradingFrame.svelte";
  import InkView from "../../handwriting/InkView.svelte";
  import { ENGLISH_ASPECT } from "../../handwriting/guides";
  import { router } from "../../state/router.svelte";
  import { btn } from "../../components/buttons";
  import { vocabWords } from "../../state/vocab/words.svelte";
  import { vocabQuiz } from "../../state/vocab/quiz.svelte";
  import CorrectAnswer from "./CorrectAnswer.svelte";
  import OwnAnswer from "./OwnAnswer.svelte";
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
  <GradingFrame
    quiz={vocabQuiz}
    onconfirmed={() => router.go("en/result")}
    class="mx-auto max-w-5xl"
  >
    <CorrectAnswer {word} {kind} choices={choiceWords} />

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
      {:else}
        <OwnAnswer {index} width={inkWidth} />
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
  </GradingFrame>
{/if}
