import { defineConfig } from 'vitest/config'
// Every saved answer is written through to the disk, which a slow Windows machine can take many times longer over.
export default defineConfig({ test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 } })
