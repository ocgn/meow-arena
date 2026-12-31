/**
 * 清理 docs/ 目录下的旧 Vite 构建产物，但严格保留 docs/ART_BIBLE.md 等文档文件。
 * 这样在使用 GitHub Pages main:/docs 部署时既不会留下旧 hash 资源，也不会误删规范文档。
 */
import { rmSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const docsDir = join(process.cwd(), 'docs');
const keepEntries = new Set(['ART_BIBLE.md']);

if (existsSync(docsDir)) {
  for (const entry of readdirSync(docsDir)) {
    if (keepEntries.has(entry)) continue;
    rmSync(join(docsDir, entry), { recursive: true, force: true });
  }
}
