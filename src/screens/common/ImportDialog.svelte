<script lang="ts">
  import { errorText } from "../../domain/format";
  import Dialog from "../../components/Dialog.svelte";
  import { btn } from "../../components/buttons";
  import {
    backupContents,
    collectBackups,
    parseBackup,
    planMerge,
    type BackupData,
    type MergePlan,
    type ParseBackupError,
  } from "../../domain/backup";
  import { history } from "../../state/kanji/history.svelte";
  import {
    vocabHistory,
    type VocabMergePlan,
  } from "../../state/vocab/history.svelte";

  /**
   * JSONの読み込み（統合）。追加される件数と重複件数を見せてから反映する（仕様書 7.4）。
   * 漢字のファイル・英単語のファイル・前の一緒のファイルのどれでも読め、いくつか選んでまとめて読める。
   */
  let {
    open,
    onclose,
    ondone,
  }: { open: boolean; onclose: () => void; ondone: (msg: string) => void } =
    $props();

  /** 読み込んだファイルの名前と中身（漢字・英単語のどちらが入っているか） */
  let files = $state.raw<{ name: string; label: string }[]>([]);
  let plan = $state.raw<MergePlan | null>(null);
  let vocabPlan = $state.raw<VocabMergePlan | null>(null);
  let error = $state("");
  let busy = $state(false);
  let input: HTMLInputElement | undefined = $state();

  const messages: Record<ParseBackupError, string> = {
    "not-json": "JSONファイルとして読めませんでした。",
    format: "このアプリのバックアップファイルではありません。",
    newer:
      "新しい版のアプリで書き出されたファイルです。アプリを更新してください（再読み込み）。",
    invalid: "ファイルの中身が壊れています。",
  };

  function contentLabel(d: BackupData): string {
    const c = backupContents(d);
    if (c.kanji && c.vocab) return "漢字と英単語";
    return c.vocab ? "英単語" : "漢字";
  }

  async function onFile(e: Event) {
    const picked = [...((e.currentTarget as HTMLInputElement).files ?? [])];
    files = [];
    plan = null;
    vocabPlan = null;
    error = "";
    if (picked.length === 0) return;
    const parsed: BackupData[] = [];
    const list: { name: string; label: string }[] = [];
    for (const f of picked) {
      const r = parseBackup(await f.text());
      if (!r.ok) {
        error =
          picked.length > 1
            ? `${f.name}: ${messages[r.error]}`
            : messages[r.error];
        return;
      }
      parsed.push(r.data);
      list.push({ name: f.name, label: contentLabel(r.data) });
    }
    files = list;
    const all = collectBackups(parsed);
    const has = parsed.map(backupContents);
    if (has.some((c) => c.kanji))
      plan = planMerge(
        { sessions: history.sessions, attempts: history.attempts },
        all.kanji,
      );
    if (has.some((c) => c.vocab)) {
      await vocabHistory.load();
      vocabPlan = planMerge(
        { sessions: vocabHistory.sessions, attempts: vocabHistory.attempts },
        all.vocab,
      );
    }
  }

  const added = (p: MergePlan<{ id: string }, { id: string }> | null) =>
    p ? p.newAttempts.length + p.newSessions.length : 0;
  const addCount = $derived(added(plan) + added(vocabPlan));

  async function apply() {
    if (!plan && !vocabPlan) return;
    busy = true;
    try {
      const parts: string[] = [];
      if (plan) {
        await history.merge(plan);
        parts.push(`漢字 ${plan.newAttempts.length} 件`);
      }
      if (vocabPlan) {
        await vocabHistory.merge(vocabPlan);
        parts.push(`英単語 ${vocabPlan.newAttempts.length} 件`);
      }
      ondone(`${parts.join("、")}の解答記録を追加しました。`);
      reset();
    } catch (e) {
      error = `保存できませんでした: ${errorText(e)}`;
    } finally {
      busy = false;
    }
  }

  function reset() {
    files = [];
    plan = null;
    vocabPlan = null;
    error = "";
    if (input) input.value = "";
    onclose();
  }
</script>

<Dialog {open} title="JSONを読み込む（統合）" onclose={reset}>
  <p class="mb-3 text-sm">
    今の記録に足します。同じ記録は2回入りません。漢字と英単語のファイルはまとめて選べます。
  </p>
  <input
    bind:this={input}
    type="file"
    multiple
    accept="application/json,.json"
    onchange={onFile}
    aria-label="バックアップファイル"
    class="block w-full text-sm"
  />
  {#if error}<p class="mt-3 text-red-700" role="alert">{error}</p>{/if}
  {#if plan || vocabPlan}
    <div
      class="mt-3 space-y-1 rounded-xl bg-stone-50 p-3"
      data-testid="import-plan"
    >
      <ul class="text-sm text-stone-600" data-testid="import-files">
        {#each files as f, i (i)}
          <li>{f.name}（{f.label}）</li>
        {/each}
      </ul>
      {#if plan}
        <p data-testid="import-kanji">
          漢字の解答記録: 追加 <strong>{plan.newAttempts.length}</strong> 件 ／
          重複 {plan.duplicatedAttempts} 件
          <span class="text-sm text-stone-500"
            >（回の記録: 追加 {plan.newSessions.length} 件 ／ 重複 {plan.duplicatedSessions}
            件）</span
          >
        </p>
      {/if}
      {#if vocabPlan}
        <p data-testid="import-vocab">
          英単語の解答記録: 追加 <strong>{vocabPlan.newAttempts.length}</strong>
          件 ／ 重複 {vocabPlan.duplicatedAttempts} 件
          <span class="text-sm text-stone-500"
            >（回の記録: 追加 {vocabPlan.newSessions.length} 件 ／ 重複 {vocabPlan.duplicatedSessions}
            件）</span
          >
        </p>
      {/if}
    </div>
  {/if}
  {#snippet actions()}
    <button class={btn.secondary} onclick={reset}>やめる</button>
    <button
      class={btn.primary}
      disabled={(!plan && !vocabPlan) || busy || addCount === 0}
      onclick={apply}
    >
      統合する
    </button>
  {/snippet}
</Dialog>
