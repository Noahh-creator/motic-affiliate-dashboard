// Cách đọc từng vùng của Google Sheet "Aff Target Planing" thành bảng dữ liệu.
dash.loader('kpi', {description: 'Đọc 3 khối Shop Nữ / Shop Nam / Shopee: mỗi chỉ tiêu thành 1 dòng (target, thực đạt, % hoàn thành, kỳ vọng, lệch tiến độ, status), cộng các ô thông tin tháng. Shopee lấy từ bảng Tổng theo kênh và Đánh giá chung.', fn: ({answer}) => {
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
  const shops = [{id: 'nu', name: 'Shop Nữ', c: 0}, {id: 'nam', name: 'Shop Nam', c: 10}];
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
  // Khối Shopee (cột U:AC): 2 dòng GMV / NMV Aff, bảng "Tổng theo kênh" và bảng "Đánh giá chung"
  const shp = {shop_id: 'shp', shop: 'Shopee'};
  const C = 20;
  for (let r = 0; r < V.length; r++) {
    const label = txt(r, C);
    const metric = /^GMV Aff.*Shopee/i.test(label) ? 'gmv_total' : /^NMV Aff.*Shopee/i.test(label) ? 'nmv_total' : null;
    if (!metric) continue;
    add({...shp, key: 'shp:' + metric, section: 'Tổng', metric, label, unit: txt(r, C + 1),
      target: num(txt(r, C + 2)), actual: num(txt(r, C + 3)), pct: num(txt(r, C + 4)), gap: num(txt(r, C + 5)),
      expected: num(txt(r, C + 6)), deviation: num(txt(r, C + 7)), status: txt(r, C + 8) || null});
  }
  let ch = 0;
  while (ch < V.length && !(txt(ch, C) === 'Kênh' && /GMV target/i.test(txt(ch, C + 1)))) ch++;
  const CHANNEL = {Video: ['gmv_video', 'nmv_video'], Live: ['gmv_live', 'nmv_live'], Social: ['gmv_social', 'nmv_social']};
  for (let r = ch + 1; r < V.length && txt(r, C); r++) {
    const keys = CHANNEL[txt(r, C)];
    if (!keys) continue;
    add({...shp, key: 'shp:' + keys[0], section: txt(r, C), metric: keys[0], label: 'GMV ' + txt(r, C), unit: 'VND',
      target: num(txt(r, C + 1)), actual: num(txt(r, C + 2)), pct: num(txt(r, C + 3)), gap: num(txt(r, C + 4)), status: txt(r, C + 8) || null});
    if (keys[1]) add({...shp, key: 'shp:' + keys[1], section: txt(r, C), metric: keys[1], label: 'NMV ' + txt(r, C), unit: 'VND', actual: num(txt(r, C + 7))});
  }
  let ev = 0;
  while (ev < V.length && !/^ĐÁNH GIÁ CHUNG/i.test(txt(ev, C))) ev++;
  const COUNT = {'Video đã air': ['videos', 'video'], 'KOC': ['koc', 'KOC'], 'Số bài đăng': ['posts', 'bài']};
  for (let r = ev + 1; r < V.length; r++) {
    const m = COUNT[txt(r, C)];
    if (!m) continue;
    add({...shp, key: 'shp:' + m[0], section: txt(r, C + 1), metric: m[0], label: txt(r, C), unit: m[1],
      target: num(txt(r, C + 2)), actual: num(txt(r, C + 3)), pct: num(txt(r, C + 4)), status: txt(r, C + 5) || null});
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
  // Thẻ Shopee ở trang tổng: GMV tổng gồm cả Social. Target cộng cả target Social để so cùng phạm vi;
  // Social không có cột kỳ vọng nên cả tổng dùng tỷ lệ kỳ vọng ÷ target của dòng Video + Live.
  const va = rows.find((r) => r.key === 'shp:gmv_total'), so = rows.find((r) => r.key === 'shp:gmv_social');
  if (va) {
    const target = va.target != null ? va.target + ((so && so.target) || 0) : null;
    const actual = va.actual == null && (!so || so.actual == null) ? null : (va.actual || 0) + ((so && so.actual) || 0);
    const expected = target && va.target && va.expected != null ? Math.round(target * va.expected / va.target) : null;
    const near = (rows.find((r) => r.key === 'meta:near') || {}).actual ?? 0.8;
    const status = !target || expected == null ? va.status : (actual || 0) >= target ? 'Hoàn thành' : (actual || 0) >= expected ? 'Đúng tiến độ' : (actual || 0) >= near * expected ? 'Chậm nhẹ' : 'Chậm tiến độ';
    add({...shp, key: 'shp:gmv_all', section: 'Tổng', metric: 'gmv_all', label: 'GMV Aff (Video + Live + Social)', unit: 'VND', target, actual,
      pct: target && actual != null ? actual / target : null, gap: target != null && actual != null ? target - actual : null,
      expected, deviation: expected != null && actual != null ? actual - expected : null, status});
  }
  const nva = rows.find((r) => r.key === 'shp:nmv_total'), nso = rows.find((r) => r.key === 'shp:nmv_social');
  if (nva) add({...shp, key: 'shp:nmv_all', section: 'Tổng', metric: 'nmv_all', label: 'NMV Aff (Video + Live + Social)', unit: 'VND',
    actual: nva.actual == null && (!nso || nso.actual == null) ? null : (nva.actual || 0) + ((nso && nso.actual) || 0), status: nva.status});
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

dash.loader('shp', {description: 'Đọc tab Shopee: tổng theo kênh, chi tiết theo tuần, chi phí và ROAS, ngân sách, target từng KOL Live.', fn: ({answer}) => {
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
  const columns = ['table', 'name', 'text', 'data_to', 'kol_id', 'tier', 'deallist_url', 'target', 'actual', 'pct', 'gap', 'run_rate', 'run_rate_pct', 'nmv', 'nmv_pct', 'nmv_gap', 'nmv_gap_pct',
    'booking', 'commission', 'cost', 'roas', 'roas_target', 'cost_pct', 'budget', 'used', 'used_pct', 'remaining', 'cms', 'unit', 'status', 'date', 'timeline'];
  const rows = [];
  const add = (o) => rows.push(Object.fromEntries(columns.map((k) => [k, o[k] ?? null])));
  const find = (test) => { let r = 0; while (r < V.length && !test(r)) r++; return r; };
  const info = find((r) => /^THÁNG/i.test(txt(r, 0)));
  if (info < V.length) add({table: 'sp_info', name: 'info', text: txt(info, 1) || null, data_to: txt(info, 3) || null, pct: num(txt(info, 5))});
  let r = find((i) => txt(i, 0) === 'Kênh' && /GMV target/i.test(txt(i, 1)));
  for (r = r + 1; r < V.length && txt(r, 0); r++) {
    const target = num(txt(r, 1)), nmv = num(txt(r, 7)), actual = num(txt(r, 2));
    const lost = actual != null && nmv != null ? actual - nmv : null;
    add({table: 'sp_channel', name: txt(r, 0), target, actual, nmv_gap: lost, nmv_gap_pct: actual && lost != null ? Number((lost / actual).toFixed(4)) : null, pct: num(txt(r, 3)), gap: num(txt(r, 4)),
      run_rate: num(txt(r, 5)), run_rate_pct: num(txt(r, 6)), nmv, nmv_pct: target && nmv != null ? Number((nmv / target).toFixed(4)) : null, status: txt(r, 8) || null});
  }
  r = find((i) => txt(i, 0) === 'TỔNG PLAN');
  for (r = r + 1; r < V.length && txt(r, 0); r++) {
    add({table: 'sp_week', name: txt(r, 0), target: num(txt(r, 1)), actual: num(txt(r, 2)), pct: num(txt(r, 3)), gap: num(txt(r, 4)),
      nmv: num(txt(r, 5)), status: txt(r, 8) || null});
  }
  r = find((i) => txt(i, 0) === 'Kênh' && /Booking/i.test(txt(i, 1)));
  for (r = r + 1; r < V.length && txt(r, 0); r++) {
    add({table: 'sp_roas', name: txt(r, 0), booking: num(txt(r, 1)), commission: num(txt(r, 2)), cost: num(txt(r, 3)), roas: num(txt(r, 4)),
      roas_target: num(txt(r, 5)), cost_pct: num(txt(r, 6)), status: txt(r, 7) || null});
  }
  r = find((i) => txt(i, 0) === 'Chỉ tiêu' && /Ngân sách/i.test(txt(i, 2)));
  for (r = r + 1; r < V.length && txt(r, 0) && !/^Run rate/i.test(txt(r, 0)); r++) {
    if (/^(Ads( Live)?|CFV)$/i.test(txt(r, 0))) continue; // Shopee không theo dõi Ads và CFV trên dashboard
    add({table: 'sp_budget', name: txt(r, 0), unit: txt(r, 1) || null, budget: num(txt(r, 2)), used: num(txt(r, 3)), used_pct: num(txt(r, 4)),
      run_rate: num(txt(r, 5)), run_rate_pct: num(txt(r, 6)), remaining: num(txt(r, 7)), status: txt(r, 8) || null});
  }
  // bảng plan KOL Live: tìm cột theo tên tiêu đề, nên thêm cột Date / Timeline trong sheet là dashboard tự nhận
  r = find((i) => txt(i, 0) === 'Name KOL' && (V[i] || []).some((x) => /^Tier/i.test(String(x).trim())));
  if (r < V.length) {
    const head = V[r].map((x) => String(x).trim());
    const col = (re) => head.findIndex((x) => re.test(x));
    const at = {kol_id: col(/^ID/i), tier: col(/^Tier/i), link: col(/^Deal/i), booking: col(/^Booking/i), cms: col(/^(Cms|Hoa h)/i),
      target: col(/^GMV target/i), roas: col(/^Roas/i), date: col(/^(Date|Ngày)/i), timeline: col(/^(Timeline|Time|Khung giờ|Giờ)/i)};
    for (r = r + 1; r < V.length && txt(r, 0); r++) {
      const cell = (c) => (c < 0 ? '' : txt(r, c));
      const link = cell(at.link);
      add({table: 'sp_plan', name: txt(r, 0), kol_id: cell(at.kol_id) || null, tier: cell(at.tier) || null, deallist_url: /^https?:\/\//.test(link) ? link : null, text: link || null,
        booking: num(cell(at.booking)), cms: num(cell(at.cms)), target: num(cell(at.target)), roas_target: num(cell(at.roas)),
        date: cell(at.date) || null, timeline: cell(at.timeline) || null});
      if (/^Tổng/i.test(txt(r, 0))) break;
    }
  }
  if (!rows.some((x) => x.table === 'sp_channel')) throw new Error('Không tìm thấy bảng "Tổng theo kênh" trong tab Shopee');
  return {columns, rows};
}});

dash.loader('shp_tk', {description: 'Đọc khối Shopee ở tab Aff Target Planing: kết quả từng KOL Live, đánh giá chung và nhận xét đề xuất.', fn: ({answer}) => {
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
  const columns = ['table', 'name', 'kol_id', 'group', 'gmv', 'nmv', 'cancel_rate', 'booking', 'commission', 'cost', 'roas', 'goal', 'actual', 'pct', 'status', 'action'];
  const rows = [];
  const add = (o) => rows.push(Object.fromEntries(columns.map((k) => [k, o[k] ?? null])));
  const find = (test) => { let r = 0; while (r < V.length && !test(r)) r++; return r; };
  let r = find((i) => txt(i, 0) === 'Name KOL' && /GMV Real/i.test(txt(i, 2)));
  for (r = r + 1; r < V.length && txt(r, 0); r++) {
    const name = txt(r, 0);
    add({table: 'kol', name, kol_id: txt(r, 1) || null, gmv: num(txt(r, 2)), nmv: num(txt(r, 3)), cancel_rate: num(txt(r, 4)),
      booking: num(txt(r, 5)), commission: num(txt(r, 6)), cost: num(txt(r, 7)), roas: num(txt(r, 8))});
    if (/^Tổng/i.test(name)) break;
  }
  r = find((i) => /^NHẬN XÉT/i.test(txt(i, 0)));
  for (r = r + 1; r < V.length && /^\d+\./.test(txt(r, 0)); r++) add({table: 'note', name: txt(r, 0).replace(/^\d+\.\s*/, '')});
  r = find((i) => txt(i, 0) === 'Chỉ tiêu' && /Nhóm/i.test(txt(i, 1)));
  // cột % có thể là tỷ lệ; Mục tiêu / Thực đạt giữ nguyên chữ của sheet (lúc là tiền, lúc là số lượng)
  for (r = r + 1; r < V.length && txt(r, 0); r++) {
    if (/^KẾT LUẬN/i.test(txt(r, 0))) { add({table: 'conclusion', name: txt(r, 0).replace(/^KẾT LUẬN:\s*/i, '')}); break; }
    add({table: 'eval', name: txt(r, 0), group: txt(r, 1) || null, goal: txt(r, 2) || null, actual: txt(r, 3) || null, pct: num(txt(r, 4)),
      status: txt(r, 5) || null, action: txt(r, 6) || null});
  }
  if (!rows.length) throw new Error('Không tìm thấy khối Shopee (kết quả KOL, đánh giá) ở cột U:AC');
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

dash.loader('raw_video_nu', {description: 'Số video theo ngày của Shop Nữ: cột Ngày và Số video (AI:AJ) trong tab RAW Video Nữ.', fn: ({answer}) => {
  const V = (answer && answer.values) || [];
  if (!V.length) throw new Error((answer && answer.error && (answer.error.message || answer.error)) || 'Google Sheets không trả về bảng số video');
  const rows = [];
  for (const row of V) {
    const m = String((row && row[0]) || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) continue;
    const t = String(row[1] == null ? '' : row[1]).replace(/[.\s]/g, '');
    const n = Number(t);
    rows.push({date: row[0].trim(), date_iso: m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'), videos: t !== '' && Number.isFinite(n) ? n : null});
  }
  if (!rows.length) throw new Error('Không tìm thấy cột Ngày trong tab RAW Video Nữ');
  return {columns: ['date', 'date_iso', 'videos'], rows};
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

dash.calc('pace', {inputs: ['kpi', 'tong'], title: 'Nhanh / chậm so với kỳ vọng', description: 'Thực đạt ÷ kỳ vọng đến nay − 1, cho từng chỉ tiêu của từng shop và của tổng 3 shop. Thực đạt trống được tính là 0. Kênh Shopee không có ô Kỳ vọng trong sheet: lấy target × tỷ lệ kỳ vọng ÷ target của dòng GMV Aff Shopee.', fn: (kpi, tong) => {
  const order = ['gmv_video', 'gmv_live', 'gmv_social', 'videos', 'koc', 'sessions', 'posts'];
  const out = [];
  const push = (scope, r) => {
    if (!order.includes(r.metric) || !r.expected || !r.target) return;
    const actual = r.actual ?? 0;
    out.push({scope, metric: r.metric, actual, expected: r.expected, target: r.target, vs_expected: actual / r.expected - 1});
  };
  const s = kpi.find((r) => r.key === 'shp:gmv_total');
  const time = s && s.target ? s.expected / s.target : null;
  for (const r of kpi) if (r.shop_id !== 'all') push(r.shop_id, r.shop_id === 'shp' && r.expected == null && r.actual != null && time ? {...r, expected: r.target * time} : r);
  for (const r of tong) push('all', r);
  return out.sort((a, b) => order.indexOf(a.metric) - order.indexOf(b.metric));
}});

dash.calc('sess_sum', {inputs: ['sessions', 'kpi'], title: 'Tóm tắt phiên Live theo shop', description: 'Số phiên có plan, tổng GMV target của các phiên so với target Live tháng, tổng chi phí, số phiên đã qua ngày mà GMV vẫn bằng 0, số phiên chưa có ngày.', fn: (sessions, kpi) => {
  const today = new Date().toISOString().slice(0, 10);
  return ['nu', 'nam'].map((shop_id) => {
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

dash.calc('shp_kol', {inputs: ['shp', 'shp_tk'], title: 'Shopee: target và kết quả từng KOL Live', description: 'Ghép bảng Target Actual KOL Live với bảng kết quả theo ID KOL. % target = GMV Real ÷ GMV target.', fn: (shp, shp_tk) => {
  const plan = new Map(shp.filter((r) => r.table === 'sp_plan' && r.kol_id).map((r) => [r.kol_id, r]));
  return shp_tk.filter((r) => r.table === 'kol' && !/^Tổng/i.test(r.name)).map((r) => {
    const p = plan.get(r.kol_id) || {};
    return {kol_id: r.kol_id, name: r.name, target: p.target ?? null, gmv: r.gmv, nmv: r.nmv, pct: p.target ? (r.gmv || 0) / p.target : null,
      cancel_rate: r.cancel_rate, roas: r.roas, roas_target: p.roas_target ?? null};
  }).sort((a, b) => (b.gmv || 0) - (a.gmv || 0));
}});

dash.calc('roas_cost', {inputs: ['kpi', 'nu', 'nam'], title: 'Chi phí được chi theo ROAS (Shop Nữ, Shop Nam)', description: 'Được chi = GMV thực đạt ÷ ROAS mục tiêu của shop trong tab Aff Target Planing. Đã chi: phí booking Video hoặc tổng chi phí Live trong tab của shop. Còn / vượt = được chi − đã chi. Phí chưa nhập thì không tính.', fn: (kpi, nu, nam) => {
  const tabs = {nu, nam};
  const channels = [['Video', 'gmv_video', /^Phí booking/i], ['Live', 'gmv_live', /^Tổng chi phí/i]];
  return ['nu', 'nam'].flatMap((shop) => {
    const target = (kpi.find((r) => r.shop_id === shop && r.metric === 'roas') || {}).target ?? null;
    return channels.map(([name, metric, re]) => {
      const gmv = (kpi.find((r) => r.key === shop + ':' + metric) || {}).actual ?? null;
      const cost = (tabs[shop] || []).find((r) => r.table === 'cost' && r.group === name && r.unit === 'VND' && re.test(r.name)) || {};
      const used = cost.used > 0 ? cost.used : null;
      const allowed = target && gmv != null ? Math.round(gmv / target) : null;
      const diff = used != null && allowed != null ? allowed - used : null;
      const status = used == null ? (cost.status === 'Chưa có budget' ? 'Chưa có budget' : 'Chờ nhập số')
        : diff == null ? null : diff < 0 ? 'Vượt mức ROAS' : 'Trong mức ROAS';
      return {table: shop, name, gmv, roas_target: target, allowed, used, diff,
        used_pct: used != null && allowed ? used / allowed : null, roas: used != null && gmv != null ? gmv / used : null, status};
    });
  });
}});

dash.calc('pfm_channel', {inputs: ['kpi'], title: 'Actual PFM theo kênh (Shop Nữ, Shop Nam)', description: 'GMV, NMV, số lượng và run rate của từng shop. % thời gian = kỳ vọng ÷ target của GMV tổng; run rate = thực đạt ÷ % thời gian.', fn: (kpi) => {
  const get = (key) => kpi.find((r) => r.key === key) || null;
  const meta = get('meta:time');
  const list = [['Video', 'gmv_video', 'nmv_video', 'VND'], ['Live', 'gmv_live', 'nmv_live', 'VND'], ['Tổng', 'gmv_total', 'nmv_total', 'VND'],
    ['Số video', 'videos', null, 'int'], ['Số KOC', 'koc', null, 'int'], ['Số phiên Live', 'sessions', null, 'int']];
  const share = (a, b) => (a != null && b ? Number((a / b).toFixed(6)) : null);
  const out = [];
  for (const shop of ['nu', 'nam']) {
    const total = get(shop + ':gmv_total');
    const time = total && total.target && total.expected != null ? total.expected / total.target : meta ? meta.actual : null;
    for (const [name, metric, nmvMetric, unit] of list) {
      const r = get(shop + ':' + metric);
      if (!r || !r.target) continue;
      const actual = r.actual ?? 0;
      const n = nmvMetric ? get(shop + ':' + nmvMetric) : null;
      const nmv = n ? n.actual : null;
      const lost = nmv != null ? actual - nmv : null;
      const run = time ? Math.round(actual / time) : null;
      out.push({table: shop, name, unit, target: r.target, actual, pct: r.pct ?? share(actual, r.target), gap: actual - r.target,
        nmv, nmv_pct: share(nmv, r.target), nmv_gap: lost, nmv_gap_pct: share(lost, actual), run_rate: run, run_rate_pct: share(run, r.target), time, status: r.status});
    }
  }
  return out;
}});
