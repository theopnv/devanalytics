import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import { complexityRule } from './scripts/eslint-complexity.mts';

export default defineConfig([
  {
    ignores: ['node_modules/**', '.wrangler/**', '.backfill/**', 'action/dist/**', '**/generated/**', 'worker-configuration.d.ts', 'graft/**', '.claude/**', 'examples/**'],
  },
  {
    files: ['**/*.{ts,mts}'],
    extends: [js.configs.recommended, tseslint.configs.strict],
    languageOptions: {
      parserOptions: {
        tsconfigRootDir: import.meta.dirname,
        projectService: true,
      },
    },
    plugins: { local: { rules: { complexity: complexityRule } } },
    rules: {
      curly: ['error', 'all'],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-floating-promises': 'error',
      'local/complexity': ['error', { cognitive: 15, cyclomatic: 10 }],
    },
  },
  {
    files: ['**/*.test.{ts,mts}'],
    rules: {
      'local/complexity': 'off',
    },
  },
]);
