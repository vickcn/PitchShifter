// lib/pitch.ts
import { SoundTouch, SimpleFilter } from 'soundtouchjs';

type Channels = Float32Array[];

class StereoBufferSource {
  constructor(private left: Float32Array, private right: Float32Array) {}

  /**
   * soundtouchjs 期待：extract(target, numFrames, position) 回傳實際 frames 數
   * target 是 interleaved stereo：LRLRLR...
   */
  extract(target: Float32Array, numFrames: number, position: number): number {
    const max = Math.min(numFrames, this.left.length - position);
    let t = 0;

    for (let i = 0; i < max; i++) {
      const idx = position + i;
      target[t++] = this.left[idx];
      target[t++] = this.right[idx];
    }
    return max;
  }
}

/**
 * 2.3 pitchShiftSemitones
 * - pitch = 2^(semitones/12)
 * - tempo = 1.0 （不改速度）
 */
export async function pitchShiftSemitones(params: {
  channels: Channels; // 1 或 2 聲道
  sampleRate: number;
  semitones: number;
}): Promise<{ left: Float32Array; right: Float32Array; sampleRate: number }> {
  const { channels, sampleRate, semitones } = params;

  const left = channels[0];
  const right = channels[1] ?? channels[0]; // 單聲道就複製成雙聲道

  const st = new SoundTouch(sampleRate);
  st.pitch = Math.pow(2, semitones / 12);
  st.tempo = 1.0;

  const source = new StereoBufferSource(left, right);
  const filter = new SimpleFilter(source as any, st as any);

  // tempo=1 的情況下，輸出長度大致等於輸入長度（保守用同長度）
  const outL = new Float32Array(left.length);
  const outR = new Float32Array(left.length);

  const tmp = new Float32Array(4096 * 2); // interleaved stereo buffer
  let written = 0;

  while (true) {
    const frames = filter.extract(tmp, 4096);
    if (frames === 0) break;

    for (let i = 0; i < frames; i++) {
      const o = written + i;
      if (o >= outL.length) break;
      outL[o] = tmp[i * 2];
      outR[o] = tmp[i * 2 + 1];
    }

    written += frames;
    if (written >= outL.length) break;
  }

  return { left: outL, right: outR, sampleRate };
}