// lib/workerTypes.ts

export type WorkerInMsg =
  | { type: 'INIT' }
  | { type: 'EXTRACT_AUDIO'; jobId: string; file: File };

export type WorkerOutMsg =
  | { type: 'READY' }
  | { type: 'PROGRESS'; jobId: string; stage: string; ratio: number; message?: string }
  | { type: 'DONE'; jobId: string; wav: ArrayBuffer }
  | { type: 'ERROR'; jobId?: string; message: string };