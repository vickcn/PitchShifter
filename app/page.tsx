'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { validateFile, isVideoFile, isValidateFail } from '@/lib/validate';
import { extractAudioIfVideo, cancelProcessing } from '@/lib/workerClient';
import { processPitch } from '@/lib/process';
import { downloadBlob } from '@/lib/download';

type Status = 'idle' | 'running' | 'done' | 'error';

export default function HomePage() {
  const [file, setFile] = useState<File | null>(null);
  const [semitones, setSemitones] = useState<number>(0);

  const [status, setStatus] = useState<Status>('idle');
  const [progress, setProgress] = useState<number>(0);
  const [message, setMessage] = useState<string>('');

  const [origBlob, setOrigBlob] = useState<Blob | null>(null);
  const [outBlob, setOutBlob] = useState<Blob | null>(null);

  // ✅ 用 state 存 URL，並用 useEffect 管理生命週期（避免提早 revoke）
  const [origUrl, setOrigUrl] = useState<string>('');
  const [outUrl, setOutUrl] = useState<string>('');

  const v = useMemo(() => (file ? validateFile(file, { maxMB: 120 }) : null), [file]);
  const video = useMemo(() => (file ? isVideoFile(file) : false), [file]);

  useEffect(() => {
    if (!origBlob) {
      setOrigUrl('');
      return;
    }
    const url = URL.createObjectURL(origBlob);
    setOrigUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [origBlob]);

  useEffect(() => {
    if (!outBlob) {
      setOutUrl('');
      return;
    }
    const url = URL.createObjectURL(outBlob);
    setOutUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [outBlob]);

  function resetOutputs() {
    setOrigBlob(null);
    setOutBlob(null);
    setOrigUrl('');
    setOutUrl('');
  }

  function mapWorkerProgressToUI(p: { stage: string; ratio: number; message?: string }) {
    // 影片抽音訊佔整體 0~60%
    const uiRatio = Math.max(0, Math.min(60, Math.round(p.ratio * 60)));
    const stageName: Record<string, string> = {
      load: '準備引擎',
      write: '讀取檔案',
      exec: '轉換音訊',
      read: '取得結果',
      cleanup: '整理資源',
      done: '完成',
    };
    const uiMessage = `${stageName[p.stage] ?? '處理中'}${p.message ? `：${p.message}` : ''}`;
    return { uiRatio, uiMessage };
  }

  async function handleProcess() {
    if (!file) return;

    const vv = validateFile(file, { maxMB: 120 });
    if (isValidateFail(vv)) {
      setStatus('error');
      setMessage(vv.reason);
      return;
    }

    resetOutputs();
    setStatus('running');
    setProgress(0);
    setMessage(video ? '正在擷取影片音訊…' : '正在讀取音訊…');

    try {
      // 1) 取得音訊 bytes（影片→wav；音訊→原 bytes）
      const audioBuf = await extractAudioIfVideo(file, {
        onProgress: (p) => {
          const mapped = mapWorkerProgressToUI(p);
          setProgress(mapped.uiRatio);
          setMessage(mapped.uiMessage);
        },
      });

      // 2) 原始預聽（影片：抽出的 wav；音訊：原始 bytes）
      const _origBlob = new Blob([audioBuf], {
        type: video ? 'audio/wav' : file.type || 'application/octet-stream',
      });
      setOrigBlob(_origBlob);

      // 3) 升降 key
      setProgress((prev) => Math.max(prev, 70));
      setMessage('正在升降音高…');

      const _outBlob = await processPitch(audioBuf, semitones);
      setOutBlob(_outBlob);

      setProgress(100);
      setStatus('done');
      setMessage('處理完成');
    } catch (e: any) {
      setStatus('error');
      setProgress(0);
      setMessage(e?.message || '處理失敗');
    }
  }

  function handleCancel() {
    cancelProcessing();
    setStatus('idle');
    setProgress(0);
    setMessage('已取消');
    resetOutputs();
  }

  function downloadOut() {
    if (!outBlob) return;
    const fn = `shift_${semitones >= 0 ? '+' : ''}${semitones}st.wav`;
    downloadBlob(outBlob, fn);
  }

  return (
    <div className="container">
      <div className="header">
        <div>
          <h1 className="h1">音高升降（Key Shift）</h1>
          <div className="sub">支援 mp3 / wav / m4a；影片會先擷取音訊再處理（輸出 WAV）。</div>
        </div>
        <div className="sub" style={{ textAlign: 'right' }}>
          {status === 'running'
            ? '處理中…'
            : status === 'done'
            ? '已完成'
            : status === 'error'
            ? '發生錯誤'
            : '待命'}
        </div>
      </div>

      <div className="card">
        <div className="grid">
          <div>
            <div className="label">選擇檔案</div>
            <input
              className="input"
              type="file"
              accept="audio/*,video/*"
              onChange={(e) => {
                setFile(e.target.files?.[0] || null);
                setStatus('idle');
                setProgress(0);
                setMessage('');
                resetOutputs();
              }}
            />
            <div className="notice">
              {file ? (
                <>
                  <b>{file.name}</b>（{file.type || 'unknown'}）・{(file.size / (1024 * 1024)).toFixed(2)} MB ・
                  {video ? '影片' : '音訊'}
                </>
              ) : (
                <>尚未選擇檔案</>
              )}
            </div>
          </div>

          <div>
            <div className="label">升降半音（-12 ～ +12）</div>
            <select className="input" value={semitones} onChange={(e) => setSemitones(parseInt(e.target.value, 10))}>
              {Array.from({ length: 25 }, (_, i) => i - 12).map((v) => (
                <option key={v} value={v}>
                  {v >= 0 ? `+${v}` : v}
                </option>
              ))}
            </select>
            <div className="notice">公式：音高倍數 = 2^(半音/12)（不改速度）</div>
          </div>
        </div>

        {file && (
          <div className="kv">
            <div>
              <b>檔案檢查：</b>
              {v?.ok ? <span className="badgeOk">通過</span> : <span className="badgeFail">未通過</span>}
            </div>
            {v && isValidateFail(v) ? (
              <div style={{ color: 'rgba(255,90,122,0.95)', marginTop: 6 }}>{v.reason}</div>
            ) : null}
          </div>
        )}

        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn" onClick={handleProcess} disabled={!file || status === 'running' || (v && !v.ok)}>
            開始處理
          </button>
          <button className="btn btnSecondary" onClick={handleCancel}>
            取消
          </button>
          <button className="btn btnSecondary" onClick={downloadOut} disabled={!outBlob}>
            下載輸出
          </button>
        </div>

        <div className="progressWrap">
          <div className="progressBar">
            <div style={{ width: `${progress}%` }} />
          </div>
          <div className="notice" style={{ marginTop: 8 }}>
            <b>進度：</b> {progress}%　<span style={{ color: 'var(--muted2)' }}>{message || '等待操作…'}</span>
          </div>
        </div>

        {(origUrl || outUrl) && (
          <>
            {origUrl && (
              <div style={{ marginTop: 14 }}>
                <div className="sectionTitle">原始預聽（若為影片，這裡是擷取後音訊）</div>
                <audio className="audio" controls src={origUrl} />
              </div>
            )}

            {outUrl && (
              <div style={{ marginTop: 14 }}>
                <div className="sectionTitle">處理後預聽（輸出 WAV）</div>
                <audio className="audio" controls src={outUrl} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
