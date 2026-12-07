/**
 * Конфігурація Jest для серверної частини (нативні ES-модулі, покриття через V8).
 * @type {import('jest').Config}
 */
export default {
  testEnvironment: 'node',
  transform: {},
  testMatch: ['**/tests/**/*.test.js'],
  coverageProvider: 'v8',
  collectCoverageFrom: ['src/**/*.js', '!src/server.js', '!src/db/seed.js', '!src/db/seed-data.js'],
  coverageReporters: ['text', 'text-summary', 'json-summary', 'lcov'],
  coverageThreshold: {
    global: { statements: 70, branches: 70, functions: 70, lines: 70 },
  },
  testTimeout: 20000,
};
