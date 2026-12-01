// Bấm icon → mở Side Panel (khung bên phải, cùng cửa sổ, không mở tab mới)
// và lấy stream âm thanh của tab hiện tại (vd. Suno) gửi sang panel.
let pending = null; // giữ stream id nếu panel chưa load xong

chrome.action.onClicked.addListener((tab) => {
  // sidePanel.open phải gọi ngay trong user gesture, trước mọi await.
  chrome.sidePanel.open({ windowId: tab.windowId }).catch(console.error);
  captureTab(tab);
});

async function captureTab(tab) {
  if (!/^https?:/.test(tab.url || "")) return; // chrome://, trang extension… không thu được
  let msg;
  try {
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
    msg = { type: "tab-stream", streamId, tabId: tab.id, title: tab.title || "Tab" };
  } catch (err) {
    msg = { type: "tab-stream-error", tabId: tab.id, message: err.message };
  }
  pending = msg;
  // Panel đang mở sẵn → nhận ngay. Chưa mở → panel sẽ hỏi lại qua "panel-ready".
  chrome.runtime.sendMessage(msg).then(() => (pending = null)).catch(() => {});
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "panel-ready") {
    sendResponse(pending);
    pending = null;
  }
});
