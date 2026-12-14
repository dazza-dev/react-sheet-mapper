import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        // Pure utility tests run in node; DOM tests opt in per file with: // @vitest-environment happy-dom
        environment: 'node',
        include: ['src/**/*.test.{ts,tsx}'],
    },
});
