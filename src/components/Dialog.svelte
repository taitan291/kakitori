<script lang="ts">
  import type { Snippet } from "svelte";

  /**
   * 確認の窓。ブラウザの <dialog> を使い、開いている間はキーボードの操作も窓の中だけにする。
   * Esc は「やめる」と同じ（onclose）。閉じたら、開く前に操作していた所へ戻す。
   */
  interface Props {
    open: boolean;
    title: string;
    /** 何もせずに閉じる（Esc を押したとき） */
    onclose: () => void;
    children?: Snippet;
    actions: Snippet;
  }
  let { open, title, onclose, children, actions }: Props = $props();

  function modal(node: HTMLDialogElement) {
    const before = document.activeElement;
    node.showModal();
    // 最初のボタンに合わせると、窓を開いた Enter でそのまま押されることがあるので、窓そのものに合わせる
    node.focus();
    return {
      destroy() {
        if (before instanceof HTMLElement && before.isConnected)
          before.focus({ preventScroll: true });
      },
    };
  }

  function onCancel(e: Event) {
    // ファイル選びをやめたときの cancel もここに届くので、窓の Esc だけを見る
    if (e.target !== e.currentTarget) return;
    e.preventDefault();
    onclose();
  }
</script>

{#if open}
  <dialog
    use:modal
    tabindex="-1"
    class="m-auto w-[calc(100%-2rem)] max-w-md animate-fade rounded-2xl bg-white p-5 text-inherit shadow-xl outline-none backdrop:bg-black/40"
    aria-labelledby="dialog-title"
    oncancel={onCancel}
    {onclose}
  >
    <h2 id="dialog-title" class="mb-3 text-lg font-bold">{title}</h2>
    {#if children}<div class="mb-4 text-stone-700">
        {@render children()}
      </div>{/if}
    <div class="flex flex-wrap justify-end gap-2">{@render actions()}</div>
  </dialog>
{/if}
