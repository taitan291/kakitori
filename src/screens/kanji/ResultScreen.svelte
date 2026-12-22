<script lang="ts">
  import FuruText from "./FuruText.svelte";
  import ResultScore from "../../components/ResultScore.svelte";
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
  /** 点数のカードの上に出す、何をしたか */
  const title = $derived(quiz?.mode === "review" ? "漢字・復習" : "漢字・出題");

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
    <ResultScore {title} correct={total - wrong.length} {total} />

    {#if wrong.length}
      <section>
        <h2 class="mb-2 text-lg font-bold">× の問題（{wrong.length}）</h2>
        <ul
          class="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white"
        >
          {#each wrong as id, i (id)}
            {@const q = questions.get(id)}
            {#if q}
              <li
                class="flex animate-rise items-center gap-4 p-3"
                style:animation-delay="{Math.min(i, 10) * 30}ms"
              >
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
        <button class={btn.primary} onclick={retryWrong}>× だけもう一度</button>
        <button class={btn.secondary} onclick={practiceThenRetry}
          >× を練習してからもう一度</button
        >
      {/if}
      <button class={wrong.length ? btn.secondary : btn.primary} onclick={home}
        >ホーム</button
      >
    </div>
  </div>
{/if}
