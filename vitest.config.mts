import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = path.dirname(fileURLToPath(import.meta.url));

// Each run gets its own database and image directory. A test must never touch
// the data that a development server is holding open.
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'contact-sheet-test-'));

export default defineConfig({
  resolve: { alias: { '@': path.join(root, 'src') } },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // One SQLite file, so one test file at a time. The database is the point
    // of several of these tests, so an in-memory stand-in would not hold.
    fileParallelism: false,
    env: { DATA_DIR },
  },
});
