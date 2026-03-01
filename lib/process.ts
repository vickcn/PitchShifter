// lib/process.ts
import { decodeToAudioBuffer, audioBufferToChannels } from '@/lib/audio';
import { pitchShiftSemitones } from '@/lib/pitch';
import { encodeWavStereo } from '@/lib/wav';

/**
 * 2.5 processPitch(arrayBuffer, semitones)
 * - decode -> channels -> pitch shift -> encode wav
 */
export async function processPitch(arrayBuffer: ArrayBuffer, semitones: number): Promise<Blob> {
  const audioBuf = await decodeToAudioBuffer(arrayBuffer);
  const { sampleRate, channels } = audioBufferToChannels(audioBuf);

  const shifted = await pitchShiftSemitones({ channels, sampleRate, semitones });

  return encodeWavStereo({
    left: shifted.left,
    right: shifted.right,
    sampleRate: shifted.sampleRate,
  });
}