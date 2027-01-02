# Your Hearths — Frontend v4.3 · Compact Cinematic

Tinh chỉnh trực tiếp từ v4.3 Continuous Cinematic. Giữ nền toàn trang, WebGL, logo intro, Hero và cấu trúc dự án.

- **Bốn công cụ:** giữ nội dung gốc, màu nhấn riêng trên thẻ sản phẩm, không thay nền trang.
- **Trong ChatOS có gì?:** năm tab màu, bỏ điều hướng trước/sau, số trang, nút tự chạy và thẻ thông tin lặp cạnh điện thoại. Điện thoại gọn hơn, bố cục mobile không cuộn ngang tab.
- **ChatOS xử lý thế nào?:** thay phần demo nhiều lớp bằng luồng ngắn gồm hội thoại và tác vụ; ba tình huống tự chạy. Bỏ nút xác nhận/thử lại; dữ liệu chỉ minh họa.
- **Motion:** loop tính năng 5,6s; loop tình huống 6,4s. Tuyển chọn thủ công vẫn dùng được. Tạm dừng khi hover/focus bàn phím, ngoài viewport, tab ẩn hoặc reduced-motion. Không có nút nổi góc phải; tùy chọn giảm motion được đặt kín đáo tại footer cho accessibility.

## Chạy

Mở `frontend/index.html` bằng VS Code Live Server hoặc từ thư mục dự án:

```bash
python3 -m http.server 8000 --directory frontend
```

Truy cập http://localhost:8000. Không cần npm install để sử dụng trang.

## Kiểm tra

```bash
node tests/check.cjs
node tests/flow.cjs
```

Kiểm tra trình duyệt tùy chọn (cần executable Chromium):

```bash
npm install --no-save playwright
npx playwright install chromium
node tests/browser.cjs
```

Mô phỏng logic loop, chuyển tab, giảm motion, intro, scroll và WebGL đã đạt. Kiểm tra trực quan/FPS cần Chromium thực.
