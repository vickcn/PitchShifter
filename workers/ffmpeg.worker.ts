/// <reference lib="webworker" />

import { FFmpeg } from '@ffmpeg/ffmpeg';
// import { fetchFile } from '@ffmpeg/util';
import { fetchFile } from '@ffmpeg/util';
import type { WorkerInMsg, WorkerOutMsg } from '@/lib/workerTypes';

let ffmpeg: FFmpeg | null = null;
let ffmpegLoaded = false;

function post(msg: WorkerOutMsg) {
  (self as unknown as Worker).postMessage(msg);
}

function postProgress(jobId: string, stage: string, ratio: number, message?: string) {
  post({ type: 'PROGRESS', jobId, stage, ratio, message });
}

// async function loadFfmpeg() {
//   if (ffmpegLoaded && ffmpeg) return;

//   ffmpeg = new FFmpeg();

//   // 固定版本（穩定），用 CDN
//   await ffmpeg.load({
//     coreURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/ffmpeg-core.js',
//     wasmURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/ffmpeg-core.wasm',
//   });

//   ffmpegLoaded = true;
// }

async function loadFfmpeg() {
  if (ffmpegLoaded && ffmpeg) return;

  ffmpeg = new FFmpeg();

  // 用 webpack asset modules 打包，產生可正確 import 的 URL（public 路徑在 Worker 內會「Cannot find module」）
  const coreURL = new URL('../node_modules/@ffmpeg/core/dist/umd/ffmpeg-core.js', import.meta.url).href;
  const wasmURL = new URL('../node_modules/@ffmpeg/core/dist/umd/ffmpeg-core.wasm', import.meta.url).href;
  await ffmpeg.load({ coreURL, wasmURL });

  ffmpegLoaded = true;
}

async function extractToWav(file: File, jobId: string): Promise<ArrayBuffer> {
  if (!ffmpeg || !ffmpegLoaded) throw new Error('FFmpeg not loaded');

  const inName = `in_${jobId}`;
  const outName = `out_${jobId}.wav`;

  postProgress(jobId, 'write', 0.1, '寫入檔案到 ffmpeg FS…');
  await ffmpeg.writeFile(inName, await fetchFile(file));

  postProgress(jobId, 'exec', 0.25, '抽音訊並轉 WAV…');
  // 影片/音訊都可：抽音訊並轉 wav (PCM16, 44.1kHz, stereo)
  await ffmpeg.exec([
    '-i', inName,
    '-vn',
    '-ac', '2',
    '-ar', '44100',
    '-acodec', 'pcm_s16le',
    outName,
  ]);

  postProgress(jobId, 'read', 0.85, '讀取輸出 WAV…');
  const data = await ffmpeg.readFile(outName); // Uint8Array

  postProgress(jobId, 'cleanup', 0.95, '清理暫存…');
  try { await ffmpeg.deleteFile(inName); } catch {}
  try { await ffmpeg.deleteFile(outName); } catch {}

  // 回傳 ArrayBuffer（用 slice 取得乾淨範圍）
  const u8 = data as Uint8Array;
  return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
}

self.onmessage = async (ev: MessageEvent<WorkerInMsg>) => {
  const msg = ev.data;

  try {
    if (msg.type === 'INIT') {
      // INIT 沒有 jobId，因此不走 PROGRESS
      await loadFfmpeg();
      post({ type: 'READY' });
      return;
    }

    if (msg.type === 'EXTRACT_AUDIO') {
      const { jobId, file } = msg;

      postProgress(jobId, 'load', 0.02, '確認 ffmpeg 已載入…');
      await loadFfmpeg();

      const wav = await extractToWav(file, jobId);
      postProgress(jobId, 'done', 1.0, '完成');
      post({ type: 'DONE', jobId, wav });
      return;
    }
  } catch (err: any) {
    const message = err?.message || String(err) || 'Worker error';
    // 盡量回傳 jobId（若沒有也 OK）
    const jobId = (msg as any)?.jobId;
    post({ type: 'ERROR', jobId, message });
  }
};