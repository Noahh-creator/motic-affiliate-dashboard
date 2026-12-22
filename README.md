# MOTIC Affiliate Dashboard (web, chỉ email được cấp quyền)

Trang trong `docs/` không chứa số liệu. Người xem đăng nhập Google, Apps Script (`apps-script/Code.gs`) kiểm tra email rồi mới đọc Google Sheet.

## Thêm / bớt người xem
1. Google Cloud (project `motic-dashboard`) > Google Auth Platform > Audience > **Test users**: thêm email.
2. Apps Script > Cài đặt dự án > Thuộc tính tập lệnh > `ALLOWED_EMAILS`: thêm email (cách nhau bằng dấu phẩy). Có hiệu lực ngay, không cần deploy lại.

Web chỉ đọc: muốn đổi tháng thì đổi ô F3 trong sheet.
