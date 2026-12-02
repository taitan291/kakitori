import js from "@eslint/js";
import ts from "typescript-eslint";
import svelte from "eslint-plugin-svelte";
import globals from "globals";

const restrict = (patterns) => ({
  "no-restricted-imports": ["error", { patterns }],
});

const TYPED = ["src/**/*.ts", "functions/**/*.ts", "scripts/**/*.ts"];

// 依存の向き（設計計画書 4.3）。層ごとに読み込んではいけないもの
const LAYERS = {
  domain: [
    {
      group: ["svelte", "svelte/*"],
      message: "domain は svelte に依存しない",
    },
    {
      group: [
        "**/storage/**",
        "**/state/**",
        "**/screens/**",
        "**/components/**",
        "**/handwriting/**",
      ],
      message: "domain から上の層を読み込まない",
    },
  ],
  storage: [
    {
      group: ["**/state/**", "**/screens/**", "**/components/**"],
      message: "storage から上の層を読み込まない",
    },
  ],
  state: [
    {
      group: ["**/screens/**"],
      message: "state から screens を読み込まない",
    },
  ],
  screens: [],
};

// 漢字（kanji/）と英単語（vocab/）は互いに読み込まず、共通の場所を通す（docs/unify-2026-12.md）
const SUBJECTS = { kanji: "vocab", vocab: "kanji" };
const subjectRules = Object.entries(LAYERS).flatMap(([layer, patterns]) =>
  Object.entries(SUBJECTS).map(([subject, other]) => ({
    files: [`src/${layer}/${subject}/**`],
    rules: restrict([
      ...patterns,
      {
        group: [`**/${other}/**`, `./${other}/**`, `../${other}/**`],
        message: `${subject}/ から ${other}/ を読み込まない（共通の場所に置く）`,
      },
    ]),
  })),
);

export default ts.config(
  { ignores: ["dist/", ".wrangler/", "node_modules/", "coverage/"] },
  js.configs.recommended,
  ...ts.configs.recommended,
  ...svelte.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  // 型情報を使った静的解析（Promise の放置、any の取り扱いなど）
  ...ts.configs.recommendedTypeChecked.map((c) => ({ ...c, files: TYPED })),
  {
    files: TYPED,
    languageOptions: {
      parserOptions: {
        project: ["./tsconfig.json", "./tsconfig.node.json"],
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ["**/*.svelte", "**/*.svelte.ts"],
    languageOptions: { parserOptions: { parser: ts.parser } },
  },
  // 依存の向き（設計計画書 4.3）
  {
    files: ["src/domain/**"],
    rules: restrict(LAYERS.domain),
  },
  {
    files: [
      "src/handwriting/strokes.ts",
      "src/handwriting/renderer.ts",
      "src/handwriting/input.ts",
    ],
    rules: restrict([
      {
        group: ["**/storage/**", "**/state/**", "**/screens/**"],
        message: "handwriting から上の層を読み込まない",
      },
    ]),
  },
  {
    files: ["src/storage/**"],
    rules: restrict(LAYERS.storage),
  },
  {
    files: ["src/state/**"],
    rules: restrict(LAYERS.state),
  },
  ...subjectRules,
);
