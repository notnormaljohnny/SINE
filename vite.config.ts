import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { distributionLicenses } from './scripts/distributionLicenses.ts';

export default defineConfig({
  plugins: [react(), distributionLicenses()],
  test: { include: ['tests/**/*.test.{ts,tsx,mjs}'] },
});
