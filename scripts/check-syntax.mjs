import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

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
const forbiddenFiles = files.filter(
  (f) =>
    f.endsWith('.ts') ||
    f.endsWith('.tsx') ||
    f.endsWith('.jsx') ||
    path.basename(f) === 'tsconfig.json',
);

if (forbiddenFiles.length > 0) {
  console.error('Found forbidden TypeScript/JSX files:', forbiddenFiles);
  process.exit(1);
}

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const depCount = Object.keys(pkg.dependencies || {}).length;
const devDepCount = Object.keys(pkg.devDependencies || {}).length;
if (depCount > 0 || devDepCount > 0) {
  console.error('package.json must not declare external dependencies or devDependencies');
  process.exit(1);
}

for (const file of files) {
  if (file.endsWith('.js') || file.endsWith('.mjs')) {
    execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  }
}

execFileSync('python3', ['-m', 'compileall', '-q', 'bot'], { stdio: 'inherit' });

console.log('Pure JS/Python check passed: zero npm dependencies, zero TypeScript, zero JSX.');
