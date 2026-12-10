export async function synthesizeMusicTrack(
  preset: 'ambient-dream' | 'lofi-pulse' | 'epic-rise',
  durationSec = 16
): Promise<Blob> {
  const sampleRate = 44100;
  const length = sampleRate * durationSec;
  const ctx = new OfflineAudioContext(2, length, sampleRate);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.45, 0);
  masterGain.connect(ctx.destination);

  const chords: Record<typeof preset, number[][]> = {
    'ambient-dream': [
      [220, 261.63, 329.63],
      [174.61, 220, 261.63],
      [196, 246.94, 293.66],
      [164.81, 196, 246.94],
    ],
    'lofi-pulse': [
      [261.63, 311.13, 392.0],
      [233.08, 293.66, 349.23],
      [207.65, 261.63, 311.13],
      [196.0, 246.94, 293.66],
    ],
    'epic-rise': [
      [146.83, 220.0, 293.66],
      [130.81, 196.0, 261.63],
      [116.54, 174.61, 233.08],
      [130.81, 196.0, 261.63],
    ],
  };

  const seq = chords[preset];
  const stepDur = 4;

  for (let t = 0; t < durationSec; t += stepDur) {
    const chord = seq[Math.floor(t / stepDur) % seq.length];
    chord.forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = preset === 'epic-rise' ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(preset === 'epic-rise' ? 950 : 650, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.14, t + 0.5);
      gain.gain.exponentialRampToValueAtTime(0.001, Math.min(durationSec, t + stepDur));

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      osc.start(t);
      osc.stop(Math.min(durationSec, t + stepDur));
    });
  }

  if (preset !== 'ambient-dream') {
    const beatInterval = preset === 'lofi-pulse' ? 0.5 : 0.333;
    for (let b = 0; b < durationSec; b += beatInterval) {
      const kick = ctx.createOscillator();
      const kGain = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(110, b);
      kick.frequency.exponentialRampToValueAtTime(38, b + 0.12);
      kGain.gain.setValueAtTime(0.28, b);
      kGain.gain.exponentialRampToValueAtTime(0.001, b + 0.14);
      kick.connect(kGain);
      kGain.connect(masterGain);
      kick.start(b);
      kick.stop(b + 0.15);
    }
  }

  const buffer = await ctx.startRendering();
  return audioBufferToWavBlob(buffer);
}

function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}
