import babelParser from "@babel/eslint-parser";
import reactHooks from "eslint-plugin-react-hooks";
import jsxA11y from "eslint-plugin-jsx-a11y";

// eslint-config-next/typescript-eslint are not used: they refuse TS 7 (see typescript-eslint#10940).
// Babel parses TSX instead; typecheck stays with tsc. Revisit when typescript-eslint supports TS 7.
export default [
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      parser: babelParser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: { presets: ["@babel/preset-typescript", "@babel/preset-react"] },
      },
    },
  },
  reactHooks.configs.flat.recommended,
  jsxA11y.flatConfigs.recommended,
  { ignores: [".next/**"] },
];
