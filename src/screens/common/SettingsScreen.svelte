<script lang="ts">
  import ScreenHeader from "../../components/ScreenHeader.svelte";
  import { onMount } from "svelte";
  import { btn, card } from "../../components/buttons";
  import type { BackupKind } from "../../domain/backup";
  import { PEN_WIDTHS, type PenWidth } from "../../handwriting/strokes";
  import { getLastExportAt } from "../../storage/meta";
  import { requestPersist, type PersistState } from "../../storage/persist";
  import { exportBackup } from "../../state/export";
  import { history } from "../../state/kanji/history.svelte";
  import { vocabHistory } from "../../state/vocab/history.svelte";
  import { routeHash, router } from "../../state/router.svelte";
  import { settings } from "../../state/settings.svelte";
  import ClearDialog from "./ClearDialog.svelte";
  import ImportDialog from "./ImportDialog.svelte";

  const widthLabels: Record<PenWidth, string> = {
    thin: "細い",
    normal: "ふつう",
    thick: "太い",
  };
  let message = $state("");
  let importOpen = $state(false);
  let clearOpen = $state(false);
  let persist = $state<PersistState | null>(null);
  let lastExport = $state({
    kanji: getLastExportAt("kanji"),
    vocab: getLastExportAt("vocab"),
  });

  const persistLabels: Record<PersistState, string> = {
    persisted: "オン",
    "not-persisted":
      "オフ（ホーム画面に追加して開くと、記録が消えにくくなります）",
    unsupported: "このブラウザでは確認できません",
  };

  onMount(async () => {
    void vocabHistory.load().catch(() => {});
    persist = await requestPersist();
  });

  const kindLabels: Record<BackupKind, string> = {
    kanji: "漢字",
    vocab: "英単語",
  };

  async function doExport(kind: BackupKind) {
    const r = await exportBackup([kind]);
    message =
      r === "cancelled" ? "" : `${kindLabels[kind]}の記録を書き出しました。`;
    lastExport = { ...lastExport, [kind]: getLastExportAt(kind) };
  }

  const counts = $derived({
    kanji: history.attempts.length,
    vocab: vocabHistory.attempts.length,
  });
  const when = (d: Date | null) => (d ? d.toLocaleString("ja-JP") : "まだ");
</script>

<div class="mx-auto max-w-2xl space-y-6 p-4 pb-16">
  <ScreenHeader
    title="設定・データ管理"
    back={routeHash(router.settingsFrom)}
  />

  {#if message}<p
      class="rounded-xl bg-emerald-50 p-3 text-emerald-800"
      role="status"
    >
      {message}
    </p>{/if}

  <section class="{card} space-y-4">
    <h2 class="font-bold">手書き</h2>
    <label class="flex min-h-11 items-start gap-3">
      <input
        type="checkbox"
        class="mt-1 size-5 shrink-0"
        checked={settings.value.penOnly}
        onchange={(e) => settings.update({ penOnly: e.currentTarget.checked })}
      />
      <span
        >ペン入力のみ（Apple Pencil）<span class="block text-sm text-stone-500"
          >手のひらや指が触れても線が出ません</span
        ></span
      >
    </label>
    <fieldset class="flex flex-wrap items-center gap-4">
      <legend class="mb-1">ペンの太さ</legend>
      {#each Object.keys(PEN_WIDTHS) as PenWidth[] as w (w)}
        <label class="flex min-h-11 items-center gap-2">
          <input
            type="radio"
            name="pen-width"
            class="size-5"
            checked={settings.value.penWidth === w}
            onchange={() => settings.update({ penWidth: w })}
          />
          {widthLabels[w]}
        </label>
      {/each}
    </fieldset>
    <a href="#/trial" class="text-stone-600 underline">試し書きする</a>
  </section>

  <section class="{card} space-y-2">
    <h2 class="font-bold">採点</h2>
    <label class="flex min-h-11 items-start gap-3">
      <input
        type="checkbox"
        class="mt-1 size-5 shrink-0"
        checked={settings.value.gradeEach}
        onchange={(e) =>
          settings.update({ gradeEach: e.currentTarget.checked })}
      />
      <span
        >1問ずつ採点する<span class="block text-sm text-stone-500"
          >オフのときは、全部書いてからまとめて採点します。紙面の小テストは、いつもまとめて採点です。次の回から変わります。</span
        ></span
      >
    </label>
  </section>

  <section class="{card} space-y-3">
    <h2 class="font-bold">データ</h2>
    <ul class="divide-y divide-stone-200">
      {#each ["kanji", "vocab"] as const as kind (kind)}
        <li class="flex items-center gap-3 py-2" data-testid="data-{kind}">
          <span class="min-w-0 flex-1"
            >{kindLabels[kind]}<span class="ml-2 text-sm text-stone-500"
              >解答 {counts[kind]} 件</span
            ><span class="block text-sm text-stone-500"
              >最後の書き出し: {when(lastExport[kind])}</span
            ></span
          >
          <button
            class={btn.small}
            aria-label="{kindLabels[kind]}のJSONを書き出す"
            onclick={() => doExport(kind)}>書き出す</button
          >
        </li>
      {/each}
    </ul>
    <button class={btn.small} onclick={() => (importOpen = true)}
      >JSONを読み込む（統合）</button
    >
    <p class="text-sm text-stone-600" data-testid="persist">
      データの保護: {persist ? persistLabels[persist] : "確認中…"}
    </p>
  </section>

  <section class="space-y-3 rounded-2xl border border-red-200 bg-white p-4">
    <p class="text-sm text-stone-600">
      解答記録・復習リスト・途中の回を消します。設定と問題データは残ります。
    </p>
    <button
      class="{btn.small} border-red-300 font-bold text-red-700"
      onclick={() => (clearOpen = true)}>統計データをクリア…</button
    >
  </section>

  <section class="text-sm">
    <a href="/logout" class="text-stone-500 underline">ログアウト</a>
  </section>
</div>

<ImportDialog
  open={importOpen}
  onclose={() => (importOpen = false)}
  ondone={(m) => (message = m)}
/>
<ClearDialog
  open={clearOpen}
  onclose={() => (clearOpen = false)}
  ondone={(m) => (message = m)}
/>
