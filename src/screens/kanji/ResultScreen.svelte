<script lang="ts">
  import FuruText from "./FuruText.svelte";
  import { btn } from "../../components/buttons";
  import { wrongQuestionIds } from "../../domain/quiz-session";
  import { shuffle } from "../../domain/random";
  import { kanjiQuiz } from "../../state/kanji/quiz.svelte";
  import { launcher } from "../../state/launcher.svelte";
  import { practicePlan } from "../../state/kanji/practice-plan.svelte";
  import { questions } from "../../state/kanji/questions.svelte";
  import { router } from "../../state/router.svelte";

  const quiz = $derived(
    kanjiQuiz.quiz?.phase === "confirmed" ? kanjiQuiz.quiz : null,
  );
  const wrong = $derived(quiz ? wrongQuestionIds(quiz) : []);
  const total = $derived(quiz?.questionIds.length ?? 0);
  const summary = $derived.by(() => {
    const rate = total ? Math.round(((total - wrong.length) / total) * 100) : 0;
    return `正答率 ${rate}%・${wrong.length ? `${wrong.length}問を間違えました` : "全問正解です"}`;
  });

  $effect(() => {
    if (kanjiQuiz.route !== "result") router.go(kanjiQuiz.route, true);
  });

  /** 間違えた問題だけで、すぐに次の回を始める（仕様書 6.2） */
  async function retryWrong() {
    if (!quiz || wrong.length === 0) return;
    const ids = shuffle(wrong, Math.random);
    await launcher.launch(ids, quiz.mode, quiz.range);
  }

  /** 間違えた問題を、見ながら書いて練習してから解き直す */
  function practiceThenRetry() {
    if (!quiz || wrong.length === 0) return;
    practicePlan.set({
      kind: "retry",
      questionIds: [...wrong],
      retry: {
        questionIds: shuffle(wrong, Math.random),
        mode: quiz.mode,
        ...(quiz.range ? { range: quiz.range } : {}),
      },
    });
    kanjiQuiz.close();
    router.go("practice");
  }

  function home() {
    kanjiQuiz.close();
    router.go("home");
  }
</script>

{#if quiz}
  <div class="mx-auto max-w-2xl space-y-5 p-4 pb-16">
    <div class="rounded-2xl border-2 border-stone-900 bg-white p-5 text-center">
      <p class="text-sm text-stone-500">
        {quiz.mode === "review" ? "復習の結果" : "結果"}
      </p>
      <p class="text-5xl font-black" data-testid="score">
        {total - wrong.length}
        <span class="text-xl text-stone-500">/ {total} 問 正解</span>
      </p>
      <p>{summary}</p>
    </div>

    {#if wrong.length}
      <section>
        <h2 class="mb-2 text-lg font-bold">間違えた問題（{wrong.length}問）</h2>
        <ul
          class="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white"
        >
          {#each wrong as id (id)}
            {@const q = questions.get(id)}
            {#if q}
              <li class="flex items-center gap-4 p-3">
                <span class="min-w-20 font-serif text-2xl font-bold"
                  >{q.kanji}</span
                >
                <FuruText furu={q.furu} yomi={q.yomi} class="text-base" />
              </li>
            {/if}
          {/each}
        </ul>
      </section>
    {/if}

    <div class="grid gap-3">
      {#if wrong.length}
        <button class={btn.primary} onclick={practiceThenRetry}
          >間違えた問題を練習してからもう一度</button
        >
        <button class={btn.secondary} onclick={retryWrong}
          >練習せずにもう一度</button
        >
      {/if}
      <button class={wrong.length ? btn.secondary : btn.primary} onclick={home}
        >漢字のホームへ</button
      >
    </div>
  </div>
{/if}
