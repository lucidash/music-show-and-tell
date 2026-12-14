/** Small, local mono WAVs. All sounds synthesized here; no recordings or samples. */
import { writeFile } from 'node:fs/promises';

const rate = 24000;
const tau = 2 * Math.PI;
const pitch = n => 440 * 2 ** ((n - 69) / 12);
const line = [60, 60, 67, 67, 69, 69, 67]; // first line of Twinkle, Twinkle, Little Star
const files = {
  tune:  { beat: 0.625, lead: 0.10, beats: 8 },
  dance: { beat: 0.475, lead: 0.10, beats: 8 },
  drum:  { beat: 0.75,  lead: 0.15, beats: 4 },
  clap:  { beat: 0.75,  lead: 1.20, beats: 4 }
};
export function audioInfo(key) {
  const name = key === 'listen' || key === 'sing' ? 'tune' : key;
  return { src: 'assets/' + name + '.wav', ...files[name] };
}
function synth(name, { beat, lead, beats }) {
  const buffer = new Float64Array(Math.ceil((lead + (beats * beat) + 0.08) * rate));
  function mix(at, length, voice) {
    const offset = Math.round(rate * at);
    const count = Math.min(Math.round(rate * length), buffer.length - offset);
    for (let i = 0; i < count; i++) {
      const t = i / rate;
      const release = Math.min(1, (count - i) / (0.055 * rate));
      buffer[offset + i] += voice(t) * release;
    }
  }
  function bell(at, note, duration, volume) {
    const w = tau * pitch(note);
    mix(at, duration, t => {
      const envelope = (1 - Math.exp(-t * 170)) * Math.exp(-2.35 * t / duration);
      const tone = Math.sin(w*t) + 0.32 * Math.sin(2*w*t) * Math.exp(-2*t)
        + 0.16 * Math.sin(3*w*t) * Math.exp(-5*t) + 0.075 * Math.sin(4.013*w*t) * Math.exp(-9*t);
      return volume * envelope * tone;
    });
  }
  let seed = 517;
  const noise = () => (seed = (seed * 16807) % 2147483647) / 1073741824 - 1;
  function tap(at, freq, volume, decay) {
    mix(at, 0.50, t => {
      const phase = tau * freq * (t + 0.006 * (1 - Math.exp(-t * 70)));
      const body = Math.sin(phase) + 0.37 * Math.sin(1.59 * phase) + 0.14 * Math.sin(2.12 * phase);
      return volume * Math.min(1, t * 1000) * (body * Math.exp(-decay*t) + 0.24 * noise() * Math.exp(-90*t));
    });
  }
  if (name === 'drum' || name === 'clap') {
    for (let i = 0; i < 4; i++) {
      const at = lead + i*beat;
      if (name === 'drum') tap(at, i % 2 ? 165 : 152, i === 0 ? 1 : 0.90, 9);
      else tap(at, i === 0 ? 720 : 590, 0.7, 22);
    }
  } else {
    line.forEach((n, i) => bell(lead + i*beat, n, beat * (i === 6 ? 2.1 : 1.03), 0.78));
    if (name === 'dance') {
      [48, 55, 52, 55, 53, 57, 48, 55].forEach((n,i) => {
        bell(lead + i*beat, n, 0.32, 0.34);
        tap(lead + i*beat, i%2 ? 340 : 130, 0.20, 18);
      });
    }
  }
  const peak = buffer.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  const wav = Buffer.alloc(44 + 2*buffer.length);
  wav.write('RIFF',0); wav.writeUInt32LE(wav.length - 8,4); wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(rate,24); wav.writeUInt32LE(rate*2,28); wav.writeUInt16LE(2,32);
  wav.writeUInt16LE(16,34); wav.write('data',36); wav.writeUInt32LE(wav.length - 44,40);
  buffer.forEach((x,i) => wav.writeInt16LE(Math.round(x / peak * 22500),44+2*i));
  return wav;
}
export async function writeAudio(dir) {
  for (const [name, info] of Object.entries(files)) {
    await writeFile(new URL(name + '.wav', dir), synth(name, info));
  }
}
