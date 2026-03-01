// lib/wav.ts

function writeString(view: DataView, offset: number, str: string) {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  }
  
  function floatTo16BitPCM(view: DataView, offset: number, input: Float32Array) {
    for (let i = 0; i < input.length; i++, offset += 2) {
      let s = Math.max(-1, Math.min(1, input[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
  }
  
  /**
   * 2.4 encodeWavStereo
   * - 將 left/right Float32 轉成 WAV（PCM 16-bit, stereo）
   * - 回傳 Blob (audio/wav)
   */
  export function encodeWavStereo(params: {
    left: Float32Array;
    right: Float32Array;
    sampleRate: number;
  }): Blob {
    const { left, right, sampleRate } = params;
  
    const frames = Math.min(left.length, right.length);
  
    // interleave LRLR...
    const interleaved = new Float32Array(frames * 2);
    for (let i = 0; i < frames; i++) {
      interleaved[i * 2] = left[i];
      interleaved[i * 2 + 1] = right[i];
    }
  
    // WAV header 44 bytes + PCM16 data
    const dataBytes = interleaved.length * 2;
    const buffer = new ArrayBuffer(44 + dataBytes);
    const view = new DataView(buffer);
  
    // RIFF chunk
    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + dataBytes, true);
    writeString(view, 8, 'WAVE');
  
    // fmt chunk
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true); // PCM
    view.setUint16(20, 1, true);  // format = 1 (PCM)
    view.setUint16(22, 2, true);  // channels = 2
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2 * 2, true); // byteRate = sampleRate * blockAlign
    view.setUint16(32, 2 * 2, true);              // blockAlign = channels * bytesPerSample
    view.setUint16(34, 16, true);                 // bitsPerSample
  
    // data chunk
    writeString(view, 36, 'data');
    view.setUint32(40, dataBytes, true);
  
    floatTo16BitPCM(view, 44, interleaved);
  
    return new Blob([view], { type: 'audio/wav' });
  }