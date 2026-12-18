# MOTIC Affiliate Dashboard (web)

Dashboard Aff Target chạy như một trang web độc lập. Số liệu lấy trực tiếp từ Google Sheet "Aff Target Planing" qua Google Apps Script.

```
apps-script/Code.gs   API đọc Google Sheet (chạy trên Google)
docs/                 Trang web (GitHub Pages chạy từ thư mục này)
  index.html, style.css, theme.css
  config.js           <- dán link Apps Script vào đây
  shim.js             nạp dữ liệu, vẽ lại khi bấm Làm mới / đổi tháng
  loaders.js          đọc từng bảng trong sheet
  app.js              biểu đồ, bảng, nút Tháng / Xuất Excel / Làm mới
  xlsx.js             xuất file Excel
```

## Bước 1: Tạo API bằng Apps Script (khoảng 3 phút)

1. Mở Google Sheet "Aff Target Planing" > **Extensions > Apps Script**.
2. Xóa code mẫu, dán toàn bộ nội dung `apps-script/Code.gs`, bấm **Save**.
3. Bấm **Deploy > New deployment** > biểu tượng bánh răng > chọn **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
4. Bấm **Deploy**, cho phép quyền truy cập (Authorize access) bằng tài khoản Google đang sở hữu sheet.
5. Copy **Web app URL** (dạng `https://script.google.com/macros/s/.../exec`).

Kiểm tra: mở link đó trên trình duyệt, thấy chữ JSON có `"kpi"`, `"nu"`... là được.

> Sau này nếu sửa `Code.gs`: Deploy > **Manage deployments** > Edit (bút chì) > Version: **New version** > Deploy. Link giữ nguyên.

## Bước 2: Điền link vào web

Mở `docs/config.js`, thay `apiUrl` bằng link vừa copy:

```js
window.MOTIC_CONFIG = {
  apiUrl: 'https://script.google.com/macros/s/AKfy.../exec',
  autoRefreshMinutes: 0, // ví dụ 10 = tự làm mới mỗi 10 phút
};
```

## Bước 3: Đẩy lên GitHub và bật GitHub Pages

1. Tạo repo mới trên GitHub, đẩy toàn bộ thư mục này lên (giữ nguyên cấu trúc).
2. Repo > **Settings > Pages** > Source: **Deploy from a branch** > Branch: `main`, folder: **`/docs`** > Save.
3. Đợi 1-2 phút, web chạy ở `https://<tên-github>.github.io/<tên-repo>/`.

Chạy thử trên máy trước khi đẩy: trong thư mục `docs`, chạy `npx http-server -p 8080` rồi mở http://localhost:8080.

## Lưu ý quan trọng

- **Ai có link web đều xem được số liệu.** GitHub Pages của repo public là công khai. Link Apps Script cũng vậy. Apps Script chỉ trả về các vùng số liệu dashboard cần, không mở cả file sheet.
- **Nút Tháng ghi vào ô F3 của sheet**, nên ai có link web cũng đổi được tháng cho mọi người. Muốn tắt: trong `Code.gs` đặt `ALLOW_MONTH_SWITCH = false` rồi deploy version mới.
- Sau khi đổi tháng, file VDO và LIVE cũng phải đang ở tháng đó thì số mới đủ (giống trong sheet).
- Bấm **Làm mới** là tải lại toàn bộ số từ sheet (mỗi lần khoảng 3-8 giây).
