import { defineConfig } from 'vite';
import { readFileSync } from 'fs';

const pkg = JSON.parse(readFileSync('./package.json', 'utf8'));

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version || '1.0.0'),
    __APP_BUILD__: JSON.stringify(Number(process.env.GITHUB_RUN_NUMBER || 0))
  }
});
