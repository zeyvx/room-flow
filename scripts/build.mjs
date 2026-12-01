import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, 'dist');

const REQUIRED_FILES = [
  'index.html',
  'server.js',
  'public/styles.css',
  'public/vendor/react-runtime.js',
  'src/main.js',
  'src/App.js',
  'src/components/Icons.js',
  'src/server/store.js',
  'bot/main.py',
];

for (const rel of REQUIRED_FILES) {
  const fullPath = path.join(ROOT, rel);
  if (!fs.existsSync(fullPath)) {
    console.error(`Missing required file for build: ${rel}`);
    process.exit(1);
  }
}

execFileSync(process.execPath, ['scripts/check-syntax.mjs'], { stdio: 'inherit' });

fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.mkdirSync(DIST_DIR, { recursive: true });

fs.copyFileSync(path.join(ROOT, 'index.html'), path.join(DIST_DIR, 'index.html'));
fs.copyFileSync(path.join(ROOT, 'public/styles.css'), path.join(DIST_DIR, 'styles.css'));
fs.cpSync(path.join(ROOT, 'public/vendor'), path.join(DIST_DIR, 'vendor'), { recursive: true });
fs.cpSync(path.join(ROOT, 'src'), path.join(DIST_DIR, 'src'), {
  recursive: true,
  filter: (srcPath) => path.relative(ROOT, srcPath) !== path.join('src', 'server'),
});

console.log('Zero-dependency RoomFlow build assembled in dist/.');
