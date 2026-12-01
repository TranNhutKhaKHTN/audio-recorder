// Web Worker: nhận PCM Float32 và encode sang MP3 bằng lamejs.
importScripts("lib/lame.min.js");

function floatTo16(f32) {
  const out = new Int16Array(f32.length);
  for (let i = 0; i < f32.length; i++) {
    const s = Math.max(-1, Math.min(1, f32[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

self.onmessage = (e) => {
  const { channels, sampleRate, kbps } = e.data; // channels: Float32Array[]
  const numCh = Math.min(channels.length, 2);
  const encoder = new lamejs.Mp3Encoder(numCh, sampleRate, kbps);
  const left = floatTo16(channels[0]);
  const right = numCh === 2 ? floatTo16(channels[1]) : null;
  const block = 1152;
  const parts = [];
  const total = left.length;

  for (let i = 0; i < total; i += block) {
    const l = left.subarray(i, i + block);
    const buf = right ? encoder.encodeBuffer(l, right.subarray(i, i + block)) : encoder.encodeBuffer(l);
    if (buf.length) parts.push(new Uint8Array(buf));
    if ((i / block) % 200 === 0) self.postMessage({ type: "progress", value: i / total });
  }
  const end = encoder.flush();
  if (end.length) parts.push(new Uint8Array(end));

  self.postMessage({ type: "done", blob: new Blob(parts, { type: "audio/mpeg" }) });
};
