// lib/audio.ts

/**
 * 2.1 decodeToAudioBuffer(arrayBuffer)
 * - 用 AudioContext.decodeAudioData 把音訊 bytes 解成 AudioBuffer
 */
export async function decodeToAudioBuffer(arrayBuffer: ArrayBuffer): Promise<AudioBuffer> {
    // 每次建立一個 AudioContext（簡單可靠）
    const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
    const ctx: AudioContext = new AudioContextCtor();
  
    // decodeAudioData 會吃掉 buffer（某些瀏覽器會修改），保險起見 slice 一份
    const buf = arrayBuffer.slice(0);
  
    // iOS/Safari 有時需要 user gesture 才能 resume，但 decode 通常可行
    return await ctx.decodeAudioData(buf);
  }
  
  /**
   * 2.2 audioBufferToChannels(audioBuffer)
   * - AudioBuffer -> Float32Array[]（1 或 2 聲道）+ sampleRate
   */
  export function audioBufferToChannels(audioBuffer: AudioBuffer): {
    sampleRate: number;
    channels: Float32Array[];
  } {
    const ch = audioBuffer.numberOfChannels;
    const channels: Float32Array[] = [];
  
    for (let i = 0; i < ch; i++) {
      // getChannelData() 回傳的是 view，slice() 複製成獨立 buffer，避免後面被改動
      channels.push(audioBuffer.getChannelData(i).slice(0));
    }
  
    return { sampleRate: audioBuffer.sampleRate, channels };
  }

  export function playBlob(blob: Blob): HTMLAudioElement {
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.play();

  audio.onended = () => {
    URL.revokeObjectURL(url);
  };

  return audio;
}

