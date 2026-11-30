import js from "@eslint/js";
import nextPlugin from "eslint-config-next";
import prettier from "eslint-config-prettier";
import checkFile from "eslint-plugin-check-file";
import lodash from "eslint-plugin-lodash";
import prettierPlugin from "eslint-plugin-prettier";
import promise from "eslint-plugin-promise";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import unusedImports from "eslint-plugin-unused-imports";

const config = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "design/**",
      "public/**",
      "next-env.d.ts",
      // Declaration-only twins of runtime .mjs files; the unused-imports
      // rule crashes on their function signatures.
      "**/*.d.mts",
    ],
  },
  js.configs.recommended,
  ...nextPlugin,
  prettier,
  {
    plugins: {
      "check-file": checkFile,
      lodash,
      prettier: prettierPlugin,
      promise,
      "simple-import-sort": simpleImportSort,
      "unused-imports": unusedImports,
    },
    rules: {
      quotes: ["warn", "double", { avoidEscape: true }],
      "check-file/filename-naming-convention": [
        "error",
        { "**/*.{ts,tsx,mjs}": "KEBAB_CASE" },
        { ignoreMiddleExtensions: true },
      ],
      "check-file/folder-naming-convention": [
        "error",
        { "src/!(app)/**/": "KEBAB_CASE" },
      ],
      "lodash/import-scope": ["error", "member"],
      "lodash/chain-style": ["error", "explicit"],
      "max-depth": ["error", 3],
      "no-console": "warn",
      "no-undef": "off",
      "no-unused-vars": "off",
      "unused-imports/no-unused-imports": "warn",
      "unused-imports/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "simple-import-sort/imports": "warn",
      "react/jsx-curly-brace-presence": [
        "warn",
        { props: "never", children: "never" },
      ],
      "react/no-danger": "error",
      "promise/catch-or-return": "error",
      "promise/no-multiple-resolved": "error",
      "prettier/prettier": "error",
    },
  },
  {
    // Ported from idaria-core; kept in sync with core rather than reworked.
    files: ["src/lib/core/**"],
    rules: {
      "max-depth": "off",
      "no-console": "off",
      "promise/catch-or-return": "off",
      "promise/no-multiple-resolved": "off",
      "react/no-danger": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/refs": "off",
      "react-hooks/purity": "off",
      "no-empty": "off",
      "no-control-regex": "off",
      "no-useless-escape": "off",
      "unused-imports/no-unused-vars": "off",
    },
  },
];

export default config;
