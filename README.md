# Audio Recorder MP3 – Chrome Extension

Thu âm từ micro ngay trong Chrome và tải về file `.mp3`.

## Cài đặt (chế độ dev)
1. Mở `chrome://extensions`
2. Bật **Developer mode** (góc phải trên)
3. Bấm **Load unpacked** → chọn thư mục `chrome-audio-recorder`
4. Ghim extension lên thanh công cụ, bấm vào icon → trình thu âm mở ở khung bên phải

> Đóng khung Side Panel khi đang thu sẽ dừng và mất bản ghi chưa tải.

## Sử dụng

### Thu nhạc đang phát trong tab (Suno, YouTube…) — dùng được khi đeo tai nghe
1. Mở tab Suno và phát bài hát
2. Bấm icon extension ngay trên tab đó → trình thu âm mở ở **khung bên phải (Side Panel)** với nguồn **🎵 Tab: …**
3. Bấm **Bắt đầu** → **Dừng** → **Tải MP3** (tên file lấy theo tiêu đề tab)

Bạn vẫn nghe bình thường qua tai nghe. Có thể thu nhiều bài liên tiếp mà không cần bấm lại icon.
Cách khác: chọn nguồn **🗂️ Chọn tab để thu…** → chọn tab trong hộp thoại của Chrome → bật *Chia sẻ cả âm thanh của thẻ*.

### Thu từ micro
- Chọn nguồn **🎙️ Micro**, chọn thiết bị và chất lượng (96–320 kbps)
- **Bắt đầu** → Chrome hỏi quyền micro lần đầu → **Cho phép**
- **Tạm dừng / Tiếp tục**, **Dừng** → file được chuyển sang MP3
- Bấm **Tải MP3** để lưu về máy (thư mục Downloads)

## Cấu trúc
| File | Vai trò |
|---|---|
| `manifest.json` | Manifest V3 |
| `background.js` | Bấm icon → mở/focus tab thu âm |
| `recorder.html/.css/.js` | Giao diện + thu âm bằng `MediaRecorder` |
| `encoder-worker.js` | Web Worker encode PCM → MP3 |
| `lib/lame.min.js` | [lamejs](https://github.com/zhuker/lamejs) 1.2.1 (MP3 encoder, LGPL) |

## Đóng gói lên Chrome Web Store
```bash
zip -r audio-recorder-mp3.zip . -x "*.DS_Store" -x "README.md"
```
Upload file zip tại https://chrome.google.com/webstore/devconsole (phí đăng ký dev 5 USD một lần).
Permission: `tabCapture` (thu âm thanh tab), `activeTab` (lấy tiêu đề tab khi bấm icon), `sidePanel` (hiện trình thu âm bên cạnh tab). Khi submit cần ghi lý do dùng các permission này.

## Mã QR ủng hộ
1. Tạo mã QR nhận tiền:
   - **Ngân hàng (VietQR):** mở app ngân hàng → *Nhận tiền / Mã QR của tôi* → lưu ảnh. Hoặc tạo tại https://vietqr.io
   - **MoMo / ZaloPay:** app → *Nhận tiền* → lưu mã QR
2. Đổi tên ảnh thành `donate-qr.png` và chép vào thư mục `assets/` (nên cắt vuông, khoảng 500×500)
3. Điền tên ngân hàng / số TK / chủ TK (tuỳ chọn) trong `donate.js`
4. Reload extension

Không có ảnh và không điền thông tin → khung ủng hộ tự ẩn.
