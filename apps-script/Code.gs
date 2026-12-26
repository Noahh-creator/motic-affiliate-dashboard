/**
 * MOTIC Dashboard: máy chủ kiểm tra đăng nhập Google rồi mới trả số.
 * Đăng nhập Google một lần trên mỗi máy, sau đó máy đó giữ một mã phiên. Gỡ email là huỷ mọi mã phiên của email đó.
 * File này dán vào Apps Script; không ghi ID sheet hay email thật vào đây.
 * Cài đặt dự án > Thuộc tính tập lệnh:
 *   CLIENT_ID       = client ID của Google Cloud
 *   ALLOWED_EMAILS  = sep1@gmail.com, sep2@congty.com   (nút Chia sẻ trên web tự sửa ô này)
 *   ADMIN_EMAILS    = email chủ dashboard, người duy nhất được Chia sẻ / gỡ
 *   SHEET_ID        = ID file sheet (bỏ qua nếu script gắn với sheet)
 *   VIDEO_SHEET_ID  = ID file TRAKING DATA VIDEO (số video theo ngày cho ô Update Ngày)
 */
// ID sheet KHÔNG ghi trong code (repo công khai): đặt ở Thuộc tính tập lệnh SHEET_ID,
// hoặc để trống nếu script được tạo từ chính sheet (Tiện ích mở rộng > Apps Script).
function ss_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

const RANGES = {
  history: "SRC_VDO_WEEKLY!A1:M300",
  kpi: "'Aff Target Planing '!A1:AI150",
  months: "'Aff Target Planing '!AF120:AF170",
  nam: "'Shop Nam'!A1:J201",
  nu: "'Shop Nữ'!A1:J200",
  shp: "'Shopee'!A1:J200",
  sessions: "'Aff Target Planing '!A28:AC60",
  shp_tk: "'Aff Target Planing '!U1:AD150",
  runrate: "'Actual By Source'!A1:AL401",
  pfm_koc_kol: "'PFM KOC/KOL Nữ'!A1:M60",
  pfm_koc_kol_nam: "'PFM KOC/KOL Nam'!A1:M60"
};
// Vùng nằm ở file khác: chỉ đọc đúng vùng này, ID file đặt ở Thuộc tính tập lệnh
const OTHER_FILES = {
  raw_video_nu: {prop: 'VIDEO_SHEET_ID', a1: "'RAW Video Nữ'!AI1:AJ60"}
};
const MONTH_TAB = 'Aff Target Planing '; // tab có ô chọn tháng F3
const LIVE_PLAN = ["'Shop Nữ'!A1:J80", "'Shop Nam'!A1:J80"];

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    sweep_();
    const user = req.session ? checkSession_(req.session) : checkToken_(req.idToken);
    if (!user) return json_({ok: false, error: 'expired'});
    const admin = admins_().indexOf(user) !== -1;
    if (!admin && allowed_().indexOf(user) === -1) return json_({ok: false, error: 'forbidden', email: user});
    if (req.action === 'logout') {
      if (req.session) endSession_(user, req.session);
      return json_({ok: true});
    }
    if (req.action) {
      if (!admin) return json_({ok: false, error: 'not_admin'});
      return json_(req.action === 'month' ? month_(req.month) : share_(req.action, req.email));
    }
    const out = {ok: true, email: user, isAdmin: admin, data: readAll_()};
    if (!req.session) out.session = newSession_(user);
    return json_(out);
  } catch (err) {
    console.error(err);
    return json_({ok: false, error: 'server'});
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function emails_(key) {
  const list = PropertiesService.getScriptProperties().getProperty(key) || '';
  return list.split(/[,;\s]+/).map(function (s) { return s.trim().toLowerCase(); }).filter(String);
}
function allowed_() { return emails_('ALLOWED_EMAILS'); }
function admins_() { return emails_('ADMIN_EMAILS'); }

// ---- Phiên đăng nhập: mỗi email một thuộc tính PHIEN_<email>, giữ mã băm của từng máy (tối đa 20 máy) ----
const SESSION_PREFIX = 'PHIEN_';

function hash_(s) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s));
}
function sessions_(email) {
  return JSON.parse(PropertiesService.getScriptProperties().getProperty(SESSION_PREFIX + email) || '[]');
}
function saveSessions_(email, change) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const list = change(sessions_(email));
    PropertiesService.getScriptProperties().setProperty(SESSION_PREFIX + email, JSON.stringify(list));
  } finally {
    lock.releaseLock();
  }
}
function newSession_(email) {
  const secret = Utilities.getUuid() + Utilities.getUuid();
  saveSessions_(email, function (list) { return list.concat(hash_(secret)).slice(-20); });
  return Utilities.base64EncodeWebSafe(email) + '.' + secret;
}
function checkSession_(session) {
  const parts = String(session).split('.');
  if (parts.length !== 2) return null;
  let email;
  try {
    email = Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString();
  } catch (err) {
    return null;
  }
  return sessions_(email).indexOf(hash_(parts[1])) === -1 ? null : email;
}
function endSession_(email, session) {
  const gone = hash_(String(session).split('.')[1]);
  saveSessions_(email, function (list) { return list.filter(function (h) { return h !== gone; }); });
}
function dropSessions_(email) {
  PropertiesService.getScriptProperties().deleteProperty(SESSION_PREFIX + email);
}
// Email không còn trong danh sách (gỡ bằng nút Chia sẻ hoặc sửa tay thuộc tính) thì mất hết phiên
function sweep_() {
  const keep = admins_().concat(allowed_());
  PropertiesService.getScriptProperties().getKeys().forEach(function (k) {
    if (k.indexOf(SESSION_PREFIX) === 0 && keep.indexOf(k.slice(SESSION_PREFIX.length)) === -1) dropSessions_(k.slice(SESSION_PREFIX.length));
  });
}

// Xem / thêm / gỡ người xem. doPost chỉ gọi hàm này cho email trong ADMIN_EMAILS.
function share_(action, email) {
  if (['list', 'add', 'remove'].indexOf(action) === -1) return {ok: false, error: 'bad_action'};
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const admins = admins_();
    let list = allowed_();
    if (action !== 'list') {
      const mail = String(email || '').trim().toLowerCase();
      if (mail.length > 100 || !/^[^\s@,;<>"']+@[^\s@,;<>"']+\.[^\s@,;<>"']+$/.test(mail)) return {ok: false, error: 'bad_email'};
      if (action === 'add' && list.indexOf(mail) === -1) {
        if (list.length >= 100) return {ok: false, error: 'full'};
        list.push(mail);
        dropSessions_(mail); // thêm lại thì phải đăng nhập lại
      }
      if (action === 'remove') {
        if (admins.indexOf(mail) !== -1) return {ok: false, error: 'is_admin'};
        list = list.filter(function (m) { return m !== mail; });
        dropSessions_(mail);
      }
      PropertiesService.getScriptProperties().setProperty('ALLOWED_EMAILS', list.join(', '));
      console.log(action + ': ' + mail);
    }
    return {ok: true, admins: admins, viewers: list.filter(function (m) { return admins.indexOf(m) === -1; })};
  } finally {
    lock.releaseLock();
  }
}

// Đổi tháng của báo cáo = ghi ô F3. Chỉ chủ dashboard (doPost đã chặn) và chỉ nhận tháng có trong danh sách cột AF.
function month_(month) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = ss_();
    const norm = function (v) {
      const m = String(v || '').trim().match(/^(\d{1,2})\/(\d{4})$/);
      return m ? ('0' + m[1]).slice(-2) + '/' + m[2] : '';
    };
    const want = norm(month);
    const list = range_(ss, RANGES.months).range.getDisplayValues().map(function (r) { return norm(r[0]); });
    if (!want || list.indexOf(want) === -1) return {ok: false, error: 'bad_month'};
    const serial = (Date.UTC(Number(want.slice(3)), Number(want.slice(0, 2)) - 1, 1) - Date.UTC(1899, 11, 30)) / 86400000;
    ss.getSheetByName(MONTH_TAB).getRange('F3').setValue(serial);
    SpreadsheetApp.flush();
    console.log('month: ' + want);
    return {ok: true, month: want};
  } finally {
    lock.releaseLock();
  }
}

// Hỏi Google xem token đăng nhập có thật, đúng ứng dụng và còn hạn không
function checkToken_(token) {
  if (!token) return null;
  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token), {muteHttpExceptions: true});
  if (res.getResponseCode() !== 200) return null;
  const t = JSON.parse(res.getContentText());
  const clientId = PropertiesService.getScriptProperties().getProperty('CLIENT_ID');
  if (!clientId || t.aud !== clientId) return null;
  if (t.iss !== 'accounts.google.com' && t.iss !== 'https://accounts.google.com') return null;
  if (String(t.email_verified) !== 'true' || Number(t.exp) * 1000 < Date.now()) return null;
  return String(t.email).toLowerCase();
}

function range_(ss, a1) {
  const i = a1.lastIndexOf('!');
  const name = a1.slice(0, i).replace(/^'|'$/g, '');
  const sheet = ss.getSheetByName(name);
  if (!sheet) throw new Error('Không thấy tab ' + name);
  const m = a1.slice(i + 1).match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/);
  const col = function (s) { return s.split('').reduce(function (n, c) { return n * 26 + c.charCodeAt(0) - 64; }, 0); };
  const r1 = Number(m[2]), c1 = col(m[1]);
  const r2 = Math.min(Number(m[4]), sheet.getMaxRows()), c2 = Math.min(col(m[3]), sheet.getMaxColumns());
  return {name: name, range: (r2 >= r1 && c2 >= c1) ? sheet.getRange(r1, c1, r2 - r1 + 1, c2 - c1 + 1) : null};
}

// Bỏ ô trống ở cuối dòng/cuối bảng, giống Google Sheets API
function trim_(rows) {
  const out = rows.map(function (r) {
    let n = r.length;
    while (n && r[n - 1] === '') n--;
    return r.slice(0, n);
  });
  while (out.length && !out[out.length - 1].length) out.pop();
  return out;
}

function readAll_() {
  const ss = ss_();
  const data = {};
  Object.keys(RANGES).forEach(function (id) {
    try {
      const r = range_(ss, RANGES[id]).range;
      data[id] = {values: r ? trim_(r.getDisplayValues()) : []};
    } catch (err) {
      data[id] = {error: String(err.message || err)};
    }
  });
  Object.keys(OTHER_FILES).forEach(function (id) {
    try {
      const fileId = PropertiesService.getScriptProperties().getProperty(OTHER_FILES[id].prop);
      if (!fileId) throw new Error('Chưa đặt thuộc tính ' + OTHER_FILES[id].prop);
      const r = range_(SpreadsheetApp.openById(fileId), OTHER_FILES[id].a1).range;
      data[id] = {values: r ? trim_(r.getDisplayValues()) : []};
    } catch (err) { // không gửi chi tiết lỗi về trình duyệt: có thể chứa ID file
      console.error(id + ': ' + (err.message || err));
      data[id] = {error: 'Không đọc được file số video'};
    }
  });
  try {
    data.live_plan = {sheets: LIVE_PLAN.map(function (a1) {
      const x = range_(ss, a1);
      const text = x.range.getDisplayValues();
      const rich = x.range.getRichTextValues();
      const formulas = x.range.getFormulas();
      return {properties: {title: x.name}, data: [{startRow: 0, rowData: text.map(function (row, i) {
        return {values: row.map(function (v, j) {
          const cell = {};
          if (v !== '') cell.formattedValue = v;
          let link = null;
          const rt = rich[i][j];
          if (rt) {
            link = rt.getLinkUrl();
            if (!link) rt.getRuns().some(function (run) { link = run.getLinkUrl(); return !!link; });
          }
          if (!link) {
            const f = formulas[i][j].match(/HYPERLINK\(\s*"([^"]+)"/i);
            if (f) link = f[1];
          }
          if (link) cell.hyperlink = link;
          return cell;
        })};
      })}]};
    })};
  } catch (err) {
    data.live_plan = {error: String(err.message || err)};
  }
  return data;
}

// Chạy tay 1 lần trong trình soạn Apps Script để cấp quyền và kiểm tra đọc được sheet
function kiemTra() {
  const d = readAll_();
  Object.keys(d).forEach(function (k) { console.log(k + ': ' + (d[k].error || 'OK')); });
  console.log('Email được xem: ' + allowed_().join(', '));
  console.log('Chủ dashboard: ' + admins_().join(', '));
  UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=x', {muteHttpExceptions: true});
}
