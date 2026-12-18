/**
 * MOTIC Affiliate Dashboard - API đọc Google Sheet "Aff Target Planing".
 *
 * Cách dùng: dán file này vào Apps Script (Extensions > Apps Script trong chính Google Sheet),
 * rồi Deploy > New deployment > Web app:
 *   - Execute as: Me
 *   - Who has access: Anyone
 * Copy link Web app (.../exec) dán vào web/config.js.
 *
 * Web chỉ nhận đúng các vùng số liệu dưới đây, không lộ cả file sheet.
 */

// ID của Google Sheet. Để trống nếu script được tạo từ chính sheet (Extensions > Apps Script).
const SHEET_ID = '1OWBlpkBvF64kmDSpYabF22VL4tlYtXcYV5IFBWcwnZA';

// Cho phép web đổi ô Tháng (F3). Đặt false nếu chỉ muốn web xem số.
const ALLOW_MONTH_SWITCH = true;
const MONTH_CELL = "'Aff Target Planing '!F3";

// Các vùng dữ liệu, giống hệt dashboard trên claude.ai.
const RANGES = {
  kpi: "'Aff Target Planing '!A1:AI30",
  sessions: "'Aff Target Planing '!A28:AC60",
  nu: "'Shop Nữ'!A1:J200",
  nam: "'Shop Nam'!A1:J200",
  shp: "'Shopee'!A1:J200",
  months: "'Aff Target Planing '!AF120:AF170",
  history: 'SRC_VDO_WEEKLY!A1:M300',
};
// Bảng Target Live of phiên: cần cả link deal list trong ô.
const GRID_RANGES = { live_plan: ["'Shop Nữ'!A1:J80", "'Shop Nam'!A1:J80"] };

function doGet(e) {
  const p = (e && e.parameter) || {};
  let out;
  try {
    if (p.action === 'setMonth') out = setMonth_(p.month);
    else out = readAll_();
  } catch (err) {
    out = { error: { message: String(err && err.message || err) } };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function ss_() {
  return SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

// Bỏ dòng/ô trống ở cuối, giống Google Sheets API.
function trim_(values) {
  const rows = values.map(function (r) {
    let n = r.length;
    while (n > 0 && r[n - 1] === '') n--;
    return r.slice(0, n);
  });
  let m = rows.length;
  while (m > 0 && rows[m - 1].length === 0) m--;
  return rows.slice(0, m);
}

function readAll_() {
  const ss = ss_();
  const out = { fetchedAt: new Date().toISOString() };
  Object.keys(RANGES).forEach(function (id) {
    try {
      out[id] = { range: RANGES[id], values: trim_(ss.getRange(RANGES[id]).getDisplayValues()) };
    } catch (err) {
      out[id] = { error: { message: String(err && err.message || err) } };
    }
  });
  Object.keys(GRID_RANGES).forEach(function (id) {
    try {
      out[id] = { sheets: GRID_RANGES[id].map(function (a1) { return grid_(ss, a1); }) };
    } catch (err) {
      out[id] = { error: { message: String(err && err.message || err) } };
    }
  });
  return out;
}

// Trả về cùng dạng với Google Sheets API (sheets[].data[0].rowData[].values[].formattedValue / hyperlink).
function grid_(ss, a1) {
  const range = ss.getRange(a1);
  const sheet = range.getSheet();
  const shown = range.getDisplayValues();
  const formulas = range.getFormulas();
  const rich = range.getRichTextValues();
  const rowData = shown.map(function (row, r) {
    return {
      values: row.map(function (v, c) {
        const cell = { formattedValue: v };
        const link = linkOf_(ss, sheet, rich[r][c], formulas[r][c]);
        if (link) cell.hyperlink = link;
        return cell;
      }),
    };
  });
  return { properties: { title: sheet.getName() }, data: [{ startRow: range.getRow() - 1, rowData: rowData }] };
}

// Link trong ô: link gắn sẵn, hoặc link trong công thức HYPERLINK(...).
function linkOf_(ss, sheet, rt, formula) {
  try {
    const u = rt && rt.getLinkUrl();
    if (u) return u;
  } catch (e) {}
  if (!formula || !/HYPERLINK\s*\(/i.test(formula)) return null;
  const body = formula.slice(formula.search(/HYPERLINK\s*\(/i));
  const lit = body.match(/HYPERLINK\s*\(\s*"(https?:\/\/[^"]+)"/i);
  if (lit) return lit[1];
  // HYPERLINK('Tab'!$AL188&"";"...") hoặc HYPERLINK(AL188;...)
  const ref = body.match(/HYPERLINK\s*\(\s*(?:'([^']+)'|([A-Za-z0-9_]+))?!?\$?([A-Z]+)\$?(\d+)/i);
  if (!ref) return null;
  const tab = ref[1] || (body.indexOf('!') > 0 ? ref[2] : null);
  const sh = tab ? ss.getSheetByName(tab) : sheet;
  if (!sh) return null;
  const v = String(sh.getRange(ref[3] + ref[4]).getDisplayValue() || '').trim();
  return /^https?:\/\//.test(v) ? v : null;
}

function setMonth_(month) {
  if (!ALLOW_MONTH_SWITCH) return { error: { message: 'Web không được phép đổi tháng.' } };
  const m = String(month || '').match(/^(\d{1,2})\/(\d{4})$/);
  if (!m) return { error: { message: 'Tháng không hợp lệ: ' + month } };
  const allowed = trim_(ss_().getRange(RANGES.months).getDisplayValues()).map(function (r) { return String(r[0] || '').trim(); });
  const label = ('0' + m[1]).slice(-2) + '/' + m[2];
  if (allowed.indexOf(label) < 0 && allowed.indexOf(Number(m[1]) + '/' + m[2]) < 0) {
    return { error: { message: 'Tháng ' + label + ' không có trong danh sách tháng của sheet.' } };
  }
  ss_().getRange(MONTH_CELL).setValue(new Date(Number(m[2]), Number(m[1]) - 1, 1));
  SpreadsheetApp.flush();
  return { ok: true, month: label };
}
