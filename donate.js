// ===== CẤU HÌNH ỦNG HỘ: sửa thông tin của bạn ở đây =====
// Ảnh QR: đặt file vào assets/donate-qr.png (tạo QR ngân hàng/MoMo, xem README).
const DONATE = {
  title: "☕ Ủng hộ tác giả",
  message: "Extension miễn phí và không quảng cáo. Nếu thấy hữu ích, bạn có thể mời mình một ly cà phê. Cảm ơn bạn!",
  bank: "",        // vd: "Vietcombank"
  account: "",     // vd: "0123456789"
  owner: "",       // vd: "NGUYEN VAN A"
  link: "",        // tuỳ chọn, vd: "https://ko-fi.com/yourname" cho người dùng quốc tế
};

(function renderDonate() {
  const box = document.getElementById("donate");
  const img = box.querySelector("img");
  box.querySelector("h2").textContent = DONATE.title;
  box.querySelector(".msg").textContent = DONATE.message;

  const info = box.querySelector(".bank");
  const rows = [["Ngân hàng", DONATE.bank], ["Số TK", DONATE.account], ["Chủ TK", DONATE.owner]].filter(([, v]) => v);
  rows.forEach(([k, v]) => {
    const row = document.createElement("div");
    row.innerHTML = "<span></span><b></b>";
    row.querySelector("span").textContent = k;
    row.querySelector("b").textContent = v;
    if (k === "Số TK") {
      const btn = document.createElement("button");
      btn.textContent = "Sao chép";
      btn.onclick = async () => {
        await navigator.clipboard.writeText(v);
        btn.textContent = "Đã chép ✓";
        setTimeout(() => (btn.textContent = "Sao chép"), 1500);
      };
      row.appendChild(btn);
    }
    info.appendChild(row);
  });

  const a = box.querySelector("a.link");
  if (DONATE.link) { a.href = DONATE.link; a.hidden = false; }

  // Chỉ hiện khung khi có ảnh QR hoặc có thông tin tài khoản.
  img.onload = () => { img.hidden = false; box.hidden = false; };
  img.onerror = () => { if (rows.length || DONATE.link) box.hidden = false; };
  img.src = "assets/donate-qr.png";

  // Sau khi tải MP3 lần đầu trong phiên → nhắc nhẹ 1 lần.
  let nudged = false;
  document.getElementById("list").addEventListener("click", (e) => {
    if (nudged || box.hidden || !e.target.closest("a[download]")) return;
    nudged = true;
    setTimeout(() => {
      box.classList.add("pulse");
      box.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 800);
  });
})();
