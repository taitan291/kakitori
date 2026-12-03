<script lang="ts">
  import { testLabel } from "../../domain/tests";
  import { questions } from "../../state/kanji/questions.svelte";
</script>

<!-- 漢字のテストをしぼっているときに、画面の見出しの横に出す（仕様書 9.6） -->
{#if questions.selectedTests}
  <span
    class="rounded-full bg-stone-200 px-3 py-1 text-sm text-stone-700"
    data-testid="test-badge"
    >{questions.selectedTests.map(testLabel).join("・")}</span
  >
{/if}
