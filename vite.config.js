import { cpSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

/** 把 docs/ 一起发到 dist/docs，线上就能直接打开操作手册 */
function copyDocs() {
  return {
    name: 'copy-docs',
    apply: 'build',
    closeBundle() {
      const from = path.join(ROOT, 'docs');
      const to = path.join(ROOT, 'dist', 'docs');
      if (!existsSync(from)) return;
      cpSync(from, to, { recursive: true });
      console.log('▸ docs/ 已复制到 dist/docs');
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [vue(), copyDocs()],
    // GitHub Pages 项目页部署在 /<repo>/ 子路径下，用 .env.ghpages 覆盖
    base: env.VITE_BASE || './',
    build: {
      outDir: 'dist',
      target: 'es2020',
      chunkSizeWarningLimit: 900,
    },
    server: {
      port: 5173,
    },
  };
});
