// lib/workerClient.ts
import type { WorkerInMsg, WorkerOutMsg } from '@/lib/workerTypes';
import { isVideoFile } from '@/lib/validate';

let workerSingleton: Worker | null = null;

type PendingMap = Map<
  string,
  {
    resolve: (wav: ArrayBuffer) => void;
    reject: (err: Error) => void;
    onProgress?: (p: { stage: string; ratio: number; message?: string }) => void;
  }
>;

let pending: PendingMap | null = null;

function ensurePending(): PendingMap {
  if (!pending) pending = new Map();
  return pending;
}

export function getWorkerSingleton(): Worker {
  if (workerSingleton) return workerSingleton;

  // Next.js 建議寫法：new URL(..., import.meta.url)
  workerSingleton = new Worker(new URL('../workers/ffmpeg.worker.ts', import.meta.url), {
    type: 'classic',
  });

  workerSingleton.onmessage = (ev: MessageEvent<WorkerOutMsg>) => {
    const msg = ev.data;

    if (msg.type === 'READY') {
      // READY 由 initWorker() 另外處理（用一次性 listener）
      return;
    }

    if (msg.type === 'PROGRESS') {
      const item = ensurePending().get(msg.jobId);
      item?.onProgress?.({ stage: msg.stage, ratio: msg.ratio, message: msg.message });
      return;
    }

    if (msg.type === 'DONE') {
      const item = ensurePending().get(msg.jobId);
      if (!item) return;
      ensurePending().delete(msg.jobId);
      item.resolve(msg.wav);
      return;
    }

    if (msg.type === 'ERROR') {
      if (msg.jobId) {
        const item = ensurePending().get(msg.jobId);
        if (item) {
          ensurePending().delete(msg.jobId);
          item.reject(new Error(msg.message));
          return;
        }
      }
      // 沒 jobId 的錯誤（例如 init）就丟到 console
      console.error('[Worker ERROR]', msg.message);
    }
  };

  workerSingleton.onerror = (e) => {
    console.error('[Worker onerror]', e);
  };

  return workerSingleton;
}

export async function initWorker(worker: Worker, timeoutMs = 30000): Promise<void> {
  // 用一次性 listener 等 READY
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Worker INIT timeout (${timeoutMs}ms)`));
    }, timeoutMs);

    const onMessage = (ev: MessageEvent<WorkerOutMsg>) => {
      const msg = ev.data;
      if (msg.type === 'READY') {
        cleanup();
        resolve();
      }
      if (msg.type === 'ERROR' && !msg.jobId) {
        cleanup();
        reject(new Error(msg.message));
      }
    };

    const cleanup = () => {
      clearTimeout(timer);
      worker.removeEventListener('message', onMessage as any);
    };

    worker.addEventListener('message', onMessage as any);
    const initMsg: WorkerInMsg = { type: 'INIT' };
    worker.postMessage(initMsg);
  });
}

export async function extractAudioIfVideo(
  file: File,
  opts?: { onProgress?: (p: { stage: string; ratio: number; message?: string }) => void }
): Promise<ArrayBuffer> {
  // 音訊：直接回 bytes（不用 worker）
  if (!isVideoFile(file)) {
    return await file.arrayBuffer();
  }

  const worker = getWorkerSingleton();
  await initWorker(worker); // 保證已 READY

  const jobId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());

  const wavPromise = new Promise<ArrayBuffer>((resolve, reject) => {
    ensurePending().set(jobId, { resolve, reject, onProgress: opts?.onProgress });
  });

  const msg: WorkerInMsg = { type: 'EXTRACT_AUDIO', jobId, file };
  worker.postMessage(msg);

  return await wavPromise;
}

export function cancelProcessing(): void {
  if (workerSingleton) {
    try {
      workerSingleton.terminate();
    } catch {}
  }
  workerSingleton = null;
  pending?.clear();
}
