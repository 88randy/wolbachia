// ESLint flat config for the whole monorepo (JS/TS only; Python lives in backend/pyproject.toml).
// Rules and their rationale: docs/engineering-rules.md.
import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import i18next from "eslint-plugin-i18next";
import jsxA11y from "eslint-plugin-jsx-a11y";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import reactNative from "eslint-plugin-react-native";
import globals from "globals";
import tseslint from "typescript-eslint";

const TS_FILES = ["**/*.{ts,tsx,mts,cts}"];
// `web/harness/**` is dev-only demo code (no user copy, never built), treated like test code.
const TEST_FILES = [
  "**/*.test.{ts,tsx}",
  "**/*.spec.{ts,tsx}",
  "**/__tests__/**",
  "web/harness/**",
  "mobile/preview/**",
];
const WEB = "web/**";
const MOBILE = "mobile/**";

// Direct HTTP clients are only allowed inside packages/api-client.
const HTTP_CLIENT_MODULES = [
  "axios",
  "got",
  "ky",
  "ofetch",
  "superagent",
  "node-fetch",
  "cross-fetch",
  "undici",
].map((name) => ({
  name,
  message: "Network access goes through packages/api-client only.",
}));

// `no-restricted-imports` is not merged across config blocks (the last block wins),
// so each scope builds its complete option object here.
function restrictedImports(forbiddenGroups = [], additionalPaths = []) {
  return [
    "error",
    {
      paths: [...HTTP_CLIENT_MODULES, ...additionalPaths],
      patterns: forbiddenGroups,
    },
  ];
}

const NO_CROSS_APP_IMPORT = (app, other) => [
  {
    group: [`**/${other}/**`, `@wolbachia/${other}`, `@wolbachia/${other}/**`],
    message: `${app}/ must not import ${other}/. Shared code goes to packages/.`,
  },
];

// Raw colors (hex, rgb/hsl/oklch functions) and arbitrary px values (`text-[13px]`, `w-[320px]`)
// in class strings and inline styles. Tokens and Tailwind theme scales replace them.
const RAW_STYLE_VALUE = String.raw`/#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?|oklch)\(|\[[^\]]*\d+px[^\]]*\]/`;
const RAW_STYLE_MESSAGE =
  "Use token-backed Tailwind classes (packages/tokens via styles/tailwind.css), not raw colors or px values.";
const UI_TOKEN_GUARDS = [
  `JSXAttribute[name.name='className'] Literal[value=${RAW_STYLE_VALUE}]`,
  `JSXAttribute[name.name='className'] TemplateElement[value.raw=${RAW_STYLE_VALUE}]`,
  `JSXAttribute[name.name='style'] Literal[value=${RAW_STYLE_VALUE}]`,
  `CallExpression[callee.name=/^(cn|cva)$/] Literal[value=${RAW_STYLE_VALUE}]`,
].map((selector) => ({ selector, message: RAW_STYLE_MESSAGE }));

// One status vocabulary (#448): a state renders with <StatusBadge domain state> from
// packages/i18n/src/status.ts. A pill's tone is a literal (non-state label) or a registry value,
// never a ternary or a local tone map.
const STATUS_MESSAGE =
  "Render states with <StatusBadge domain state> and add the state to STATUS_REGISTRY (packages/i18n/src/status.ts); no tone ternaries or local tone maps.";
const STATUS_GUARDS = [
  "JSXOpeningElement[name.name='StatusPill'] > JSXAttribute[name.name='tone'] > JSXExpressionContainer > :matches(ConditionalExpression, LogicalExpression, MemberExpression[computed=true])",
  "VariableDeclarator[id.name=/(^|_)TONES?$/]",
].map((selector) => ({ selector, message: STATUS_MESSAGE }));

// Primitives retired by #448: one badge (ui/StatusPill via kit/StatusBadge), one skeleton
// (ui/Skeleton), one empty state (ui/EmptyState), toasts through ui/ToastProvider.
const RETIRED_PRIMITIVES = [
  {
    group: ["@/components/ui/badge", "@/components/ui/empty", "@/components/ui/skeleton"],
    message:
      "Retired duplicate (#448): use kit/StatusBadge (or ui/StatusPill for non-state labels), ui/Skeleton and ui/EmptyState.",
  },
];

export default defineConfig([
  globalIgnores([
    "**/node_modules/**",
    "**/dist/**",
    "**/build/**",
    "**/coverage/**",
    ".claude/**",
    "design/**", // external design export, not our code
    "packages/api-client/src/generated/**", // generated from OpenAPI, never edited by hand
    "backend/**", // Python, linted by ruff
    "spikes/**", // throwaway proofs of concept with their own dependencies (#27)
  ]),

  // Base rules for every JS/TS file.
  {
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    extends: [js.configs.recommended],
    languageOptions: {
      globals: { ...globals.es2022 },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      complexity: ["error", 10],
      "max-depth": ["error", 2],
      "max-params": ["error", 3],
      "max-lines-per-function": ["error", { max: 30, skipBlankLines: true, skipComments: true }],
      "no-restricted-imports": restrictedImports(),
      "no-restricted-globals": [
        "error",
        { name: "fetch", message: "Network access goes through packages/api-client only." },
        {
          name: "XMLHttpRequest",
          message: "Network access goes through packages/api-client only.",
        },
      ],
      "no-restricted-properties": [
        "error",
        ...["window", "globalThis", "self"].map((object) => ({
          object,
          property: "fetch",
          message: "Network access goes through packages/api-client only.",
        })),
      ],
    },
  },

  // TypeScript: strict + type-aware. The nearest tsconfig.json of each workspace is used.
  {
    files: TS_FILES,
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
    },
  },

  // Hooks rules are harmless outside React, so they apply to every TS file.
  {
    files: TS_FILES,
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },

  // Plain JS config files (eslint.config.mjs, etc.) have no tsconfig.
  {
    files: ["**/*.{js,mjs,cjs}"],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: { ...globals.node } },
  },

  // Tests: describe() blocks wrap many cases and are not "functions that do one thing".
  {
    files: TEST_FILES,
    rules: { "max-lines-per-function": "off" },
  },

  // Everything except the generated-client package must not use HTTP clients.
  // (packages/api-client is the only place allowed to call fetch or an HTTP library.)
  {
    files: ["packages/api-client/**"],
    rules: {
      "no-restricted-imports": "off",
      "no-restricted-globals": "off",
      "no-restricted-properties": "off",
    },
  },

  // React (web and mobile only): scoped so packages without React do not need the plugin.
  {
    files: [`${WEB}/*.{jsx,tsx}`, `${MOBILE}/*.{jsx,tsx}`],
    extends: [react.configs.flat.recommended, react.configs.flat["jsx-runtime"]],
    settings: { react: { version: "detect" } },
  },

  // web/: no imports from mobile/, accessibility rules, browser globals.
  {
    files: [`${WEB}/*.{ts,tsx,js,jsx,mjs}`],
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      "no-restricted-imports": restrictedImports([
        ...NO_CROSS_APP_IMPORT("web", "mobile"),
        ...RETIRED_PRIMITIVES,
      ]),
      "no-alert": "error",
    },
  },
  {
    files: [`${WEB}/*.{jsx,tsx}`],
    extends: [jsxA11y.flatConfigs.recommended],
  },

  // mobile/: no imports from web/, inline-style and color-literal rules.
  {
    files: [`${MOBILE}/*.{ts,tsx,js,jsx,mjs}`],
    rules: {
      "no-restricted-imports": restrictedImports(NO_CROSS_APP_IMPORT("mobile", "web"), [
        {
          name: "react-native",
          importNames: ["Alert", "default", "ScrollView", "FlatList"],
          message: "Use in-app feedback and shared AppScrollView/AppFlatList indicators (#203).",
        },
      ]),
    },
  },
  // Hermes lacks these Intl APIs while Jest (Node) has them, so tests cannot catch a crash (#426).
  {
    files: ["mobile/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "MemberExpression[object.name='Intl'][property.name=/^(RelativeTimeFormat|ListFormat|PluralRules|Segmenter|DisplayNames)$/]",
          message:
            "Hermes does not provide this Intl API (it crashes on device while Jest passes). Use packages/i18n keys instead (#426).",
        },
      ],
    },
  },
  {
    files: [`${MOBILE}/*.{jsx,tsx}`],
    plugins: { "react-native": reactNative },
    rules: {
      "react-native/no-inline-styles": "error",
      "react-native/no-color-literals": "error",
    },
  },

  {
    files: ["mobile/src/ui/AppScrollView.tsx", "mobile/src/ui/AppFlatList.tsx"],
    rules: {
      "no-restricted-imports": restrictedImports(NO_CROSS_APP_IMPORT("mobile", "web"), [
        {
          name: "react-native",
          importNames: ["Alert", "default"],
          message: "Use in-app feedback, never native dialogs.",
        },
      ]),
    },
  },

  {
    files: ["mobile/preview/*.{jsx,mjs}"],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: { "react/prop-types": "off" },
  },

  // User-facing text in JSX must come from i18n keys (packages/i18n), never literals.
  {
    files: [`${WEB}/*.{jsx,tsx}`, `${MOBILE}/*.{jsx,tsx}`],
    ignores: TEST_FILES,
    plugins: { i18next },
    rules: {
      "i18next/no-literal-string": ["error", { mode: "jsx-text-only" }],
    },
  },

  // Page templates, hub pages (declarative card lists) and area route modules read as data.
  {
    files: [
      "web/src/components/templates/**",
      "web/src/**/*Home.tsx",
      "web/src/settings/SettingsPage.tsx",
      "web/src/**/routes.tsx",
      "web/src/data-table/Filter*.tsx",
      "web/src/data-table/QuickFilter.tsx",
      "web/src/catalogs/CatalogTabs.tsx",
      "web/src/centers/CenterSelector.tsx",
    ],
    rules: { "max-lines-per-function": "off", complexity: "off", "max-params": "off" },
  },

  // UI kit guards (docs/ui-kit/README.md): colors, sizes and spacing come only from packages/tokens
  // through Tailwind theme variables, and files stay small. Existing violations live in
  // eslint-suppressions.json and must not grow.
  {
    files: ["web/src/**/*.{ts,tsx}"],
    ignores: TEST_FILES,
    rules: {
      "max-lines": ["error", { max: 250, skipBlankLines: true, skipComments: true }],
      "no-restricted-syntax": ["error", ...UI_TOKEN_GUARDS, ...STATUS_GUARDS],
    },
  },

  // shadcn/ui components are vendored from the registry (CLI 4.23.0): keep them close to upstream.
  // They are presentational only; user copy still comes in through props from packages/i18n.
  {
    files: ["web/src/components/ui/**"],
    rules: {
      "max-lines-per-function": "off",
      "react/prop-types": "off",
      "@typescript-eslint/no-unnecessary-condition": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/restrict-template-expressions": "off",
      "@typescript-eslint/no-unnecessary-type-assertion": "off",
      "@typescript-eslint/prefer-nullish-coalescing": "off",
      "jsx-a11y/heading-has-content": "off",
      "jsx-a11y/anchor-has-content": "off",
    },
  },
]);
