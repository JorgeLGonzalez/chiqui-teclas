import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  // .claude/worktrees holds Claude Code worktrees, each a full copy of the repo
  // with its own config; linting the main checkout shouldn't walk into them.
  globalIgnores(['dist', 'coverage', 'playwright-report', 'test-results', '.claude/worktrees']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended, reactHooks.configs.flat.recommended],
    languageOptions: {
      globals: globals.browser,
      // Pin the root so typescript-eslint doesn't stop when another copy of
      // this config is in play (a worktree linted from the main checkout).
      parserOptions: { tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    // The Google Apps Script web app: a plain script, run by Apps Script, not bundled.
    files: ['analytics/**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: {
      sourceType: 'script',
      globals: { SpreadsheetApp: 'readonly', LockService: 'readonly', ContentService: 'readonly' },
    },
  },
  {
    files: ['vite.config.ts', 'eslint.config.js', 'playwright.config.ts', 'e2e/**/*.ts', 'scripts/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
]);
