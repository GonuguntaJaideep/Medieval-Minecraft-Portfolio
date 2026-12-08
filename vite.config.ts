import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';

function gitHash(): string {
  try { return execSync('git rev-parse --short HEAD').toString().trim(); } catch { return 'unknown'; }
}

export default defineConfig({
  server: { port: 5173 },
  build: { target: 'es2022' },
  define: { __BUILD__: JSON.stringify(gitHash()) },
});
