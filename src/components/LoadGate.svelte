<script lang="ts">
  import type { Snippet } from "svelte";
  import { btn } from "./buttons";

  /** データを読み込むまでの表示と、読み込めなかったときの表示（漢字・英単語で共通） */
  interface Props {
    /** 読み込めなかったときの説明（空なら問題なし） */
    error: string;
    /** 例: "英単語のデータを読み込めませんでした" */
    errorTitle: string;
    ready: boolean;
    children: Snippet;
  }
  let { error, errorTitle, ready, children }: Props = $props();
</script>

{#if error}
  <main class="p-6">
    <p class="text-red-700" role="alert">{errorTitle}: {error}</p>
    <button class="{btn.secondary} mt-4" onclick={() => location.reload()}
      >再読み込み</button
    >
  </main>
{:else if !ready}
  <main class="flex min-h-full items-center justify-center p-6 text-stone-500">
    読み込み中…
  </main>
{:else}
  {@render children()}
{/if}
