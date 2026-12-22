/**
 * ソース（.ts・.svelte）のコメントを、だいたい取り除く。画面に出る文字を数えるためのもの（scripts/vite-assets.ts）。
 * 文字列の中の "//"（URL など）から行の終わりまでも消えることがある。
 */
export function stripComments(source: string): string {
  return source
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");
}
