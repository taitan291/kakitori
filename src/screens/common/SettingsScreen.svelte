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
    persisted: "オン（ブラウザが記録を勝手に消すことはありません）",
    "not-persisted":
      "オフ。ホーム画面に追加して開くと、記録が消えにくくなります",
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

  const when = (d: Date | null) => (d ? d.toLocaleString("ja-JP") : "まだ");
</script>

<div class="mx-auto max-w-2xl space-y-6 p-4 pb-16">
  <ScreenHeader title="設定・データ管理" back="#/" />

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
          >手のひらや指が画面に触れても線が出ません</span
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
          >漢字の出題と、英単語の書いて答えるテストで使います</span
        ></span
      >
    </label>
    <p class="text-sm text-stone-500">
      オンのときは、1問書くごとに「答え合わせ」で正しい答えを見て○×を付けます。オフのときは、全部書いてからまとめて採点します。紙面の小テストは、いつもまとめて採点です。途中の回には効かず、次の回から変わります。
    </p>
  </section>

  <section class="{card} space-y-3">
    <h2 class="font-bold">データ</h2>
    <p class="text-sm text-stone-600">
      解答記録 漢字 {history.attempts.length} 件・英単語 {vocabHistory.attempts
        .length} 件
    </p>
    <p class="text-sm text-stone-600" data-testid="last-export">
      最後の書き出し: 漢字 {when(lastExport.kanji)} ／ 英単語 {when(
        lastExport.vocab,
      )}
    </p>
    <div class="flex flex-wrap gap-2">
      <button class={btn.secondary} onclick={() => doExport("kanji")}
        >漢字のJSONを書き出す</button
      >
      <button class={btn.secondary} onclick={() => doExport("vocab")}
        >英単語のJSONを書き出す</button
      >
      <button class={btn.secondary} onclick={() => (importOpen = true)}
        >JSONを読み込む（統合）</button
      >
    </div>
    <p class="text-sm text-stone-600">
      漢字と英単語は別々のファイルになります。読み込むときは、何個かまとめて選べます。前の、漢字と英単語が一緒のファイルも読めます。
    </p>
    <p class="text-sm text-stone-600" data-testid="persist">
      データの保護: {persist ? persistLabels[persist] : "確認中…"}
    </p>
  </section>

  <section class="space-y-3 rounded-2xl border border-red-200 bg-white p-4">
    <p class="text-sm text-stone-600">
      解答記録・復習リスト・途中の回を消します。設定と問題データは残ります。
    </p>
    <button class={btn.danger} onclick={() => (clearOpen = true)}
      >統計データをクリア…</button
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
