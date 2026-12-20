// HumanHaunt lint rules: the definition of quality code in this repo.
// Every rule here is an error; `pnpm lint` runs with --max-warnings=0.
// Relaxing a rule is a team decision: change it here with a justification, never inline.

import eslintComments from '@eslint-community/eslint-plugin-eslint-comments/configs';
import eslintReact from '@eslint-react/eslint-plugin';
import js from '@eslint/js';
import vitest from '@vitest/eslint-plugin';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import importX from 'eslint-plugin-import-x';
import promise from 'eslint-plugin-promise';
import reactHooks from 'eslint-plugin-react-hooks';
import regexp from 'eslint-plugin-regexp';
import sonarjs from 'eslint-plugin-sonarjs';
import unicorn from 'eslint-plugin-unicorn';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const TS_FILES = ['**/*.{ts,tsx}'];
const TEST_FILES = ['**/test/**/*.{ts,tsx}', '**/testing/**/*.{ts,tsx}', '**/*.test.{ts,tsx}'];
const PACKAGE_SRC = ['packages/*/src/**/*.ts'];
const MOBILE = 'apps/mobile';

/** Imports that are banned everywhere. Area-specific restrictions extend this list. */
const BASE_RESTRICTED_PATTERNS = [
  {
    group: ['@humanhaunt/*/src', '@humanhaunt/*/src/*'],
    message:
      'Import workspace packages through their public entry point (e.g. "@humanhaunt/core").',
  },
  {
    group: ['**/packages/*', '**/apps/*'],
    message: 'Never reach across workspaces with relative paths. Depend on the package instead.',
  },
];

/**
 * Builds a `no-restricted-imports` rule. Flat config replaces (does not merge) a rule's options
 * when several blocks match a file, so every area must restate the base restrictions.
 */
function restrictImports({ patterns = [] } = {}) {
  return ['error', { patterns: [...BASE_RESTRICTED_PATTERNS, ...patterns] }];
}

const uiFrameworkBan = (who) => ({
  group: ['react', 'react-native', 'react-native-*', 'expo', 'expo-*', '@expo/*'],
  message: `${who} must stay platform-agnostic: no React, React Native or Expo imports.`,
});

const impureGlobalsMessage =
  'Shared packages are deterministic: inject a Clock / Scheduler / IdFactory instead of touching ambient time, randomness or timers.';

export default defineConfig([
  globalIgnores([
    '**/node_modules/',
    '**/coverage/',
    '**/dist/',
    '**/.expo/',
    `${MOBILE}/android/`,
    `${MOBILE}/ios/`,
    `${MOBILE}/expo-env.d.ts`,
    'apps-script/',
  ]),

  {
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
      reportUnusedInlineConfigs: 'error',
    },
  },

  // ---------------------------------------------------------------------------
  // 1. Baseline JavaScript quality (applies to every linted file)
  // ---------------------------------------------------------------------------
  js.configs.recommended,
  eslintComments.recommended,
  promise.configs['flat/recommended'],
  regexp.configs['flat/recommended'],
  unicorn.configs.recommended,
  sonarjs.configs.recommended,
  {
    rules: {
      '@eslint-community/eslint-comments/require-description': ['error', { ignore: [] }],
      '@eslint-community/eslint-comments/no-unlimited-disable': 'error',

      // Correctness
      eqeqeq: ['error', 'always'],
      curly: ['error', 'all'],
      radix: 'error',
      'no-console': 'error',
      'no-alert': 'error',
      'no-eval': 'error',
      'no-new-func': 'error',
      // Only replay drafts (named `draft`) may be mutated in place, Immer-style.
      'no-param-reassign': ['error', { props: true, ignorePropertyModificationsFor: ['draft'] }],
      'no-implicit-coercion': 'error',
      'no-bitwise': 'error',
      'no-self-compare': 'error',
      'no-template-curly-in-string': 'error',
      'no-unmodified-loop-condition': 'error',
      'no-unreachable-loop': 'error',
      'no-constructor-return': 'error',
      'no-promise-executor-return': 'error',
      'require-atomic-updates': 'error',
      'no-warning-comments': [
        'error',
        { terms: ['todo', 'fixme', 'xxx', 'hack'], location: 'anywhere' },
      ],

      // Readability
      'no-nested-ternary': 'error',
      'no-else-return': ['error', { allowElseIf: false }],
      'no-lonely-if': 'error',
      'no-useless-return': 'error',
      'no-useless-concat': 'error',
      'no-useless-rename': 'error',
      'no-useless-computed-key': 'error',
      'prefer-template': 'error',
      'object-shorthand': ['error', 'always'],
      'prefer-arrow-callback': 'error',
      'prefer-const': 'error',
      'no-var': 'error',
      yoda: 'error',

      // Size & complexity budgets: split code before it grows past these.
      complexity: ['error', 10],
      'max-depth': ['error', 3],
      'max-params': ['error', 4],
      'max-nested-callbacks': ['error', 3],
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': [
        'error',
        { max: 80, skipBlankLines: true, skipComments: true, IIFEs: true },
      ],
      'sonarjs/cognitive-complexity': ['error', 12],

      'no-restricted-syntax': [
        'error',
        {
          selector: 'TSEnumDeclaration',
          message: 'Use a union of string literals or an `as const` object instead of enums.',
        },
        { selector: 'ForInStatement', message: 'Use for...of over Object.keys/entries instead.' },
        { selector: 'LabeledStatement', message: 'Labels make control flow hard to follow.' },
        { selector: 'WithStatement', message: '`with` is forbidden.' },
        {
          selector: 'ExportAllDeclaration',
          message: 'List exports explicitly so each module has a deliberate public API.',
        },
      ],

      // Overlaps handled by stricter rules elsewhere.
      'no-unused-vars': 'off',
      'sonarjs/todo-tag': 'off',
      'sonarjs/fixme-tag': 'off',
      'sonarjs/no-unused-vars': 'off',
      'sonarjs/unused-import': 'off',
      'sonarjs/deprecation': 'off',
      // Declared TypeScript return types (often unions) already govern this.
      'sonarjs/function-return-type': 'off',
      'unicorn/no-nested-ternary': 'off',

      // Unicorn opinions that fight this codebase's domain (SQLite/JSON nulls, React props, etc.).
      'unicorn/no-null': 'off',
      'unicorn/prevent-abbreviations': 'off',
      'unicorn/no-array-callback-reference': 'off',
      'unicorn/no-useless-undefined': 'off',
      'unicorn/prefer-event-target': 'off',
      // Conventional one-line `/** ... */` JSDoc is preferred over unicorn's comment styles.
      'unicorn/single-line-block-comment-style': 'off',
      'unicorn/no-asterisk-prefix-in-documentation-comments': 'off',
      // Iterator helpers (ES2025) and Promise.withResolvers (ES2024) are not guaranteed on Hermes.
      'unicorn/prefer-iterator-to-array': 'off',
      'unicorn/prefer-promise-with-resolvers': 'off',
      // Classes read top-down: public API first, private helpers after.
      'unicorn/consistent-class-member-order': 'off',
      'unicorn/filename-case': ['error', { cases: { camelCase: true, pascalCase: true } }],
    },
  },

  // ---------------------------------------------------------------------------
  // 2. TypeScript: strictest type-aware rule sets
  // ---------------------------------------------------------------------------
  {
    files: TS_FILES,
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'separate-type-imports' },
      ],
      '@typescript-eslint/consistent-type-exports': 'error',
      '@typescript-eslint/no-import-type-side-effects': 'error',
      '@typescript-eslint/consistent-type-assertions': [
        'error',
        { assertionStyle: 'as', objectLiteralTypeAssertions: 'never' },
      ],
      '@typescript-eslint/no-unsafe-type-assertion': 'error',
      '@typescript-eslint/strict-boolean-expressions': [
        'error',
        {
          allowString: false,
          allowNumber: false,
          allowNullableObject: true,
          allowNullableBoolean: false,
          allowNullableString: false,
          allowNullableNumber: false,
          allowAny: false,
        },
      ],
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        { considerDefaultExhaustiveForUnions: false, requireDefaultForNonUnion: true },
      ],
      '@typescript-eslint/require-array-sort-compare': ['error', { ignoreStringArrays: false }],
      '@typescript-eslint/promise-function-async': 'error',
      // Conflicts with promise-function-async for port implementations that are async by contract.
      '@typescript-eslint/require-await': 'off',
      '@typescript-eslint/return-await': ['error', 'in-try-catch'],
      '@typescript-eslint/prefer-readonly': 'error',
      '@typescript-eslint/method-signature-style': ['error', 'property'],
      '@typescript-eslint/no-shadow': 'error',
      '@typescript-eslint/default-param-last': 'error',
      '@typescript-eslint/no-loop-func': 'error',
      '@typescript-eslint/no-useless-empty-export': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'all' },
      ],
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': 'allow-with-description', minimumDescriptionLength: 10 },
      ],
      '@typescript-eslint/naming-convention': [
        'error',
        { selector: 'default', format: ['camelCase'], leadingUnderscore: 'allow' },
        // PascalCase: React components and zod schemas. UPPER_CASE: true constants.
        {
          selector: 'variable',
          format: ['camelCase', 'PascalCase', 'UPPER_CASE'],
          leadingUnderscore: 'allow',
        },
        { selector: 'function', format: ['camelCase', 'PascalCase'] },
        { selector: 'parameter', format: ['camelCase', 'PascalCase'], leadingUnderscore: 'allow' },
        { selector: 'typeLike', format: ['PascalCase'] },
        {
          selector: 'variable',
          types: ['boolean'],
          format: ['PascalCase'],
          prefix: ['is', 'has', 'should', 'can', 'did', 'will', 'was', 'needs'],
        },
        { selector: 'variable', modifiers: ['destructured'], format: null },
        {
          selector: ['objectLiteralProperty', 'objectLiteralMethod', 'typeProperty', 'import'],
          format: null,
        },
      ],
      'no-shadow': 'off',
      'default-param-last': 'off',
      'no-loop-func': 'off',
    },
  },

  // ---------------------------------------------------------------------------
  // 3. Module hygiene
  // ---------------------------------------------------------------------------
  {
    files: TS_FILES,
    extends: [importX.flatConfigs.recommended, importX.flatConfigs.typescript],
    settings: {
      'import-x/resolver-next': [
        createTypeScriptImportResolver({
          alwaysTryTypes: true,
          noWarnOnMultipleProjects: true,
          project: [
            'packages/*/tsconfig.json',
            'packages/*/test/tsconfig.json',
            'packages/*/testing/tsconfig.json',
            `${MOBILE}/tsconfig.json`,
            `${MOBILE}/test/tsconfig.json`,
          ],
        }),
      ],
    },
    rules: {
      'import-x/no-default-export': 'error',
      'import-x/no-cycle': ['error', { ignoreExternal: true }],
      'import-x/no-self-import': 'error',
      'import-x/no-relative-packages': 'error',
      'import-x/no-useless-path-segments': ['error', { noUselessIndex: true }],
      'import-x/no-mutable-exports': 'error',
      'import-x/no-extraneous-dependencies': [
        'error',
        { devDependencies: [...TEST_FILES, '**/*.config.{js,mjs,ts}'], includeTypes: true },
      ],
      'import-x/no-duplicates': 'error',
      'import-x/first': 'error',
      'import-x/newline-after-import': 'error',
      'import-x/consistent-type-specifier-style': ['error', 'prefer-top-level'],
      'import-x/order': [
        'error',
        {
          groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index', 'type'],
          pathGroups: [
            { pattern: '@humanhaunt/**', group: 'internal', position: 'before' },
            { pattern: '@/**', group: 'internal' },
          ],
          pathGroupsExcludedImportTypes: ['builtin', 'type'],
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
      // TypeScript already verifies these; skipping them keeps lint fast.
      'import-x/no-unresolved': 'off',
      'import-x/named': 'off',
      'import-x/namespace': 'off',
      'import-x/default': 'off',
      'import-x/no-named-as-default-member': 'off',
      'no-restricted-imports': restrictImports(),
    },
  },

  // ---------------------------------------------------------------------------
  // 4. Architecture: shared packages are pure and layered
  //    core    <- mesh, storage <- apps/mobile
  // ---------------------------------------------------------------------------
  {
    files: PACKAGE_SRC,
    rules: {
      'no-restricted-globals': [
        'error',
        ...['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'fetch', 'crypto'].map(
          (name) => ({ name, message: impureGlobalsMessage }),
        ),
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: impureGlobalsMessage },
        { object: 'Math', property: 'random', message: impureGlobalsMessage },
      ],
    },
  },
  {
    files: ['packages/core/src/**/*.ts'],
    rules: {
      'no-restricted-imports': restrictImports({
        patterns: [
          uiFrameworkBan('@humanhaunt/core'),
          {
            group: ['@humanhaunt/*'],
            message: 'core is the bottom layer and imports no workspace packages.',
          },
          { group: ['node:*'], message: 'core runs on Hermes; Node built-ins are unavailable.' },
        ],
      }),
    },
  },
  {
    files: ['packages/mesh/src/**/*.ts'],
    rules: {
      'no-restricted-imports': restrictImports({
        patterns: [
          uiFrameworkBan('@humanhaunt/mesh'),
          {
            group: ['@humanhaunt/storage'],
            message: 'mesh talks to storage through the EventStore port only.',
          },
          { group: ['node:*'], message: 'mesh runs on Hermes; Node built-ins are unavailable.' },
        ],
      }),
    },
  },
  {
    files: ['packages/mesh/src/wire/**/*.ts'],
    rules: { 'no-bitwise': 'off' },
  },
  {
    files: ['packages/storage/src/**/*.ts'],
    rules: {
      'no-restricted-imports': restrictImports({
        patterns: [
          uiFrameworkBan('@humanhaunt/storage'),
          { group: ['@humanhaunt/mesh'], message: 'storage must not depend on the mesh layer.' },
          { group: ['node:*'], message: 'storage runs on Hermes; inject a SqlDriver instead.' },
        ],
      }),
    },
  },

  // ---------------------------------------------------------------------------
  // 5. Architecture: mobile app layering
  //    app (routes) -> state (React bridge) -> services -> platform (Expo/native)
  //    components are presentational and receive data via props only.
  // ---------------------------------------------------------------------------
  {
    files: [`${MOBILE}/src/app/**/*.tsx`],
    rules: {
      'import-x/no-default-export': 'off',
      'import-x/prefer-default-export': 'off',
      'unicorn/filename-case': 'off',
      'no-restricted-imports': restrictImports({
        patterns: [
          {
            group: ['@/services', '@/services/*', '@/platform', '@/platform/*'],
            message: 'Routes read app state through hooks from "@/state".',
          },
          {
            group: [
              '@humanhaunt/storage',
              '@humanhaunt/mesh',
              'expo-sqlite',
              'expo-secure-store',
              '*/modules/*',
            ],
            message: 'Routes never touch persistence or transport directly; use "@/state" hooks.',
          },
        ],
      }),
    },
  },
  {
    files: [`${MOBILE}/src/components/**/*.tsx`],
    rules: {
      'no-restricted-imports': restrictImports({
        patterns: [
          {
            group: [
              '@/state',
              '@/state/*',
              '@/services',
              '@/services/*',
              '@/platform',
              '@/platform/*',
            ],
            message: 'Components are presentational: receive data and callbacks via props.',
          },
          {
            group: [
              '@humanhaunt/storage',
              '@humanhaunt/mesh',
              'expo-sqlite',
              'expo-secure-store',
              'expo-router',
              '*/modules/*',
            ],
            message: 'Components must not depend on persistence, transport or navigation.',
          },
        ],
      }),
    },
  },
  {
    files: [`${MOBILE}/src/state/**/*.{ts,tsx}`],
    rules: {
      'no-restricted-imports': restrictImports({
        patterns: [
          {
            group: ['@/platform', '@/platform/*'],
            message:
              'Go through "@/services"; platform adapters are wired in the composition root.',
          },
          {
            group: ['@/components', '@/components/*', '@/app/*'],
            message: 'State must not depend on UI.',
          },
          {
            group: ['expo-sqlite', 'expo-secure-store', '*/modules/*'],
            message: 'Native access belongs in "@/platform".',
          },
        ],
      }),
    },
  },
  {
    files: [`${MOBILE}/src/services/**/*.ts`],
    rules: {
      'no-restricted-imports': restrictImports({
        patterns: [
          {
            group: [
              'react',
              'react-native',
              '@/state',
              '@/state/*',
              '@/components',
              '@/components/*',
            ],
            message: 'Services are framework-free application logic.',
          },
          {
            group: ['expo-sqlite', 'expo-secure-store', '*/modules/*'],
            message: 'Native access belongs in "@/platform".',
          },
        ],
      }),
    },
  },
  {
    files: [`${MOBILE}/src/platform/**/*.ts`],
    rules: {
      'no-restricted-imports': restrictImports({
        patterns: [
          {
            group: [
              'react',
              '@/state',
              '@/state/*',
              '@/services',
              '@/services/*',
              '@/components',
              '@/components/*',
            ],
            message: 'Platform adapters implement ports and know nothing about the app above them.',
          },
        ],
      }),
    },
  },
  {
    files: [`${MOBILE}/modules/**/*.ts`],
    rules: {
      // Expo names local module directories in kebab-case (modules/mesh-transport).
      'unicorn/filename-case': ['error', { cases: { kebabCase: true, camelCase: true } }],
      'no-restricted-imports': restrictImports({
        patterns: [
          {
            group: ['@/*', '@humanhaunt/*'],
            message: 'Native modules are standalone byte transports.',
          },
        ],
      }),
    },
  },

  // ---------------------------------------------------------------------------
  // 6. React / React Native
  // ---------------------------------------------------------------------------
  {
    files: [`${MOBILE}/**/*.tsx`],
    extends: [
      eslintReact.configs['strict-type-checked'],
      reactHooks.configs.flat['recommended-latest'],
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='style'] > JSXExpressionContainer > ObjectExpression",
          message: 'Define styles with StyleSheet.create in a sibling *.styles.ts file.',
        },
        {
          selector: 'TSEnumDeclaration',
          message: 'Use a union of string literals or an `as const` object instead of enums.',
        },
        {
          selector: 'ExportAllDeclaration',
          message: 'List exports explicitly so each module has a deliberate public API.',
        },
      ],
      'max-lines-per-function': ['error', { max: 120, skipBlankLines: true, skipComments: true }],
    },
  },

  // ---------------------------------------------------------------------------
  // 7. Tests
  // ---------------------------------------------------------------------------
  {
    files: TEST_FILES,
    extends: [vitest.configs.all],
    rules: {
      'vitest/prefer-expect-assertions': 'off',
      'vitest/no-hooks': 'off',
      'vitest/prefer-describe-function-title': 'off',
      'vitest/require-mock-type-parameters': 'off',
      'vitest/prefer-to-be-truthy': 'off',
      'vitest/prefer-to-be-falsy': 'off',
      'vitest/prefer-importing-vitest-globals': 'error',
      'vitest/consistent-test-it': ['error', { fn: 'it', withinDescribe: 'it' }],
      'vitest/max-expects': ['error', { max: 8 }],
      'max-lines-per-function': 'off',
      'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
      'max-nested-callbacks': ['error', 4],
      'sonarjs/no-duplicate-string': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },

  // ---------------------------------------------------------------------------
  // 8. Plain JavaScript tooling files (config files)
  // ---------------------------------------------------------------------------
  {
    files: ['**/*.{js,cjs,mjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
    rules: {
      'import-x/no-default-export': 'off',
      'max-lines': 'off',
    },
  },
  {
    files: ['**/*.config.ts'],
    rules: { 'import-x/no-default-export': 'off' },
  },

  // Prettier owns formatting; must stay last.
  prettier,
]);
