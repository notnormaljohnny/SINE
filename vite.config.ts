import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { webDistribution } from './scripts/webDistribution.ts';
import { distributionLicenses } from './scripts/distributionLicenses.ts';

export default defineConfig({
  base: './',
  plugins: [react(), distributionLicenses(), webDistribution()],
  test: { include: ['tests/**/*.test.{ts,tsx,mjs}'] },
});
