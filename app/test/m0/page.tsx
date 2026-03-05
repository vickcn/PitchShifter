// 

'use client';

import React, { useMemo, useState } from 'react';
import { isVideoFile, validateFile, isValidateFail } from '@/lib/validate';

export default function M0TestPage() {
  const [file, setFile] = useState<File | null>(null);
  const [maxMB, setMaxMB] = useState<number>(100);

  const result = useMemo(() => {
    if (!file) return null;
    return {
      validate: validateFile(file, { maxMB }),
      isVideo: isVideoFile(file),
      sizeMB: file.size / (1024 * 1024),
      type: file.type || '(empty)',
      name: file.name,
    };
  }, [file, maxMB]);

  let validationStatus: React.ReactNode | null = null;
  if (result) {
    if (result.validate.ok) {
      validationStatus = <span style={{ color: 'green' }}>OK ✅</span>;
    } else if (isValidateFail(result.validate)) {
      validationStatus = (
        <span style={{ color: 'crimson' }}>FAIL ❌ — {result.validate.reason}</span>
      );
    }
  }

  return (
    <div style={{ padding: 24, fontFamily: 'system-ui', maxWidth: 820, margin: '0 auto' }}>
      <h1>M0 Validate UI Test</h1>

      <div style={{ display: 'grid', gap: 12 }}>
        <label>
          Max size (MB):
          <input
            type="number"
            value={maxMB}
            onChange={(e) => setMaxMB(parseFloat(e.target.value || '0'))}
            style={{ marginLeft: 8, padding: 6, width: 140 }}
          />
        </label>

        <input
          type="file"
          accept="audio/*,video/*"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />

        {!file && <div>請選一個檔案開始測試。</div>}

        {result && (
          <div style={{ border: '1px solid #ddd', borderRadius: 10, padding: 12 }}>
            <div><b>Name:</b> {result.name}</div>
            <div><b>Type:</b> {result.type}</div>
            <div><b>Size:</b> {result.sizeMB.toFixed(2)} MB</div>
            <div><b>isVideoFile():</b> {String(result.isVideo)}</div>
            <div style={{ marginTop: 10 }}>
              <b>validateFile():</b>{' '}
              {validationStatus}
            </div>
          </div>
        )}

        <div style={{ marginTop: 10 }}>
          <a href="/" style={{ textDecoration: 'underline' }}>回首頁</a>
        </div>
      </div>
    </div>
  );
}
