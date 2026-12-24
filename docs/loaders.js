// Cách đọc từng vùng của Google Sheet "Aff Target Planing" thành bảng dữ liệu.
dash.loader('kpi', {description: 'Đọc 3 khối Shop Nữ / Shop Nam / Shopee: mỗi chỉ tiêu thành 1 dòng (target, thực đạt, % hoàn thành, kỳ vọng, lệch tiến độ, status), cộng các ô thông tin tháng.', fn: ({answer}) => {
  const num = (s) => {
    if (s == null) return null;
    let t = String(s).replace(/[₫\s]/g, '');
    if (!t || t === '-' || t.startsWith('#')) return null;
    const pct = t.endsWith('%');
    if (pct) t = t.slice(0, -1);
    t = t.replace(/\./g, '').replace(',', '.');
    const n = Number(t);
    if (!Number.isFinite(n)) return null;
    return pct ? Number((n / 100).toFixed(8)) : n;
  };
  const V = (answer && answer.values) || [];
  if (!V.length) throw new Error((answer && answer.error && (answer.error.message || answer.error)) || 'Google Sheets không trả về ô nào trong vùng này');
  const txt = (r, c) => (V[r] && V[r][c] != null ? String(V[r][c]).trim() : '');
  const shops = [{id: 'nu', name: 'Shop Nữ', c: 0}, {id: 'nam', name: 'Shop Nam', c: 10}, {id: 'shp', name: 'Shopee', c: 20}];
  const map = [[/^GMV Aff/i, 'gmv_total'], [/^Tổng GMV/i, null], [/^NMV Aff/i, 'nmv_total'], [/^NMV Video$/i, 'nmv_video'], [/^NMV Live$/i, 'nmv_live'],
    [/^(GMV Video|GMV)$/i, 'gmv_video'], [/^(Số )?video$/i, 'videos'],
    [/^(Số )?KOC$/i, 'koc'], [/^GMV Live$/i, 'gmv_live'], [/^Số phiên/i, 'sessions'], [/^ROAS/i, 'roas'],
    [/^GMV Social$/i, 'gmv_social'], [/^Số bài/i, 'posts']];
  const columns = ['key', 'shop_id', 'shop', 'section', 'metric', 'label', 'unit', 'target', 'actual', 'pct', 'gap', 'expected', 'deviation', 'status'];
  const rows = [];
  const add = (o) => rows.push(Object.fromEntries(columns.map((k) => [k, o[k] ?? null])));
  for (const s of shops) {
    let section = 'Tổng';
    for (let r = 0; r < V.length; r++) {
      const label = txt(r, s.c);
      if (/^TỔNG KẾT/i.test(label)) break;
      if (/^TARGET VIDEO/i.test(label)) { section = 'Video'; continue; }
      if (/^TARGET LIVE/i.test(label)) { section = 'Live'; continue; }
      if (/^TARGET SOCIAL/i.test(label)) { section = 'Social'; continue; }
      const unit = txt(r, s.c + 1);
      if (!label || !unit || /^(Unit|Đơn vị)$/i.test(unit)) continue;
      const m = map.find(([re]) => re.test(label));
      if (!m || !m[1]) continue;
      add({key: s.id + ':' + m[1], shop_id: s.id, shop: s.name, section, metric: m[1], label, unit,
        target: num(txt(r, s.c + 2)), actual: num(txt(r, s.c + 3)), pct: num(txt(r, s.c + 4)), gap: num(txt(r, s.c + 5)),
        expected: num(txt(r, s.c + 6)), deviation: num(txt(r, s.c + 7)), status: txt(r, s.c + 8) || null});
    }
  }
  // Facts about the month, from the top-left cells and the source column (AF/AG)
  for (let r = 0; r < V.length; r++) {
    if (txt(r, 0) === '% Completion') {
      add({key: 'meta:time', shop_id: 'all', section: 'Meta', metric: 'time', label: 'Thời gian đã qua', unit: '%', actual: num(txt(r, 1))});
      add({key: 'meta:near', shop_id: 'all', section: 'Meta', metric: 'near', label: 'Ngưỡng gần đạt', unit: '%', actual: num(txt(r, 3))});
      add({key: 'meta:month', shop_id: 'all', section: 'Meta', metric: 'month', label: txt(r, 5) || null});
    }
    if (/^⚠/.test(txt(r, 0))) add({key: 'meta:warning', shop_id: 'all', section: 'Meta', metric: 'warning', label: txt(r, 0)});
    if (txt(r, 31) === 'Số ngày đã qua') add({key: 'meta:days', shop_id: 'all', section: 'Meta', metric: 'days', label: 'Số ngày đã qua', unit: 'ngày', actual: num(txt(r, 32))});
    if (txt(r, 31) === 'ROAS mục tiêu') add({key: 'meta:roas_target', shop_id: 'all', section: 'Meta', metric: 'roas_target', label: 'ROAS mục tiêu', actual: num(txt(r, 32))});
    if (txt(r, 31) === 'ROAS tối thiểu') add({key: 'meta:roas_min', shop_id: 'all', section: 'Meta', metric: 'roas_min', label: 'ROAS tối thiểu', actual: num(txt(r, 32))});
  }
  if (!rows.some((r) => r.metric === 'gmv_total')) throw new Error('Không tìm thấy dòng "GMV Aff (Video + Live)" trong tab Aff Target Planing');
  return {columns, rows};
}});

dash.loader('sessions', {description: 'Đọc bảng "Tổng kết tháng: kết quả từng phiên Live" của 3 shop, mỗi phiên 1 dòng.', fn: ({answer}) => {
  const num = (s) => {
    if (s == null) return null;
    let t = String(s).replace(/[₫\s]/g, '');
    if (!t || t === '-' || t.startsWith('#')) return null;
    const pct = t.endsWith('%');
    if (pct) t = t.slice(0, -1);
    t = t.replace(/\./g, '').replace(',', '.');
    const n = Number(t);
    if (!Number.isFinite(n)) return null;
    return pct ? Number((n / 100).toFixed(8)) : n;
  };
  const V = (answer && answer.values) || [];
  if (!V.length) throw new Error((answer && answer.error && (answer.error.message || answer.error)) || 'Google Sheets không trả về ô nào trong vùng này');
  const txt = (r, c) => (V[r] && V[r][c] != null ? String(V[r][c]).trim() : '');
  const shops = [{id: 'nu', name: 'Shop Nữ', c: 0}, {id: 'nam', name: 'Shop Nam', c: 10}, {id: 'shp', name: 'Shopee', c: 20}];
  const columns = ['shop_id', 'shop', 'kol', 'date', 'date_iso', 'off_plan', 'gmv_target', 'gmv_actual', 'pct', 'nmv', 'cancel_rate', 'cost', 'roas', 'note'];
  const rows = [];
  for (const s of shops) {
    let r = 0;
    while (r < V.length && !(txt(r, s.c) === 'KOL' && /Ngày/i.test(txt(r, s.c + 1)))) r++;
    for (r = r + 1; r < V.length; r++) {
      const kol = txt(r, s.c);
      if (/^(Tổng|NHẬN XÉT)/i.test(kol)) break;
      if (!kol) continue;
      const cells = [2, 3, 5, 6, 7, 8].map((k) => num(txt(r, s.c + k)));
      if (cells.every((v) => v == null)) continue;
      const date = txt(r, s.c + 1) || null;
      const d = date && date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      const pctCell = txt(r, s.c + 4);
      rows.push({shop_id: s.id, shop: s.name, kol, date, date_iso: d ? d[3] + '-' + d[2].padStart(2, '0') + '-' + d[1].padStart(2, '0') : null,
        off_plan: /ngoài plan/i.test(kol), gmv_target: cells[0], gmv_actual: cells[1], pct: num(pctCell), nmv: cells[2],
        cancel_rate: cells[3], cost: cells[4], roas: cells[5], note: num(pctCell) == null && pctCell && pctCell !== '-' ? pctCell : null});
    }
  }
  return {columns, rows};
}});

dash.loader('nu', {description: 'Đọc bảng PIC, bảng theo tuần (Video/Live/Social) và bảng chi phí của tab Shop Nữ.', fn: ({answer}) => {
  const num = (s) => {
    if (s == null) return null;
    let t = String(s).replace(/[₫\s]/g, '');
    if (!t || t === '-' || t.startsWith('#')) return null;
    const pct = t.endsWith('%');
    if (pct) t = t.slice(0, -1);
    t = t.replace(/\./g, '').replace(',', '.');
    const n = Number(t);
    if (!Number.isFinite(n)) return null;
    return pct ? Number((n / 100).toFixed(8)) : n;
  };
  const V = (answer && answer.values) || [];
  if (!V.length) throw new Error((answer && answer.error && (answer.error.message || answer.error)) || 'Google Sheets không trả về ô nào trong vùng này');
  const txt = (r, c) => (V[r] && V[r][c] != null ? String(V[r][c]).trim() : '');
  const columns = ['table', 'name', 'group', 'video_target', 'video_actual', 'video_pct', 'video_gap', 'koc_target', 'koc_actual', 'koc_pct',
    'gmv_target', 'gmv_actual', 'gmv_pct', 'gmv_gap', 'qty_target', 'qty_actual', 'qty_pct',
    'unit', 'budget', 'used', 'used_pct', 'run_rate', 'run_rate_pct', 'remaining', 'status'];
  const rows = [];
  const add = (o) => rows.push(Object.fromEntries(columns.map((k) => [k, o[k] ?? null])));
  let group = null;
  for (let r = 0; r < V.length; r++) {
    const a = txt(r, 0), b = txt(r, 1), c = txt(r, 2);
    if (/^CHI PHÍ VIDEO/i.test(a)) group = 'Video';
    if (/^CHI PHÍ LIVE/i.test(a)) group = 'Live';
    if (a === 'PIC' && /video target/i.test(b)) {
      for (r = r + 1; r < V.length; r++) {
        const n = txt(r, 0);
        if (/^(Tổng|ACTUAL|TARGET)/i.test(n)) break;
        if (!n) continue;
        add({table: 'pic', name: n, video_target: num(txt(r, 1)), video_actual: num(txt(r, 2)), video_pct: num(txt(r, 3)), video_gap: num(txt(r, 4)),
          koc_target: num(txt(r, 5)), koc_actual: num(txt(r, 6)), koc_pct: num(txt(r, 7)), status: txt(r, 8) || null});
      }
      continue;
    }
    if (/^(VIDEO|LIVE|SOCIAL)$/.test(a) && /GMV target/i.test(b)) {
      const kind = a.toLowerCase();
      for (r = r + 1; r < V.length && /^Week\s*\d/i.test(txt(r, 0)); r++) {
        add({table: 'week_' + kind, name: txt(r, 0), gmv_target: num(txt(r, 1)), gmv_actual: num(txt(r, 2)), gmv_pct: num(txt(r, 3)), gmv_gap: num(txt(r, 4)),
          qty_target: num(txt(r, 5)), qty_actual: num(txt(r, 6)), qty_pct: num(txt(r, 7)), status: txt(r, 8) || null});
      }
      if (/^Tổng$/i.test(txt(r, 0))) {
        add({table: 'week_' + kind + '_total', name: 'Tổng', gmv_target: num(txt(r, 1)), gmv_actual: num(txt(r, 2)), gmv_pct: num(txt(r, 3)), gmv_gap: num(txt(r, 4)),
          qty_target: num(txt(r, 5)), qty_actual: num(txt(r, 6)), qty_pct: num(txt(r, 7)), status: txt(r, 8) || null});
        r++;
      }
      r--;
      continue;
    }
    if (a === 'Chỉ tiêu' && /Ngân sách/i.test(c) && group) {
      for (r = r + 1; r < V.length && txt(r, 0) && !/^Run rate/i.test(txt(r, 0)); r++) {
        add({table: 'cost', group, name: txt(r, 0), unit: txt(r, 1) || null, budget: num(txt(r, 2)), used: num(txt(r, 3)), used_pct: num(txt(r, 4)),
          run_rate: num(txt(r, 5)), run_rate_pct: num(txt(r, 6)), remaining: num(txt(r, 7)), status: txt(r, 8) || null});
      }
      r--;
    }
  }
  if (!rows.length) throw new Error('Không tìm thấy bảng PIC, bảng tuần hay bảng chi phí trong tab này');
  return {columns, rows};
}});

dash.loader('nam', {description: 'Đọc bảng PIC, bảng theo tuần (Video/Live) và bảng chi phí của tab Shop Nam.', fn: ({answer}) => {
  const num = (s) => {
    if (s == null) return null;
    let t = String(s).replace(/[₫\s]/g, '');
    if (!t || t === '-' || t.startsWith('#')) return null;
    const pct = t.endsWith('%');
    if (pct) t = t.slice(0, -1);
    t = t.replace(/\./g, '').replace(',', '.');
    const n = Number(t);
    if (!Number.isFinite(n)) return null;
    return pct ? Number((n / 100).toFixed(8)) : n;
  };
  const V = (answer && answer.values) || [];
  if (!V.length) throw new Error((answer && answer.error && (answer.error.message || answer.error)) || 'Google Sheets không trả về ô nào trong vùng này');
  const txt = (r, c) => (V[r] && V[r][c] != null ? String(V[r][c]).trim() : '');
  const columns = ['table', 'name', 'group', 'video_target', 'video_actual', 'video_pct', 'video_gap', 'koc_target', 'koc_actual', 'koc_pct',
    'gmv_target', 'gmv_actual', 'gmv_pct', 'gmv_gap', 'qty_target', 'qty_actual', 'qty_pct',
    'unit', 'budget', 'used', 'used_pct', 'run_rate', 'run_rate_pct', 'remaining', 'status'];
  const rows = [];
  const add = (o) => rows.push(Object.fromEntries(columns.map((k) => [k, o[k] ?? null])));
  let group = null;
  for (let r = 0; r < V.length; r++) {
    const a = txt(r, 0), b = txt(r, 1), c = txt(r, 2);
    if (/^CHI PHÍ VIDEO/i.test(a)) group = 'Video';
    if (/^CHI PHÍ LIVE/i.test(a)) group = 'Live';
    if (a === 'PIC' && /video target/i.test(b)) {
      for (r = r + 1; r < V.length; r++) {
        const n = txt(r, 0);
        if (/^(Tổng|ACTUAL|TARGET)/i.test(n)) break;
        if (!n) continue;
        add({table: 'pic', name: n, video_target: num(txt(r, 1)), video_actual: num(txt(r, 2)), video_pct: num(txt(r, 3)), video_gap: num(txt(r, 4)),
          koc_target: num(txt(r, 5)), koc_actual: num(txt(r, 6)), koc_pct: num(txt(r, 7)), status: txt(r, 8) || null});
      }
      continue;
    }
    if (/^(VIDEO|LIVE|SOCIAL)$/.test(a) && /GMV target/i.test(b)) {
      const kind = a.toLowerCase();
      for (r = r + 1; r < V.length && /^Week\s*\d/i.test(txt(r, 0)); r++) {
        add({table: 'week_' + kind, name: txt(r, 0), gmv_target: num(txt(r, 1)), gmv_actual: num(txt(r, 2)), gmv_pct: num(txt(r, 3)), gmv_gap: num(txt(r, 4)),
          qty_target: num(txt(r, 5)), qty_actual: num(txt(r, 6)), qty_pct: num(txt(r, 7)), status: txt(r, 8) || null});
      }
      if (/^Tổng$/i.test(txt(r, 0))) {
        add({table: 'week_' + kind + '_total', name: 'Tổng', gmv_target: num(txt(r, 1)), gmv_actual: num(txt(r, 2)), gmv_pct: num(txt(r, 3)), gmv_gap: num(txt(r, 4)),
          qty_target: num(txt(r, 5)), qty_actual: num(txt(r, 6)), qty_pct: num(txt(r, 7)), status: txt(r, 8) || null});
        r++;
      }
      r--;
      continue;
    }
    if (a === 'Chỉ tiêu' && /Ngân sách/i.test(c) && group) {
      for (r = r + 1; r < V.length && txt(r, 0) && !/^Run rate/i.test(txt(r, 0)); r++) {
        add({table: 'cost', group, name: txt(r, 0), unit: txt(r, 1) || null, budget: num(txt(r, 2)), used: num(txt(r, 3)), used_pct: num(txt(r, 4)),
          run_rate: num(txt(r, 5)), run_rate_pct: num(txt(r, 6)), remaining: num(txt(r, 7)), status: txt(r, 8) || null});
      }
      r--;
    }
  }
  if (!rows.length) throw new Error('Không tìm thấy bảng PIC, bảng tuần hay bảng chi phí trong tab này');
  return {columns, rows};
}});

dash.loader('shp', {description: 'Đọc bảng theo tuần (Video/Live/Social) và bảng chi phí của tab Shopee.', fn: ({answer}) => {
  const num = (s) => {
    if (s == null) return null;
    let t = String(s).replace(/[₫\s]/g, '');
    if (!t || t === '-' || t.startsWith('#')) return null;
    const pct = t.endsWith('%');
    if (pct) t = t.slice(0, -1);
    t = t.replace(/\./g, '').replace(',', '.');
    const n = Number(t);
    if (!Number.isFinite(n)) return null;
    return pct ? Number((n / 100).toFixed(8)) : n;
  };
  const V = (answer && answer.values) || [];
  if (!V.length) throw new Error((answer && answer.error && (answer.error.message || answer.error)) || 'Google Sheets không trả về ô nào trong vùng này');
  const txt = (r, c) => (V[r] && V[r][c] != null ? String(V[r][c]).trim() : '');
  const columns = ['table', 'name', 'group', 'video_target', 'video_actual', 'video_pct', 'video_gap', 'koc_target', 'koc_actual', 'koc_pct',
    'gmv_target', 'gmv_actual', 'gmv_pct', 'gmv_gap', 'qty_target', 'qty_actual', 'qty_pct',
    'unit', 'budget', 'used', 'used_pct', 'run_rate', 'run_rate_pct', 'remaining', 'status'];
  const rows = [];
  const add = (o) => rows.push(Object.fromEntries(columns.map((k) => [k, o[k] ?? null])));
  let group = null;
  for (let r = 0; r < V.length; r++) {
    const a = txt(r, 0), b = txt(r, 1), c = txt(r, 2);
    if (/^CHI PHÍ VIDEO/i.test(a)) group = 'Video';
    if (/^CHI PHÍ LIVE/i.test(a)) group = 'Live';
    if (a === 'PIC' && /video target/i.test(b)) {
      for (r = r + 1; r < V.length; r++) {
        const n = txt(r, 0);
        if (/^(Tổng|ACTUAL|TARGET)/i.test(n)) break;
        if (!n) continue;
        add({table: 'pic', name: n, video_target: num(txt(r, 1)), video_actual: num(txt(r, 2)), video_pct: num(txt(r, 3)), video_gap: num(txt(r, 4)),
          koc_target: num(txt(r, 5)), koc_actual: num(txt(r, 6)), koc_pct: num(txt(r, 7)), status: txt(r, 8) || null});
      }
      continue;
    }
    if (/^(VIDEO|LIVE|SOCIAL)$/.test(a) && /GMV target/i.test(b)) {
      const kind = a.toLowerCase();
      for (r = r + 1; r < V.length && /^Week\s*\d/i.test(txt(r, 0)); r++) {
        add({table: 'week_' + kind, name: txt(r, 0), gmv_target: num(txt(r, 1)), gmv_actual: num(txt(r, 2)), gmv_pct: num(txt(r, 3)), gmv_gap: num(txt(r, 4)),
          qty_target: num(txt(r, 5)), qty_actual: num(txt(r, 6)), qty_pct: num(txt(r, 7)), status: txt(r, 8) || null});
      }
      if (/^Tổng$/i.test(txt(r, 0))) {
        add({table: 'week_' + kind + '_total', name: 'Tổng', gmv_target: num(txt(r, 1)), gmv_actual: num(txt(r, 2)), gmv_pct: num(txt(r, 3)), gmv_gap: num(txt(r, 4)),
          qty_target: num(txt(r, 5)), qty_actual: num(txt(r, 6)), qty_pct: num(txt(r, 7)), status: txt(r, 8) || null});
        r++;
      }
      r--;
      continue;
    }
    if (a === 'Chỉ tiêu' && /Ngân sách/i.test(c) && group) {
      for (r = r + 1; r < V.length && txt(r, 0) && !/^Run rate/i.test(txt(r, 0)); r++) {
        add({table: 'cost', group, name: txt(r, 0), unit: txt(r, 1) || null, budget: num(txt(r, 2)), used: num(txt(r, 3)), used_pct: num(txt(r, 4)),
          run_rate: num(txt(r, 5)), run_rate_pct: num(txt(r, 6)), remaining: num(txt(r, 7)), status: txt(r, 8) || null});
      }
      r--;
    }
  }
  if (!rows.length) throw new Error('Không tìm thấy bảng PIC, bảng tuần hay bảng chi phí trong tab này');
  return {columns, rows};
}});

dash.loader('live_plan', {description: 'Đọc bảng TARGET LIVE OF PHIÊN (Shop Nữ) và bảng plan phiên Live của Shop Nam, kèm link deal list trong ô.', fn: ({answer}) => {
  const root = answer && (answer.content || answer);
  const sheets = (root && root.sheets) || [];
  if (!sheets.length) throw new Error((answer && answer.error && (answer.error.message || answer.error)) || 'Google Sheets không trả về tab nào');
  const num = (s) => {
    let t = String(s ?? '').replace(/[₫\s]/g, '');
    if (!t || t === '-' || t.startsWith('#')) return null;
    const pct = t.endsWith('%');
    if (pct) t = t.slice(0, -1);
    t = t.replace(/\./g, '').replace(',', '.');
    const n = Number(t);
    if (!Number.isFinite(n)) return null;
    return pct ? Number((n / 100).toFixed(8)) : n;
  };
  const SHOPS = {'Shop Nữ': 'nu', 'Shop Nam': 'nam', 'Shopee': 'shp'};
  const MAP = {'kol': 'kol', 'date': 'date', 'timeline': 'timeline', 'gmv target': 'gmv_target', 'deallist': 'deallist', 'booking': 'booking', 'gmv real': 'gmv_actual', '%gmv': 'gmv_pct', 'status gmv': 'status'};
  const columns = ['key', 'shop_id', 'shop', 'kol', 'date', 'date_iso', 'timeline', 'gmv_target', 'deallist_url', 'booking', 'gmv_actual', 'gmv_pct', 'status', 'is_total'];
  const rows = [];
  for (const sh of sheets) {
    const title = String((sh.properties && sh.properties.title) || '').trim();
    const id = SHOPS[title];
    if (!id) continue;
    const grid = (sh.data && sh.data[0] && sh.data[0].rowData) || [];
    const cell = (r, c) => (grid[r] && grid[r].values && grid[r].values[c]) || {};
    const txt = (r, c) => String(cell(r, c).formattedValue ?? '').trim();
    const hr = grid.findIndex((row, r) => txt(r, 0) === 'KOL' && ((row && row.values) || []).some((v) => /GMV target/i.test(String((v && v.formattedValue) || ''))));
    if (hr < 0) continue;
    const idx = {};
    (grid[hr].values || []).forEach((v, c) => {
      const k = MAP[String((v && v.formattedValue) || '').trim().toLowerCase()];
      if (k && idx[k] == null) idx[k] = c;
    });
    const get = (r, k) => (idx[k] == null ? '' : txt(r, idx[k]));
    let n = 0;
    for (let r = hr + 1; r < grid.length; r++) {
      const kol = get(r, 'kol');
      if (/^(ROAS|ACTUAL|TARGET)/i.test(kol)) break;
      if (!kol) continue;
      const total = /^Tổng$/i.test(kol);
      const date = get(r, 'date') || null;
      const d = date && date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      const link = idx.deallist == null ? '' : String(cell(r, idx.deallist).hyperlink || '');
      rows.push({key: id + ':' + (total ? 'total' : ++n), shop_id: id, shop: title, kol, date,
        date_iso: d ? d[3] + '-' + d[2].padStart(2, '0') + '-' + d[1].padStart(2, '0') : null, timeline: get(r, 'timeline') || null,
        gmv_target: num(get(r, 'gmv_target')), deallist_url: /^https?:\/\//.test(link) ? link : null, booking: num(get(r, 'booking')),
        gmv_actual: num(get(r, 'gmv_actual')), gmv_pct: num(get(r, 'gmv_pct')), status: get(r, 'status') || null, is_total: total});
      if (total) break;
    }
  }
  return {columns, rows};
}});

dash.loader('months', {description: 'Danh sách tháng được chọn ở ô F3 (cột AF, dưới dòng "Danh sách tháng cho ô F3").', fn: ({answer}) => {
  const V = (answer && answer.values) || [];
  if (!V.length) throw new Error((answer && answer.error && (answer.error.message || answer.error)) || 'Google Sheets không trả về danh sách tháng');
  const rows = [];
  for (const row of V) {
    const t = String((row && row[0]) || '').trim();
    const m = t.match(/^(\d{1,2})\/(\d{4})$/);
    if (m) rows.push({month: m[1].padStart(2, '0') + '/' + m[2], period: m[2] + '-' + m[1].padStart(2, '0')});
  }
  if (!rows.length) throw new Error('Không tìm thấy danh sách tháng cho ô F3 (cột AF) trong tab Aff Target Planing');
  return {columns: ['month', 'period'], rows};
}});

dash.loader('history', {description: 'Lấy dòng TOTAL của từng tháng trong khối REPORT WEEKLY [TTS NỮ].', fn: ({answer}) => {
  const num = (s) => {
    if (s == null) return null;
    let t = String(s).replace(/[₫\s]/g, '');
    if (!t || t === '-' || t.startsWith('#')) return null;
    const pct = t.endsWith('%');
    if (pct) t = t.slice(0, -1);
    t = t.replace(/\./g, '').replace(',', '.');
    const n = Number(t);
    if (!Number.isFinite(n)) return null;
    return pct ? Number((n / 100).toFixed(8)) : n;
  };
  const V = (answer && answer.values) || [];
  if (!V.length) throw new Error((answer && answer.error && (answer.error.message || answer.error)) || 'Google Sheets không trả về ô nào trong vùng này');
  const txt = (r, c) => (V[r] && V[r][c] != null ? String(V[r][c]).trim() : '');
  const columns = ['period', 'month', 'video_plan', 'video_actual', 'video_pct', 'gmv_plan', 'gmv_actual', 'gmv_pct'];
  const seen = {};
  for (let r = 0; r < V.length; r++) {
    if (txt(r, 2) !== 'TOTAL') continue;
    const m = txt(r, 1).match(/(\d{1,2})\s*-\s*(\d{4})/);
    if (!m) continue;
    const period = m[2] + '-' + m[1].padStart(2, '0');
    seen[period] = {period, month: 'T' + Number(m[1]) + '/' + m[2], video_plan: num(txt(r, 4)), video_actual: num(txt(r, 5)), video_pct: num(txt(r, 6)),
      gmv_plan: num(txt(r, 7)), gmv_actual: num(txt(r, 8)), gmv_pct: num(txt(r, 9))};
  }
  const rows = Object.values(seen).sort((x, y) => x.period.localeCompare(y.period));
  if (!rows.length) throw new Error('Không tìm thấy dòng TOTAL theo tháng trong SRC_VDO_WEEKLY');
  return {columns, rows};
}});

dash.calc('tong', {inputs: ['kpi'], title: 'Tổng 3 shop', description: 'Cộng target, thực đạt và kỳ vọng của 3 shop theo từng chỉ tiêu. % = thực đạt ÷ target; status so thực đạt với kỳ vọng và ngưỡng gần đạt.', fn: (kpi) => {
  const near = (kpi.find((r) => r.key === 'meta:near') || {}).actual ?? 0.8;
  return ['gmv_total', 'gmv_video', 'gmv_live', 'gmv_social', 'videos', 'koc', 'posts'].map((metric) => {
    const rs = kpi.filter((r) => r.metric === metric && r.shop_id !== 'all');
    if (!rs.length) return null;
    const sum = (f) => rs.reduce((a, r) => a + (r[f] || 0), 0);
    const target = sum('target'), actual = sum('actual'), expected = sum('expected');
    const status = !target ? 'Chưa có target' : actual >= expected ? 'Đúng tiến độ' : actual >= near * expected ? 'Chậm nhẹ' : 'Chậm tiến độ';
    return {metric, shops: rs.length, target, actual, pct: target ? actual / target : null, expected, gap: target - actual, deviation: actual - expected, status};
  }).filter(Boolean);
}});

dash.calc('pace', {inputs: ['kpi', 'tong'], title: 'Nhanh / chậm so với kỳ vọng', description: 'Thực đạt ÷ kỳ vọng đến nay − 1, cho từng chỉ tiêu của từng shop và của tổng 3 shop. Thực đạt trống được tính là 0.', fn: (kpi, tong) => {
  const order = ['gmv_video', 'gmv_live', 'gmv_social', 'videos', 'koc', 'sessions', 'posts'];
  const out = [];
  const push = (scope, r) => {
    if (!order.includes(r.metric) || !r.expected || !r.target) return;
    const actual = r.actual ?? 0;
    out.push({scope, metric: r.metric, actual, expected: r.expected, target: r.target, vs_expected: actual / r.expected - 1});
  };
  for (const r of kpi) if (r.shop_id !== 'all') push(r.shop_id, r);
  for (const r of tong) push('all', r);
  return out.sort((a, b) => order.indexOf(a.metric) - order.indexOf(b.metric));
}});

dash.calc('sess_sum', {inputs: ['sessions', 'kpi'], title: 'Tóm tắt phiên Live theo shop', description: 'Số phiên có plan, tổng GMV target của các phiên so với target Live tháng, tổng chi phí, số phiên đã qua ngày mà GMV vẫn bằng 0, số phiên chưa có ngày.', fn: (sessions, kpi) => {
  const today = new Date().toISOString().slice(0, 10);
  return ['nu', 'nam', 'shp'].map((shop_id) => {
    const all = sessions.filter((s) => s.shop_id === shop_id);
    const planned = all.filter((s) => !s.off_plan);
    const live = kpi.find((r) => r.key === shop_id + ':gmv_live');
    const plan_gmv = planned.reduce((a, s) => a + (s.gmv_target || 0), 0);
    const live_target = live ? live.target : null;
    return {shop_id, sessions: planned.length, plan_gmv, live_target, shortfall: live_target != null ? live_target - plan_gmv : null,
      cost: all.reduce((a, s) => a + (s.cost || 0), 0),
      no_result: planned.filter((s) => s.date_iso && s.date_iso <= today && !s.gmv_actual).length,
      no_date: planned.filter((s) => !s.date_iso).length};
  });
}});
