# MOTIC Affiliate Dashboard (web, chỉ email được cấp quyền)

Trang trong `docs/` không chứa số liệu. Người xem đăng nhập Google, Apps Script (`apps-script/Code.gs`) kiểm tra email rồi mới đọc Google Sheet.

## Thêm / bớt người xem
Đăng nhập bằng tài khoản chủ dashboard rồi bấm nút **Chia sẻ** ở góc trên. Có hiệu lực ngay, không cần deploy lại.
Chủ dashboard khai ở thuộc tính tập lệnh `ADMIN_EMAILS` của Apps Script.

Web chỉ đọc: muốn đổi tháng thì đổi ô F3 trong sheet.
