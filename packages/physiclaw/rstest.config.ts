import { defineConfig } from '@rstest/core';

export default defineConfig({
  name: '@midscene/physiclaw',
  include: ['tests/**/*.test.ts'],
  testTimeout: 20000,
  testEnvironment: 'node',
});
