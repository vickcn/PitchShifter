#!/usr/bin/env node
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DEST_DIR = path.join(ROOT, 'public', 'ffmpeg');
const CORE_PKG = path.join(ROOT, 'node_modules', '@ffmpeg', 'core', 'package.json');

async function readCoreVersion() {
  try {
    const text = await fs.readFile(CORE_PKG, 'utf-8');
    const pkg = JSON.parse(text);
    return String(pkg.version || '').replace(/^[~^]/, '') || '0.12.6';
  } catch {
    return '0.12.6';
  }
}

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function copyAsset(src, dest, name) {
  try {
    await fs.copyFile(src, dest);
    console.log(`  ✓ ${name}`);
    return true;
  } catch (err) {
    return false;
  }
}

async function download(url, dest) {
  console.log(`  ↓ 下載 ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`下載失敗：${url} (${res.status})`);
  const data = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(dest, data);
  console.log(`  ✓ ${path.basename(dest)} 下載完成`);
}

async function resolveCoreAsset(filename, subdir = 'dist/esm') {
  return path.join(ROOT, 'node_modules', '@ffmpeg', 'core', subdir, filename);
}

async function main() {
  console.log('🔎 同步 ffmpeg core 資源');

  const version = await readCoreVersion();
  const baseUrl = `https://unpkg.com/@ffmpeg/core@${version}/dist`;

  await ensureDir(DEST_DIR);

  const assets = [
    { name: 'ffmpeg-core.js', src: await resolveCoreAsset('ffmpeg-core.js'), fallback: `${baseUrl}/ffmpeg-core.js` },
    { name: 'ffmpeg-core.wasm', src: await resolveCoreAsset('ffmpeg-core.wasm'), fallback: `${baseUrl}/ffmpeg-core.wasm` },
  ];

  for (const asset of assets) {
    const dest = path.join(DEST_DIR, asset.name);
    const copied = await copyAsset(asset.src, dest, asset.name);
    if (!copied) {
      await download(asset.fallback, dest);
    }
  }

  const workerName = 'ffmpeg-core.worker.js';
  const workerDest = path.join(DEST_DIR, workerName);
  const workerSrcCandidates = [
    await resolveCoreAsset(workerName),
    path.join(ROOT, 'node_modules', '@ffmpeg', 'ffmpeg', 'dist', 'esm', 'worker.js'),
  ];

  let workerCopied = false;
  for (const candidate of workerSrcCandidates) {
    if (await copyAsset(candidate, workerDest, workerName)) {
      workerCopied = true;
      break;
    }
  }

  if (!workerCopied) {
    await download(`${baseUrl}/${workerName}`, workerDest);
  }

  console.log('✅ 同步完成，可在 public/ffmpeg 使用這些檔案');
}

main().catch((err) => {
  console.error('❌ 同步失敗:', err);
  process.exit(1);
});
