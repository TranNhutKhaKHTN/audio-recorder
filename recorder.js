// Nguồn thu:
//  - "tab":     âm thanh tab lấy qua chrome.tabCapture (bấm icon extension khi đang ở tab Suno)
//  - "display": tự chọn tab trong hộp thoại chia sẻ của Chrome (getDisplayMedia)
//  - "mic":     micro
// Luồng: MediaStream → MediaRecorder (webm) → decodeAudioData → Worker encode MP3 → tải về.
const $ = (id) => document.getElementById(id);
const els = {
  source: $("source"), device: $("device"), deviceWrap: $("deviceWrap"), bitrate: $("bitrate"),
  hint: $("hint"), meter: $("meter"), timer: $("timer"),
  start: $("btnStart"), pause: $("btnPause"), stop: $("btnStop"), status: $("status"), list: $("list"),
};

let audioCtx;
const getCtx = () => (audioCtx ??= new AudioContext());

// Stream tab (giữ lại để thu nhiều lần liên tiếp)
let tabStream = null, tabTitle = "", tabId = null, monitorNode = null;
const seenStreamIds = new Set();
// Phiên thu hiện tại
let recStream, ownedStream, recorder, chunks = [], recSource = "mic", recTitle = "";
let analyserSrc, rafId;
let elapsedMs = 0, lastTick = 0, timerId;

const isRecording = () => recorder && recorder.state !== "inactive";
const stopTracks = (s) => s?.getTracks().forEach((t) => t.stop());

// ---------- Nguồn thu ----------
const HINTS = {
  tab: () => `Đang kết nối âm thanh tab “${tabTitle}”. Bạn vẫn nghe bình thường qua tai nghe. Bấm Bắt đầu để thu.`,
  display: () => `Khi bấm Bắt đầu, Chrome sẽ hỏi chia sẻ: chọn thẻ “Tab Chrome” → chọn tab Suno → bật “Chia sẻ cả âm thanh của thẻ”.
    Mẹo: nhanh hơn là mở tab Suno rồi bấm icon extension, tab đó sẽ được kết nối tự động.`,
  mic: () => "Thu từ micro. Lưu ý: khi đeo tai nghe, micro không thu được nhạc đang phát. Hãy dùng nguồn “Âm thanh tab”.",
};

function renderSource(prefer) {
  const current = prefer || els.source.value || "display";
  const opts = [];
  if (tabStream) opts.push(["tab", `🎵 Tab: ${tabTitle.slice(0, 40)}`]);
  opts.push(["display", "🗂️ Chọn tab để thu…"], ["mic", "🎙️ Micro"]);
  els.source.innerHTML = opts.map(([v, t]) => `<option value="${v}"></option>`).join("");
  [...els.source.options].forEach((o, i) => (o.textContent = opts[i][1]));
  els.source.value = opts.some(([v]) => v === current) ? current : opts[0][0];
  onSourceChange();
}

function onSourceChange() {
  const src = els.source.value;
  els.deviceWrap.hidden = src !== "mic";
  els.hint.textContent = HINTS[src]();
  if (src === "mic") loadDevices();
}
els.source.onchange = onSourceChange;

function handleBackgroundMessage(msg) {
  if (!msg) return;
  if (msg.type === "tab-stream") {
    if (seenStreamIds.has(msg.streamId)) return;
    seenStreamIds.add(msg.streamId);
    receiveTabStream(msg.streamId, msg.title, msg.tabId);
  } else if (msg.type === "tab-stream-error") {
    // Bấm icon lại trên tab đang được kết nối → Chrome báo lỗi "active stream", bỏ qua.
    if (tabStream && msg.tabId === tabId) return;
    els.status.textContent = "Không kết nối được âm thanh tab: " + msg.message;
  }
}

async function receiveTabStream(streamId, title, newTabId) {
  if (isRecording()) {
    els.status.textContent = "Đang thu, hãy dừng bản hiện tại trước khi đổi tab.";
    return;
  }
  releaseTab();
  try {
    tabStream = await navigator.mediaDevices.getUserMedia({
      audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
      video: false,
    });
  } catch (err) {
    els.status.textContent = "Không lấy được âm thanh tab: " + err.message;
    return;
  }
  tabTitle = title;
  tabId = newTabId;
  // tabCapture tắt tiếng tab gốc, phát lại để người dùng vẫn nghe được.
  const ctx = getCtx();
  monitorNode = ctx.createMediaStreamSource(tabStream);
  monitorNode.connect(ctx.destination);
  ctx.resume().catch(() => {});

  tabStream.getAudioTracks()[0].onended = () => {
    if (isRecording() && recSource === "tab") stop();
    releaseTab();
    renderSource();
    els.status.textContent = "Tab đã đóng hoặc ngắt kết nối.";
  };
  renderSource("tab");
  els.status.textContent = audioCtx.state === "running" ? "" :
    "🔈 Bấm vào bất kỳ đâu trong khung này để nghe lại âm thanh tab.";
}

function releaseTab() {
  monitorNode?.disconnect();
  monitorNode = null;
  stopTracks(tabStream);
  tabStream = null;
  tabId = null;
}

// AudioContext có thể bị chặn autoplay đến khi người dùng tương tác.
document.addEventListener("pointerdown", () => {
  if (audioCtx?.state === "suspended") audioCtx.resume().then(() => {
    if (els.status.textContent.includes("Bấm vào bất kỳ")) els.status.textContent = "";
  });
});

// ---------- Thiết bị micro ----------
async function loadDevices() {
  const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput");
  const current = els.device.value;
  els.device.innerHTML = "";
  devices.forEach((d, i) => {
    const opt = document.createElement("option");
    opt.value = d.deviceId;
    opt.textContent = d.label || `Micro ${i + 1}`;
    els.device.appendChild(opt);
  });
  if (current) els.device.value = current;
}
navigator.mediaDevices.addEventListener("devicechange", loadDevices);

// ---------- Timer ----------
const fmt = (ms) => {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const mmss = `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return h ? `${h}:${mmss}` : mmss;
};
function startTimer() {
  lastTick = performance.now();
  timerId = setInterval(() => {
    const now = performance.now();
    elapsedMs += now - lastTick;
    lastTick = now;
    els.timer.textContent = fmt(elapsedMs);
  }, 200);
}
const stopTimer = () => clearInterval(timerId);

// ---------- Level meter ----------
function drawMeter(analyser) {
  const ctx = els.meter.getContext("2d");
  const data = new Uint8Array(analyser.fftSize);
  const color = getComputedStyle(document.documentElement).getPropertyValue("--accent");
  const loop = () => {
    analyser.getByteTimeDomainData(data);
    const { width: w, height: h } = els.meter;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < data.length; i++) {
      const x = (i / data.length) * w, y = (data[i] / 255) * h;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    rafId = requestAnimationFrame(loop);
  };
  loop();
}

// ---------- Thu âm ----------
async function openStream(src) {
  if (src === "tab") {
    ownedStream = null; // stream tab được giữ lại cho lần thu sau
    recTitle = tabTitle;
    return tabStream;
  }
  if (src === "mic") {
    ownedStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: els.device.value ? { exact: els.device.value } : undefined,
        echoCancellation: true, noiseSuppression: true,
      },
    });
    loadDevices(); // sau khi cấp quyền mới có tên thiết bị
    recTitle = "";
    return ownedStream;
  }
  // display
  ownedStream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    selfBrowserSurface: "exclude",
    systemAudio: "include",
  });
  const audio = ownedStream.getAudioTracks();
  if (!audio.length) {
    stopTracks(ownedStream);
    throw new Error("Không có âm thanh. Khi chọn tab, nhớ bật “Chia sẻ cả âm thanh của thẻ”.");
  }
  // Người dùng bấm "Dừng chia sẻ" trên thanh của Chrome → dừng thu.
  ownedStream.getTracks().forEach((t) => (t.onended = () => isRecording() && stop()));
  recTitle = ownedStream.getVideoTracks()[0]?.label || "";
  return new MediaStream(audio);
}

async function start() {
  recSource = els.source.value;
  try {
    recStream = await openStream(recSource);
  } catch (err) {
    if (err.name !== "NotAllowedError" || recSource === "mic") {
      els.status.textContent = "Không bắt đầu được: " + err.message;
    } else {
      els.status.textContent = "Đã huỷ chọn tab.";
    }
    return;
  }

  const ctx = getCtx();
  ctx.resume().catch(() => {});
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  analyserSrc = ctx.createMediaStreamSource(recStream);
  analyserSrc.connect(analyser);
  drawMeter(analyser);

  chunks = [];
  recorder = new MediaRecorder(recStream, { audioBitsPerSecond: 256000 });
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = onRecorderStop;
  recorder.start(1000);

  elapsedMs = 0;
  els.timer.textContent = "00:00";
  startTimer();
  setUI("recording");
}

function togglePause() {
  if (recorder.state === "recording") {
    recorder.pause(); stopTimer(); setUI("paused");
  } else if (recorder.state === "paused") {
    recorder.resume(); startTimer(); setUI("recording");
  }
}

function stop() {
  if (!isRecording()) return;
  stopTimer();
  recorder.stop();
  stopTracks(ownedStream);
  ownedStream = null;
  cancelAnimationFrame(rafId);
  analyserSrc?.disconnect();
  setUI("encoding");
}

async function onRecorderStop() {
  const durationMs = elapsedMs;
  try {
    if (!chunks.length) throw new Error("Không có dữ liệu âm thanh.");
    const webm = new Blob(chunks, { type: recorder.mimeType });
    els.status.textContent = "Đang giải mã âm thanh…";
    const decoded = await getCtx().decodeAudioData(await webm.arrayBuffer());

    const channels = [];
    for (let c = 0; c < Math.min(decoded.numberOfChannels, 2); c++) channels.push(decoded.getChannelData(c));

    const mp3 = await encodeMp3(channels, decoded.sampleRate, Number(els.bitrate.value));
    addRecording(mp3, durationMs, recTitle);
    els.status.textContent = "Xong! Bấm “Tải MP3” để lưu file.";
  } catch (err) {
    console.error(err);
    els.status.textContent = "Lỗi khi chuyển sang MP3: " + err.message;
  }
  setUI("idle");
}

function encodeMp3(channels, sampleRate, kbps) {
  return new Promise((resolve, reject) => {
    const worker = new Worker("encoder-worker.js");
    worker.onmessage = (e) => {
      if (e.data.type === "progress") {
        els.status.textContent = `Đang chuyển sang MP3… ${Math.round(e.data.value * 100)}%`;
      } else {
        worker.terminate();
        resolve(e.data.blob);
      }
    };
    worker.onerror = (e) => { worker.terminate(); reject(new Error(e.message)); };
    worker.postMessage({ channels, sampleRate, kbps });
  });
}

// ---------- Danh sách ----------
function slugify(text) {
  return text
    .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d")
    .replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 50).toLowerCase();
}

function addRecording(blob, durationMs, title) {
  const empty = els.list.querySelector(".empty");
  if (empty) empty.remove();

  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const filename = `${slugify(title) || "recording"}-${stamp}.mp3`;
  const url = URL.createObjectURL(blob);

  const li = document.createElement("li");
  li.innerHTML = `
    <div class="name"><span></span><small></small></div>
    <audio controls></audio>
    <a download>⬇ Tải MP3</a>
    <button title="Xoá">✕</button>`;
  li.querySelector(".name span").textContent = filename;
  li.querySelector(".name small").textContent = `${fmt(durationMs)} · ${(blob.size / 1024 / 1024).toFixed(2)} MB`;
  li.querySelector("audio").src = url;
  const a = li.querySelector("a");
  a.href = url;
  a.download = filename;
  li.querySelector("button").onclick = () => {
    URL.revokeObjectURL(url);
    li.remove();
    if (!els.list.children.length) els.list.innerHTML = '<li class="empty">Chưa có bản ghi nào.</li>';
  };
  els.list.prepend(li);
}

// ---------- UI ----------
function setUI(state) {
  els.start.disabled = state !== "idle";
  els.pause.disabled = !(state === "recording" || state === "paused");
  els.stop.disabled = !(state === "recording" || state === "paused");
  els.source.disabled = els.device.disabled = els.bitrate.disabled = state !== "idle";
  els.pause.textContent = state === "paused" ? "▶ Tiếp tục" : "❚❚ Tạm dừng";
  if (state === "recording") els.status.textContent = "Đang thu âm…";
  if (state === "paused") els.status.textContent = "Đã tạm dừng";
}

els.start.onclick = start;
els.pause.onclick = togglePause;
els.stop.onclick = stop;
window.addEventListener("beforeunload", (e) => {
  if (isRecording()) e.preventDefault();
});

// Nhận stream tab từ background (panel đang mở sẵn)
chrome.runtime.onMessage.addListener(handleBackgroundMessage);

// ---------- Khởi tạo ----------
setUI("idle");
renderSource();
// Panel vừa mở → hỏi background xem có stream tab đang chờ không.
chrome.runtime.sendMessage({ type: "panel-ready" }).then(handleBackgroundMessage).catch(() => {});
