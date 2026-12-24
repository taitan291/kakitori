<script lang="ts">
  import Dialog from "../../components/Dialog.svelte";
  import { btn } from "../../components/buttons";
  import type { BackupKind } from "../../domain/backup";
  import { kanjiQuiz } from "../../state/kanji/quiz.svelte";
  import { exportBackup } from "../../state/export";
  import { history } from "../../state/kanji/history.svelte";
  import { vocabHistory } from "../../state/vocab/history.svelte";
  import { vocabQuiz } from "../../state/vocab/quiz.svelte";

  /** 統計データをクリア（仕様書 7.7）: 書き出しの案内 →「クリア」と入力 → 削除 */
  let {
    open,
    onclose,
    ondone,
  }: { open: boolean; onclose: () => void; ondone: (msg: string) => void } =
    $props();

  let typed = $state("");
  let busy = $state(false);
  let exported = $state(false);
  /** 消すもの（仕様書 7.7、13.7） */
  let target = $state<"kanji" | "vocab" | "both">("both");
  const targetLabels = {
    both: "漢字と英単語の両方",
    kanji: "漢字だけ",
    vocab: "英単語だけ",
  } as const;

  /** 消すものの記録を先に書き出す（両方なら漢字と英単語の2つのファイル） */
  async function doExport() {
    const kinds: BackupKind[] =
      target === "both" ? ["kanji", "vocab"] : [target];
    exported = (await exportBackup(kinds)) !== "cancelled";
  }

  async function clear() {
    if (typed !== "クリア") return;
    busy = true;
    try {
      if (target !== "vocab") {
        await history.clear();
        await kanjiQuiz.discard();
      }
      if (target !== "kanji") {
        await vocabHistory.clear();
        await vocabQuiz.discard();
      }
      ondone(`統計データ（${targetLabels[target]}）をクリアしました。`);
      close();
    } finally {
      busy = false;
    }
  }

  function close() {
    typed = "";
    exported = false;
    target = "both";
    onclose();
  }
</script>

<Dialog {open} title="統計データをクリア" onclose={close}>
  <p class="mb-2">
    解答記録、回の記録、復習リスト、途中の回の手書きを消します。設定と問題データは残ります。
  </p>
  <fieldset class="mb-3 flex flex-wrap gap-x-4">
    <legend class="mb-1 text-sm">消すもの</legend>
    {#each Object.entries(targetLabels) as [k, label] (k)}
      <label class="flex min-h-11 items-center gap-2">
        <input
          type="radio"
          name="clear-target"
          class="size-5"
          value={k}
          bind:group={target}
          onchange={() => (exported = false)}
        />
        {label}
      </label>
    {/each}
  </fieldset>
  <p class="mb-3 font-bold text-red-700">
    書き出したJSONがなければ、元に戻せません。
  </p>
  <div class="mb-3 flex items-center gap-3">
    <button class={btn.secondary} onclick={doExport}>先にJSONを書き出す</button>
    {#if exported}<span class="text-emerald-700">書き出しました</span>{/if}
  </div>
  <label class="block">
    確認のため「クリア」と入力してください
    <input
      bind:value={typed}
      class="mt-1 min-h-11 w-full rounded-lg border border-stone-300 px-3 text-lg"
      aria-label="確認の入力"
    />
  </label>
  {#snippet actions()}
    <button class={btn.secondary} onclick={close}>やめる</button>
    <button
      class={btn.danger}
      disabled={typed !== "クリア" || busy}
      onclick={clear}>クリアする</button
    >
  {/snippet}
</Dialog>
