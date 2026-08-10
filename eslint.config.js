import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'

export default tseslint.config(
  {
    ignores: [
      'dist',
      '.output',
      '.vercel',
      '.nitro',
      '.tanstack',
      'node_modules',
      'src/routeTree.gen.ts',
      'coverage',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
    },
  },
  // The game engine is the single source of game rules and must stay pure:
  // no React, no Firebase, no browser or Node APIs. Enforced, not just intended.
  {
    files: ['src/game/**/*.ts'],
    ignores: ['src/game/**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react-*',
                '@tanstack/*',
                'firebase',
                'firebase/*',
                'firebase-admin',
                'firebase-admin/*',
                'node:*',
                '@/lib/*',
                '@/server/*',
                '@/components/*',
                '@/features/*',
                '@/hooks/*',
              ],
              message:
                'src/game must remain a pure, dependency-free engine. Move this code to an adapter layer.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'window', message: 'src/game must not touch browser APIs.' },
        { name: 'document', message: 'src/game must not touch browser APIs.' },
        { name: 'localStorage', message: 'src/game must not touch browser APIs.' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.object.name='Math'][callee.property.name='random']",
          message: 'The engine must be deterministic. Inject a seeded RNG instead.',
        },
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: 'The engine must be deterministic. Inject timestamps from the caller.',
        },
        {
          selector: "NewExpression[callee.name='Date']",
          message: 'The engine must be deterministic. Inject timestamps from the caller.',
        },
      ],
    },
  },
  {
    files: ['**/*.test.{ts,tsx}', 'tests/**/*.{ts,tsx}'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
)
