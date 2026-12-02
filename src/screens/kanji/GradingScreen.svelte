<script lang="ts">
  import GradingFrame from "../../components/GradingFrame.svelte";
  import { kanjiQuiz } from "../../state/kanji/quiz.svelte";
  import { questions } from "../../state/kanji/questions.svelte";
  import { router } from "../../state/router.svelte";
  import GradingCard from "./GradingCard.svelte";

  /** 漢字の自己採点（仕様書 4.1）。枠は英単語と共通の GradingFrame */
  const index = $derived(kanjiQuiz.quiz?.index ?? 0);
  const question = $derived(
    questions.get(kanjiQuiz.quiz?.questionIds[index] ?? ""),
  );

  $effect(() => {
    if (kanjiQuiz.route !== "grading") router.go(kanjiQuiz.route, true);
  });
</script>

{#if question}
  <GradingFrame quiz={kanjiQuiz} onconfirmed={() => router.go("result")}>
    <GradingCard {question} ops={kanjiQuiz.inks[index] ?? []} />
  </GradingFrame>
{/if}
