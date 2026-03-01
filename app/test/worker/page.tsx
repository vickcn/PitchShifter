'use client';

import React, { useMemo, useState } from 'react';
import { extractAudioIfVideo, cancelProcessing } from '@/lib/workerClient';
import { isVideoFile } from '@/lib/validate';

export default function WorkerTestPage() {
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string>('idle');
  const [progress, setProgress] = useState<number>(0);
  const [message, setMessage] = useState<string>('');
  const [wavUrl, setWavUrl] = useState<string>('');

  const isVideo = useMemo(() => (file ? isVideoFile(file) : false), [file]);

  async function run() {
    if (!file) return;

    // 清掉舊 URL
    if (wavUrl) URL.revokeObjectURL(wavUrl);
    setWavUrl('');

    setStatus('running');
    setProgress(0);
    setMessage(isVideo ? '影片：準備抽音訊…' : '音訊：直接讀 bytes…');

    try {
      const buf = await extractAudioIfVideo(file, {
        onProgress: (p) => {
          setProgress(Math.round(p.ratio * 100));
          setMessage(`${p.stage} - ${p.message ?? ''}`);
        },
      });

      // 影片會回 wav，音訊則回原 bytes（這頁主要測 worker，所以建議丟影片）
      const blob = new Blob([buf], { type: isVideo ? 'audio/wav' : file.type || 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      setWavUrl(url);

      setStatus('done');
      setProgress(100);
      setMessage('完成：已產生可播放的 blob');
    } catch (e: any) {
      setStatus('error');
      setMessage(e?.message || 'error');
      setProgress(0);
    }
  }

  function cancel() {
    cancelProcessing();
    setStatus('idle');
    setProgress(0);
    setMessage('已取消（terminate worker）');
    if (wavUrl) URL.revokeObjectURL(wavUrl);
    setWavUrl('');
  }

  return (
    <main style={{ padding: 24, fontFamily: 'system-ui', maxWidth: 900, margin: '0 auto' }}>
      <h1>M1 Worker Test：Video → WAV bytes</h1>

      <input
        type="file"
        accept="video/*,audio/*"
        onChange={(e) => setFile(e.target.files?.[0] || null)}
      />

      <div style={{ marginTop: 12 }}>
        <button onClick={run} disabled={!file || status === 'running'} style={{ marginRight: 8 }}>
          Run
        </button>
        <button onClick={cancel}>Cancel</button>
      </div>

      <div style={{ marginTop: 12 }}>
        <div style={{ height: 10, background: '#eee', borderRadius: 999, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${progress}%`, background: '#6aa9ff' }} />
        </div>
        <div style={{ marginTop: 8 }}>
          <b>Status:</b> {status} &nbsp; <b>Progress:</b> {progress}% <br />
          <b>Message:</b> {message}
        </div>
        {file && (
          <div style={{ marginTop: 8 }}>
            <b>File:</b> {file.name} ({file.type || 'unknown'}) — {isVideo ? 'video' : 'audio'}
          </div>
        )}
      </div>

      {wavUrl && (
        <div style={{ marginTop: 16 }}>
          <h3>Preview</h3>
          <audio controls src={wavUrl} />
          <div style={{ marginTop: 8 }}>
            <a href={wavUrl} download="extracted.wav" style={{ textDecoration: 'underline' }}>
              Download extracted.wav
            </a>
          </div>
        </div>
      )}

      <div style={{ marginTop: 16 }}>
        <a href="/" style={{ textDecoration: 'underline' }}>回首頁</a>
      </div>
    </main>
  );
}