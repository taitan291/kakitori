<script lang="ts">
  import { testLabel, type RoundGroup } from "../../domain/tests";

  /** 回の選択肢（select の中に置く）。定期テストごとに区切る。テストが1つだけなら区切らない */
  let { groups }: { groups: RoundGroup[] } = $props();
</script>

{#snippet options(rounds: readonly number[])}
  {#each rounds as r (r)}<option value={r}>第{r}回</option>{/each}
{/snippet}

{#if groups.length > 1}
  {#each groups as g (g.test?.id ?? "")}
    <optgroup label={g.test ? testLabel(g.test) : "その他の回"}>
      {@render options(g.rounds)}
    </optgroup>
  {/each}
{:else}
  {@render options(groups.flatMap((g) => g.rounds))}
{/if}
