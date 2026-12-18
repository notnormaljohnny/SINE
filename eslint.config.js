import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'coverage/**', 'release/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['scripts/**/*.mjs', 'tests/**/*.mjs'],
    languageOptions: {
      globals: {
        AbortSignal: 'readonly',
        Buffer: 'readonly',
        clearTimeout: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
        Request: 'readonly',
        Response: 'readonly',
        setTimeout: 'readonly',
        URL: 'readonly',
        WebSocket: 'readonly',
      },
    },
  },
  {
    // These globals occur inside real browser callbacks passed to Playwright.
    files: ['scripts/web-browser.mjs', 'scripts/web-visual.mjs'],
    languageOptions: {
      globals: {
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        AudioContext: 'readonly',
        DOMException: 'readonly',
        Event: 'readonly',
        caches: 'readonly',
        localStorage: 'readonly',
        isSecureContext: 'readonly',
        performance: 'readonly',
        innerWidth: 'readonly',
        scrollTo: 'readonly',
      },
    },
  },
);
