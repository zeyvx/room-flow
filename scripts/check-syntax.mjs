import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { transformSync } from 'esbuild';

const ROOT = process.cwd();
const IGNORE_DIRS = new Set(['node_modules', 'dist', '.git', 'data', '__pycache__']);

function walk(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(fullPath));
    } else {
      results.push(fullPath);
    }
  }
  return results;
}

const files = walk(ROOT);
const tsFiles = files.filter((f) => f.endsWith('.ts') || f.endsWith('.tsx') || path.basename(f) === 'tsconfig.json');
if (tsFiles.length > 0) {
  console.error('Found forbidden TypeScript files:', tsFiles);
  process.exit(1);
}

for (const file of files) {
  if (file.endsWith('.js') || file.endsWith('.mjs')) {
    const rel = path.relative(ROOT, file);
    if (rel.startsWith(`src${path.sep}`)) {
      const code = fs.readFileSync(file, 'utf8');
      transformSync(code, { loader: 'js', sourcefile: rel });
    } else {
      execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
    }
  } else if (file.endsWith('.jsx')) {
    const rel = path.relative(ROOT, file);
    const code = fs.readFileSync(file, 'utf8');
    transformSync(code, { loader: 'jsx', sourcefile: rel });
  }
}

console.log('JavaScript/JSX syntax check passed with zero TypeScript files.');
