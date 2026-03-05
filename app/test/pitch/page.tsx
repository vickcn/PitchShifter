'use client';

import React, { useMemo, useState } from 'react';
import { validateFile, isVideoFile, isValidateFail } from '@/lib/validate';
import { extractAudioIfVideo, cancelProcessing } from '@/lib/workerClient';
import { processPitch } from '@/lib/process';

export default function PitchTestPage() {
  const [file, setFile] = useState<File | null>(null);
  const [semitones, setSemitones] = useState<number>(0);

  const [status, setStatus] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [progress, setProgress] = useState<number>(0);
  const [message, setMessage] = useState<string>('');

  const [origUrl, setOrigUrl] = useState<string>('');
  const [outUrl, setOutUrl] = useState<string>('');

  const v = useMemo(() => {
    if (!file) return null;
    return validateFile(file, { maxMB: 150 }); // 測試頁可以放寬
  }, [file]);

  const video = useMemo(() => (file ? isVideoFile(file) : false), [file]);
  const validationReason = v && isValidateFail(v) ? v.reason : undefined;

  function cleanupUrls() {
    if (origUrl) URL.revokeObjectURL(origUrl);
    if (outUrl) URL.revokeObjectURL(outUrl);
    setOrigUrl('');
    setOutUrl('');
  }

  async function run() {
    if (!file) return;

    const vv = validateFile(file, { maxMB: 150 });
    if (isValidateFail(vv)) {
      setStatus('error');
      setMessage(vv.reason);
      return;
    }

    cleanupUrls();
    setStatus('running');
    setProgress(0);
    setMessage(video ? '影片：先抽音訊（Worker）…' : '音訊：讀取 bytes…');

    try {
      // 1) 取得要解碼的音訊 bytes
      const audioBuf = await extractAudioIfVideo(file, {
        onProgress: (p) => {
          // Worker 抽音訊進度（只在影片路徑有）
          const pct = Math.round(p.ratio * 50); // 影片抽音訊占前半段
          setProgress(pct);
          setMessage(`[extract] ${p.stage} ${p.message ?? ''}`);
        },
      });

      // 2) 原始預聽（影片路徑是抽出的 wav；音訊路徑是原始 bytes）
      const origBlob = new Blob([audioBuf], { type: video ? 'audio/wav' : file.type || 'application/octet-stream' });
      const _origUrl = URL.createObjectURL(origBlob);
      setOrigUrl(_origUrl);

      setProgress(55);
      setMessage('開始升降 key（SoundTouch）…');

      // 3) 升降 key（輸出 wav blob）
      const outBlob = await processPitch(audioBuf, semitones);

      setProgress(95);
      setMessage('封裝完成，準備播放/下載…');

      const _outUrl = URL.createObjectURL(outBlob);
      setOutUrl(_outUrl);

      setProgress(100);
      setStatus('done');
      setMessage('完成 ✅');
    } catch (e: any) {
      setStatus('error');
      setProgress(0);
      setMessage(e?.message || 'error');
    }
  }

  function cancel() {
    cancelProcessing();
    setStatus('idle');
    setProgress(0);
    setMessage('已取消（terminate worker）');
    cleanupUrls();
  }

  return (
    <main style={{ padding: 24, fontFamily: 'system-ui', maxWidth: 920, margin: '0 auto' }}>
      <h1>M2 Pitch Test：Decode + Shift + WAV</h1>

      <div style={{ display: 'grid', gap: 12 }}>
        <input
          type="file"
          accept="audio/*,video/*"
          onChange={(e) => {
            setFile(e.target.files?.[0] || null);
            setStatus('idle');
            setProgress(0);
            setMessage('');
            cleanupUrls();
          }}
        />

        <label>
          Semitones:
          <select
            value={semitones}
            onChange={(e) => setSemitones(parseInt(e.target.value, 10))}
            style={{ marginLeft: 8, padding: 6 }}
          >
            {Array.from({ length: 25 }, (_, i) => i - 12).map((v) => (
              <option key={v} value={v}>
                {v >= 0 ? `+${v}` : v}
              </option>
            ))}
          </select>
        </label>

        {file && (
          <div style={{ padding: 12, border: '1px solid #ddd', borderRadius: 10 }}>
            <div><b>File:</b> {file.name}</div>
            <div><b>Type:</b> {file.type || '(empty)'} — {video ? 'video' : 'audio'}</div>
            <div><b>Size:</b> {(file.size / (1024 * 1024)).toFixed(2)} MB</div>
            <div style={{ marginTop: 8 }}>
              <b>validateFile:</b>{' '}
              {v?.ok ? <span style={{ color: 'green' }}>OK ✅</span> : <span style={{ color: 'crimson' }}>FAIL ❌</span>}
              {validationReason ? <div style={{ color: 'crimson' }}>{validationReason}</div> : null}
            </div>
          </div>
        )}

        <div>
          <button onClick={run} disabled={!file || status === 'running'} style={{ marginRight: 8 }}>
            Run
          </button>
          <button onClick={cancel}>Cancel</button>
        </div>

        <div>
          <div style={{ height: 10, background: '#eee', borderRadius: 999, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${progress}%`, background: '#6aa9ff' }} />
          </div>
          <div style={{ marginTop: 8 }}>
            <b>Status:</b> {status} &nbsp; <b>Progress:</b> {progress}% <br />
            <b>Message:</b> {message}
          </div>
        </div>

        {(origUrl || outUrl) && (
          <div style={{ display: 'grid', gap: 12, marginTop: 10 }}>
            {origUrl && (
              <div>
                <h3 style={{ marginBottom: 6 }}>Original (for preview)</h3>
                <audio controls src={origUrl} />
              </div>
            )}

            {outUrl && (
              <div>
                <h3 style={{ marginBottom: 6 }}>Shifted Output (WAV)</h3>
                <audio controls src={outUrl} />
                <div style={{ marginTop: 8 }}>
                  <a href={outUrl} download={`shift_${semitones >= 0 ? '+' : ''}${semitones}st.wav`} style={{ textDecoration: 'underline' }}>
                    Download shifted WAV
                  </a>
                </div>
              </div>
            )}
          </div>
        )}

        <div style={{ marginTop: 16 }}>
          <a href="/" style={{ textDecoration: 'underline' }}>回首頁</a>
        </div>
      </div>
    </main>
  );
}
