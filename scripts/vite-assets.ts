/**
 * 同梱する文字とアイコンをビルドのときに小さくする Vite のプラグイン（設計書 2「文字とアイコン」）。
 *
 * - notoSansJpSubset: Noto Sans JP（@fontsource-variable/noto-sans-jp）は文字の範囲ごとに 124 個の
 *   woff2 に分かれている。その一つ一つを、このサイトに出る文字（src/ の文言と public/data/ の問題データ）
 *   だけに減らし、unicode-range も使う文字だけにする。使う文字がない範囲のファイルは入れない。
 *   起動してすぐ出る画面の文字は、さらに別の小さいファイル（first-…）に分ける。
 *   字の形・太さの軸（100〜900）・縦書きの字形（vert）は元のまま。
 *   main.ts で `import "virtual:noto-sans-jp.css"` として読む。
 * - materialSymbolsSvgo: Material Symbols の SVG（`?raw` で読むもの）を SVGO で小さくし、
 *   width・height を外して fill="currentColor" と aria-hidden を付ける（Icon.svelte が使う）。
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import subsetFont from "subset-font";
import { optimize } from "svgo";
import type { Plugin } from "vite";
import { stripComments } from "./lib/strip-comments.ts";
import {
  formatUnicodeRange,
  inRanges,
  parseUnicodeRange,
} from "./lib/unicode-range.ts";

const FONT_ID = "virtual:noto-sans-jp.css";
const FONT_PKG = "node_modules/@fontsource-variable/noto-sans-jp";
const CACHE_DIR = "node_modules/.cache/kakitori-fonts";
/** 作り方を変えたら上げる（キャッシュを作り直す） */
const SUBSET_VERSION = "2";

/**
 * 起動してすぐ出る画面の文言。ここに出る文字は別の小さいファイルに分け、初回の起動で読む量を減らす。
 * 漏れた文字があっても、ほかのファイルから読まれるだけで表示は変わらない。
 */
const FIRST_SCREENS = [
  "src/screens/common/TopScreen.svelte",
  "src/screens/kanji/HomeScreen.svelte",
  "src/screens/vocab/HomeScreen.svelte",
  "src/components/LoadGate.svelte",
  "src/components/PendingBanner.svelte",
  "src/components/ScreenHeader.svelte",
  "src/components/TabBar.svelte",
  "src/domain/tests.ts",
  "src/domain/vocab/modes.ts",
];

/** 文言や問題データに書かれていないが、出る文字（打った英字、紙面の①〜⑳、かな） */
const EXTRA_RANGES: readonly (readonly [number, number])[] = [
  [0x20, 0x7e], // ASCII
  [0x2460, 0x2473], // ①〜⑳（紙の小テストの番号。domain/vocab/sheet.ts が作る）
  [0x3040, 0x30ff], // ひらがな・カタカナ
];

function addText(chars: Set<number>, text: string) {
  for (const ch of text) chars.add(ch.codePointAt(0) as number);
}

function addDir(chars: Set<number>, dir: string) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) addDir(chars, path);
    else addText(chars, readFileSync(path, "utf8"));
  }
}

/** このサイトに出る文字 */
function usedChars(root: string): Set<number> {
  const chars = new Set<number>();
  for (const [a, b] of EXTRA_RANGES) for (let c = a; c <= b; c++) chars.add(c);
  addDir(chars, join(root, "src"));
  addText(chars, readFileSync(join(root, "index.html"), "utf8"));
  addDir(chars, join(root, "public/data"));
  return chars;
}

/** 起動してすぐ出る文字（FIRST_SCREENS の、コメントを除いた文言） */
function firstChars(root: string): Set<number> {
  const chars = new Set<number>();
  for (const file of FIRST_SCREENS)
    addText(chars, stripComments(readFileSync(join(root, file), "utf8")));
  return chars;
}

type Face = {
  block: string;
  file: string;
  ranges: ReturnType<typeof parseUnicodeRange>;
};

function readFaces(css: string): Face[] {
  return [...css.matchAll(/@font-face\s*{[^}]*}/g)].map(([block]) => {
    const file = /url\(\.\/files\/([^)]+)\)/.exec(block)?.[1];
    const range = /unicode-range:\s*([^;]+);/.exec(block)?.[1];
    if (!file || !range) throw new Error(`@font-face を読めません: ${block}`);
    return { block, file, ranges: parseUnicodeRange(range) };
  });
}

/** 使う文字だけにした woff2 と CSS を作り、CSS の場所を返す（同じ文字ならキャッシュを使う） */
async function buildFont(root: string, log: (msg: string) => void) {
  const pkgDir = join(root, FONT_PKG);
  const original = join(pkgDir, "index.css");
  if (!existsSync(join(root, "public/data/questions.json"))) {
    // 問題データがまだないときは、減らさずにそのまま使う
    log("public/data がないので、フォントは減らさずに使います");
    return original;
  }
  const chars = usedChars(root);
  const first = firstChars(root);
  const pkgVersion = (
    JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8")) as {
      version: string;
    }
  ).version;
  const key = createHash("sha256")
    .update(`${SUBSET_VERSION}\n${pkgVersion}\n`)
    .update(formatUnicodeRange(chars))
    .update(`\n${formatUnicodeRange(first)}`)
    .digest("hex")
    .slice(0, 16);
  const outDir = join(root, CACHE_DIR, key);
  const cssPath = join(outDir, "noto-sans-jp.css");
  if (existsSync(cssPath)) return cssPath;

  rmSync(join(root, CACHE_DIR), { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const faces = readFaces(readFileSync(original, "utf8"));
  // 範囲が重なるときは、あとに書いた @font-face が先に使われる（CSS Fonts）ので、後ろから割り当てる
  const owner = new Map<number, number>();
  for (const code of chars) {
    for (let i = faces.length - 1; i >= 0; i--) {
      if (inRanges(code, (faces[i] as Face).ranges)) {
        owner.set(code, i);
        break;
      }
    }
  }
  const blocks: string[] = [];
  let before = 0;
  let after = 0;
  let firstSize = 0;
  for (const [i, face] of faces.entries()) {
    const owned = [...owner].filter(([, f]) => f === i).map(([c]) => c);
    const src = readFileSync(join(pkgDir, "files", face.file));
    before += src.length;
    // 起動してすぐ出る文字と、それ以外に分ける
    const parts = [
      { prefix: "first-", codes: owned.filter((c) => first.has(c)) },
      { prefix: "", codes: owned.filter((c) => !first.has(c)) },
    ];
    for (const { prefix, codes } of parts) {
      if (codes.length === 0) continue;
      const out = await subsetFont(src, String.fromCodePoint(...codes), {
        targetFormat: "woff2",
      });
      after += out.length;
      if (prefix) firstSize += out.length;
      writeFileSync(join(outDir, prefix + face.file), out);
      blocks.push(
        face.block
          .replace(/url\(\.\/files\//, `url(./${prefix}`)
          .replace(
            /unicode-range:\s*[^;]+;/,
            `unicode-range: ${formatUnicodeRange(codes)};`,
          ),
      );
    }
  }
  writeFileSync(
    cssPath,
    `/* Noto Sans JP（${pkgVersion}）を、このサイトに出る ${chars.size} 文字だけに減らしたもの（scripts/vite-assets.ts が作る） */\n` +
      blocks.join("\n"),
  );
  const kb = (n: number) => `${Math.round(n / 1024)} KB`;
  log(
    `Noto Sans JP: ${faces.length} 個 ${kb(before)} → ${blocks.length} 個 ${kb(after)}（${chars.size} 文字。うち起動してすぐ出る文字 ${kb(firstSize)}）`,
  );
  return cssPath;
}

export function notoSansJpSubset(): Plugin {
  let root = process.cwd();
  let log = (msg: string) => console.log(msg);
  let built: Promise<string> | undefined;
  return {
    name: "kakitori:noto-sans-jp-subset",
    enforce: "pre",
    config() {
      // 小さくしたフォントを CSS に埋め込まない（埋め込むと、使わない文字の分まで最初に読み込む）
      return {
        build: {
          assetsInlineLimit: (file: string) =>
            file.endsWith(".woff2") ? false : undefined,
        },
      };
    },
    configResolved(config) {
      root = config.root;
      log = (msg) => config.logger.info(msg, { timestamp: true });
    },
    resolveId(id) {
      if (id !== FONT_ID) return null;
      built ??= buildFont(root, log);
      return built;
    },
  };
}

export function materialSymbolsSvgo(): Plugin {
  return {
    name: "kakitori:material-symbols-svgo",
    enforce: "pre",
    load(id) {
      const m = /^(.+\/@material-symbols\/.+\.svg)\?raw$/.exec(id);
      if (!m?.[1]) return null;
      const { data } = optimize(readFileSync(m[1], "utf8"), {
        multipass: true,
        plugins: [
          "preset-default",
          "removeDimensions",
          "removeXMLNS",
          {
            name: "addAttributesToSVGElement",
            params: {
              attributes: [{ fill: "currentColor" }, { "aria-hidden": "true" }],
            },
          },
        ],
      });
      return `export default ${JSON.stringify(data)};`;
    },
  };
}
