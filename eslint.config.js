import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'

export default tseslint.config(
  {
    ignores: [
      'out',
      'dist',
      'release',
      'node_modules',
      'coverage',
      'playwright-report',
      'test-results',
      // The registration service has its own package, tsconfig and tests.
      'registration-service',
      // Other checkouts of this repository, made by helpers while they work.
      '.claude/worktrees'
    ]
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }]
    }
  },
  {
    files: [
      'src/main/**/*.ts',
      'src/preload/**/*.ts',
      'scripts/**/*.mjs',
      'tests/**/*.ts',
      '*.ts',
      '*.js'
    ],
    languageOptions: { globals: globals.node }
  },
  {
    // Electron's fs treats a .asar file as a folder, so deleting a folder that
    // holds a downloaded app fails (ENOTEMPTY). This stopped Mac updates in 0.11.x.
    files: ['src/main/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: ['fs', 'node:fs', 'fs/promises', 'node:fs/promises'].map((name) => ({
            name,
            importNames: ['rm', 'rmSync', 'rmdir', 'rmdirSync'],
            message:
              "Use removeTree or removeTreeSync from src/main/update/removeTree.ts: Electron's fs cannot delete a folder that holds a .asar file."
          }))
        }
      ]
    }
  },
  {
    // A forgotten await in the main process can lose a save without a word. These two
    // rules need type information, so this block is slower than the rest of the lint.
    files: ['src/main/**/*.ts'],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname }
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error'
    }
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }]
    }
  }
)
