export interface StereoAudio {
  left: Float32Array<ArrayBuffer>;
  right: Float32Array<ArrayBuffer>;
  sampleRate: number;
}

const ascii = (view: DataView, offset: number, text: string): void => {
  for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
};

export interface MonoAudio {
  samples: Float32Array;
  sampleRate: number;
}

/** Encodes equally long channels as 16-bit PCM. */
function encodePcm16(channels: Float32Array[], sampleRate: number): Uint8Array<ArrayBuffer> {
  const frames = channels[0].length;
  const bytesPerFrame = channels.length * 2;
  const dataSize = frames * bytesPerFrame;
  const view = new DataView(new ArrayBuffer(44 + dataSize));

  ascii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  ascii(view, 8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerFrame, true);
  view.setUint16(32, bytesPerFrame, true);
  view.setUint16(34, 16, true);
  ascii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  channels.forEach((samples, ch) => {
    for (let i = 0; i < frames; i++) {
      const clipped = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(44 + i * bytesPerFrame + ch * 2, Math.round(clipped * 32767), true);
    }
  });
  return new Uint8Array(view.buffer);
}

export const encodeWav = ({ left, right, sampleRate }: StereoAudio) => encodePcm16([left, right], sampleRate);

export const encodeMonoWav = ({ samples, sampleRate }: MonoAudio) => encodePcm16([samples], sampleRate);

/** Decodes the 16-bit PCM files in the texture pool, mixing stereo down to mono. */
export function decodeWav(bytes: Uint8Array): MonoAudio {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (bytes.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('Not a WAV file');

  let channels = 0;
  let sampleRate = 0;
  for (let offset = 12; offset + 8 <= bytes.length; ) {
    const id = tag(offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (id === 'fmt ') {
      channels = view.getUint16(body + 2, true);
      sampleRate = view.getUint32(body + 4, true);
      if (view.getUint16(body, true) !== 1 || view.getUint16(body + 14, true) !== 16) {
        throw new Error('Only 16-bit PCM WAV is supported');
      }
    } else if (id === 'data') {
      if (!channels) throw new Error('WAV data comes before its format');
      const frames = Math.floor(Math.min(size, bytes.length - body) / (2 * channels));
      const samples = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        let sum = 0;
        for (let ch = 0; ch < channels; ch++) sum += view.getInt16(body + (i * channels + ch) * 2, true);
        samples[i] = sum / channels / 32768;
      }
      return { samples, sampleRate };
    }
    offset = body + size + (size % 2);
  }
  throw new Error('WAV file has no audio data');
}
