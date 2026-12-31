import { defineConfig } from 'vite';

/**
 * Vite 配置：
 * - 使用 GitHub Pages 子路径 `/meow-arena/`
 * - 因当前 CLI 令牌不包含 workflow 权限，采用 main 分支 `/docs` 目录部署方案
 * - emptyOutDir 设为 false，配合 prebuild 脚本仅清理构建产物，保护 docs/ART_BIBLE.md
 */
export default defineConfig({
  base: '/meow-arena/',
  build: {
    outDir: 'docs',
    emptyOutDir: false,
    assetsDir: 'assets',
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
