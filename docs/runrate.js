// Runrate tab: daily target vs actual, read from the "Actual By Source" tab of the Aff Target Planing file.
dash.loader('runrate', {description: 'Đọc từng khối tháng trong tab Actual By Source: dòng Daily Traking (target từng ngày Video, KOC, GMV hoặc NMV On Runrate, % Contribute), dòng Runrate ngay dưới (thực đạt từng ngày: Video, KOC và dòng GMV hoặc NMV) và bảng Target/Runrate Data đứng trước (target cả tháng, thực đạt MTD). Tab chia 2 phần Nữ và Nam (cột shop). Mỗi ngày 1 dòng (kind = day), mỗi tháng thêm 1 dòng tổng (kind = month).', fn: ({answer}) => {
  const V = (answer && answer.values) || [];
  if (!V.length) throw new Error((answer && answer.error && (answer.error.message || answer.error)) || 'Google Sheets không trả về ô nào trong tab Actual By Source');
  const txt = (r, c) => (V[r] && V[r][c] != null ? String(V[r][c]).trim() : '');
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
  const dmy = (s) => {
    const m = String(s).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m ? {d: Number(m[1]), m: Number(m[2]), y: Number(m[3])} : null;
  };
  const columns = ['key', 'shop', 'kind', 'month', 'period', 'date', 'date_iso', 'day', 'video_t', 'video_a', 'koc_t', 'koc_a', 'gmv_t', 'gmv_a', 'gross_t', 'gross_a', 'share', 'booking'];
  const rows = [];
  const add = (o) => rows.push(Object.fromEntries(columns.map((k) => [k, o[k] ?? null])));
  const findB = (from, to, re) => {
    for (let k = from; k < Math.min(V.length, to); k++) if (re.test(txt(k, 1))) return k;
    return -1;
  };
  let summary = null, shop = 'nu';
  for (let r = 0; r < V.length; r++) {
    const a = txt(r, 0);
    const sm = a.match(/^(Nữ|Nam)$/i); // dòng đánh dấu đầu mỗi phần shop
    if (sm) { shop = /^nam$/i.test(sm[1]) ? 'nam' : 'nu'; summary = null; continue; }
    if (/^Target\s*\/\s*Runrate Data/i.test(a)) {
      summary = {};
      for (let k = r + 1; k < Math.min(V.length, r + 6); k++) {
        const name = txt(k, 0).toLowerCase();
        if (name === 'video' || name === 'koc' || name === 'gmv' || name === 'nmv') summary[name] = {actual: num(txt(k, 3)), target: num(txt(k, 4))};
      }
      continue;
    }
    if (!/^Daily\s*tra(c)?king/i.test(a) || !/^Date$/i.test(txt(r, 1))) continue;
    const cols = [];
    for (let c = 2; c < (V[r] || []).length; c++) {
      const d = dmy(txt(r, c));
      if (!d) break;
      cols.push({c, d});
    }
    if (!cols.length) continue;
    const {m, y} = cols[0].d;
    const mm = String(m).padStart(2, '0');
    const month = mm + '/' + y, period = y + '-' + mm;
    const tVideo = findB(r + 1, r + 3, /^Video/i), tKoc = findB(r + 1, r + 4, /^KOC/i);
    const tGmv = findB(r + 1, r + 5, /^(GMV|NMV) On Runrate/i), tShare = findB(r + 1, r + 6, /^% Contribute/i);
    let rr = -1;
    for (let k = r + 1; k < Math.min(V.length, r + 10); k++) if (/^Runrate/i.test(txt(k, 0))) { rr = k; break; }
    const aVideo = rr >= 0 ? findB(rr, rr + 1, /^Video/i) : -1;
    const aKoc = rr >= 0 ? findB(rr, rr + 3, /^KOC/i) : -1;
    const aGmv = rr >= 0 ? findB(rr, rr + 4, /^(GMV|NMV)/i) : -1;
    const cell = (row, c) => (row < 0 ? null : num(txt(row, c)));
    let booking = null;
    if (tGmv >= 0) {
      for (let c = 2; c < (V[tGmv] || []).length; c++) {
        if (/About Booking/i.test(txt(tGmv, c))) { booking = num(txt(tGmv, c + 1)); break; }
      }
    }
    cols.forEach(({c, d}) => add({key: shop + ':' + txt(r, c), shop, kind: 'day', month, period, date: txt(r, c), date_iso: period + '-' + String(d.d).padStart(2, '0'), day: d.d,
      video_t: cell(tVideo, c), video_a: cell(aVideo, c), koc_t: cell(tKoc, c), koc_a: cell(aKoc, c),
      gmv_t: cell(tGmv, c), gmv_a: cell(aGmv, c), share: cell(tShare, c)}));
    const s = summary || {};
    s.gross = s.nmv ? s.gmv || null : null; // GMV tháng chỉ có khi sheet có cả dòng NMV và dòng GMV
    if (s.nmv) s.gmv = s.nmv; // số theo ngày của sheet là NMV: ưu tiên dòng NMV, không có thì dùng dòng GMV
    add({key: shop + ':' + period, shop, kind: 'month', month, period, video_t: s.video ? s.video.target : null, video_a: s.video ? s.video.actual : null,
      koc_t: s.koc ? s.koc.target : null, koc_a: s.koc ? s.koc.actual : null, gmv_t: s.gmv ? s.gmv.target : null, gmv_a: s.gmv ? s.gmv.actual : null,
      gross_t: s.gross ? s.gross.target : null, gross_a: s.gross ? s.gross.actual : null, booking});
    summary = null;
  }
  if (!rows.length) throw new Error('Không tìm thấy khối "Daily Traking" nào trong tab Actual By Source');
  return {columns, rows};
}});

dash.calc('rr_days', {inputs: ['runrate'], title: 'Runrate từng ngày', description: '% đạt ngày = thực đạt ÷ target ngày. Ngày đã qua = đến hôm qua với tháng hiện tại, cả tháng với tháng đã qua. Thực đạt lũy kế cộng dồn các ngày đã qua. Kỳ vọng lũy kế = target tháng × (target ngày cộng dồn ÷ tổng target ngày cả tháng) với Video và GMV; với KOC là lượt KOC theo target ngày cộng dồn. Shop chưa có target từng ngày thì kỳ vọng chia đều target tháng theo số ngày.', fn: (runrate) => {
  const now = new Date();
  const cur = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  const out = [];
  for (const shop of ['nu', 'nam']) {
  const mine = runrate.filter((r) => r.shop === shop);
  const periods = [...new Set(mine.filter((r) => r.kind === 'day').map((r) => r.period))].sort();
  for (const p of periods) {
    const days = mine.filter((r) => r.kind === 'day' && r.period === p).sort((a, b) => a.day - b.day);
    const sum = mine.find((r) => r.kind === 'month' && r.period === p) || {};
    const cutoff = p < cur ? 99 : p === cur ? now.getDate() - 1 : 0;
    const total = (f) => days.reduce((s, r) => s + (r[f] || 0), 0);
    const T = {video: total('video_t'), koc: total('koc_t'), gmv: total('gmv_t')};
    const FM = {video: sum.video_t ?? T.video, koc: T.koc, gmv: sum.gmv_t ?? T.gmv};
    const cumT = {video: 0, koc: 0, gmv: 0}, cumA = {video: 0, koc: 0, gmv: 0};
    for (const r of days) {
      const past = r.day <= cutoff;
      const o = {key: shop + ':' + r.date, shop, date: r.date, date_iso: r.date_iso, month: r.month, period: p, day: r.day, past};
      for (const m of ['video', 'koc', 'gmv']) {
        const t = T[m] ? r[m + '_t'] : null, a = past ? r[m + '_a'] : null;
        cumT[m] += t || 0;
        if (a != null) cumA[m] += a;
        o[m + '_t'] = t;
        o[m + '_a'] = a;
        o[m + '_pct'] = a != null && t ? a / t : null;
        o[m + '_cum_exp'] = T[m] ? FM[m] * cumT[m] / T[m] : m !== 'koc' && FM[m] ? FM[m] * r.day / days.length : null;
        o[m + '_cum_a'] = a != null ? cumA[m] : null;
      }
      o.gmv_cum_pct = o.gmv_cum_a != null && o.gmv_cum_exp ? o.gmv_cum_a / o.gmv_cum_exp : null;
      out.push(o);
    }
  }
  }
  return out;
}});

dash.calc('rr_kpi', {inputs: ['rr_days', 'runrate'], title: 'Runrate tổng tháng', description: 'Mỗi tháng, mỗi chỉ số: target tháng (Target FM của sheet), thực đạt đến hôm qua, kỳ vọng đến nay, % hoàn thành, lệch tiến độ, runrate/ngày = thực đạt ÷ số ngày đã qua, dự phóng = runrate/ngày × số ngày trong tháng, cần/ngày = (target − thực đạt) ÷ số ngày còn lại, cùng kỳ tháng trước = thực đạt tháng trước từ ngày 1 đến cùng số ngày. KOC tháng là KOC không trùng lấy từ cột Actual MTD của sheet; KOC/ngày và cùng kỳ tính theo lượt. Status: đủ kỳ vọng = Đúng tiến độ, từ 80% kỳ vọng = Chậm nhẹ, dưới nữa = Chậm tiến độ; tháng đã qua: Hoàn thành hoặc Chưa đạt.', fn: (rr_days, runrate) => {
  const prevOf = (p) => {
    const [y, m] = p.split('-').map(Number);
    return m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0');
  };
  const out = [];
  for (const shop of ['nu', 'nam']) {
  const mineDays = rr_days.filter((r) => r.shop === shop);
  const periods = [...new Set(mineDays.map((r) => r.period))].sort();
  for (const p of periods) {
    const days = mineDays.filter((r) => r.period === p);
    const sum = runrate.find((r) => r.shop === shop && r.kind === 'month' && r.period === p) || {};
    const prevDays = mineDays.filter((r) => r.period === prevOf(p));
    const n = days.length, gone = days.filter((r) => r.past), passed = gone.length;
    for (const m of ['video', 'koc', 'gmv', 'gross']) {
      if (m === 'gross') {
        // GMV tháng: sheet chỉ có target tháng và thực đạt MTD, không có từng ngày. Kỳ vọng dùng tỷ lệ target ngày của NMV.
        const gt = sum.gross_t ?? null, ga = sum.gross_a ?? null;
        const tAllN = days.reduce((s, r) => s + (r.gmv_t || 0), 0), tGoneN = gone.reduce((s, r) => s + (r.gmv_t || 0), 0);
        const exp = gt == null ? null : tAllN ? gt * tGoneN / tAllN : n ? gt * passed / n : null;
        const av = ga != null && passed ? ga / passed : null;
        const lf = n - passed;
        let st;
        if (ga == null) st = passed ? 'Chưa có số' : 'Chưa bắt đầu';
        else if (passed >= n) st = ga >= gt ? 'Hoàn thành' : 'Chưa đạt';
        else st = exp == null || ga >= exp ? 'Đúng tiến độ' : ga >= 0.8 * exp ? 'Chậm nhẹ' : 'Chậm tiến độ';
        out.push({key: shop + ':' + p + ':gross', shop, period: p, month: days[0].month, metric: 'gross', target: gt, actual: ga, expected: exp,
          pct: ga != null && gt ? ga / gt : null, deviation: ga != null && exp != null ? ga - exp : null,
          pace: ga != null && exp ? ga / exp : null, avg: av, avg_target: null, forecast: av == null ? null : av * n,
          need: ga == null || gt == null || lf <= 0 ? null : Math.max(gt - ga, 0) / lf, prev: null, vs_prev: null, booking: null, days: n, passed, status: st});
        continue;
      }
      const has = gone.some((r) => r[m + '_a'] != null);
      const tAll = days.reduce((s, r) => s + (r[m + '_t'] || 0), 0);
      const tGone = gone.reduce((s, r) => s + (r[m + '_t'] || 0), 0);
      const aGone = gone.reduce((s, r) => s + (r[m + '_a'] || 0), 0);
      const target = m === 'koc' ? (sum.koc_t ?? null) : (sum[m + '_t'] ?? tAll);
      const actual = !has ? null : m === 'koc' ? (sum.koc_a ?? null) : aGone;
      const expected = target == null ? null : tAll ? target * tGone / tAll : n ? target * passed / n : null;
      const avg = has && passed ? aGone / passed : null;
      const avg_target = !tAll ? null : passed ? tGone / passed : n ? tAll / n : null;
      const left = n - passed;
      const forecast = m === 'koc' || avg == null ? null : avg * n;
      const need = m === 'koc' || actual == null || target == null || left <= 0 ? null : Math.max(target - actual, 0) / left;
      const prevHas = prevDays.some((r) => r.day <= passed && r[m + '_a'] != null);
      const prev = prevHas ? prevDays.filter((r) => r.day <= passed).reduce((s, r) => s + (r[m + '_a'] || 0), 0) : null;
      const vs_prev = prev && has ? aGone / prev - 1 : null;
      let status;
      if (actual == null) status = passed ? 'Chưa có số' : 'Chưa bắt đầu';
      else if (passed >= n) status = actual >= target ? 'Hoàn thành' : 'Chưa đạt';
      else status = actual >= expected ? 'Đúng tiến độ' : actual >= 0.8 * expected ? 'Chậm nhẹ' : 'Chậm tiến độ';
      out.push({key: shop + ':' + p + ':' + m, shop, period: p, month: days[0].month, metric: m, target, actual, expected,
        pct: actual != null && target ? actual / target : null, deviation: actual != null && expected != null ? actual - expected : null,
        pace: actual != null && expected ? actual / expected : null,
        avg, avg_target, forecast, need, prev, vs_prev, booking: m === 'gmv' ? (sum.booking ?? null) : null, days: n, passed, status});
    }
  }
  }
  return out;
}});

(function () {
  const MT = window.MT;
  const RR = (window.RR = window.RR || {});
  const h = MT.h;
  const LABEL = {video: 'Video', koc: 'KOC', gmv: 'NMV', gross: 'GMV'};
  const NAMES = ['rr_label', 'rr_v', 'rr_chip', 'rr_bar', 'rr_daily', 'rr_cum', 'rr_rows', 'rr_month', 'rr_shop'];
  const nf1 = new Intl.NumberFormat('vi-VN', {maximumFractionDigits: 1});
  const nf0 = new Intl.NumberFormat('vi-VN', {maximumFractionDigits: 0});
  RR.fmt = (v, t) => {
    if (v == null || (typeof v === 'number' && !Number.isFinite(v))) return '—';
    if (t === 'sint') return (v > 0 ? '+' : '') + nf0.format(v);
    if (t === 'dec1') return nf1.format(v);
    return MT.fmt(v, t);
  };
  const valFmt = (m) => (m === 'gmv' || m === 'gross' ? 'vnd' : 'int');
  const tone2lv = (s) => ({ok: 'lv-ok', warn: 'lv-warn', bad: 'lv-bad'})[MT.tone(s)] || 'lv-warn';
  const lab = (p) => (p ? p.slice(5) + '/' + p.slice(0, 4) : '—');
  const enc = (v) => String(v).replace(/%/g, '%25').replace(/&/g, '%26').replace(/=/g, '%3D').replace(/,/g, '%2C');
  const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

  RR.metric = () => RR.m || 'video';
  RR.shop = RR.shop || 'nu';
  RR.periods = () => {
    const d = dash.data('runrate');
    return d.status === 'ok' && Array.isArray(d.data) ? [...new Set(d.data.filter((r) => r.kind === 'month' && r.shop === RR.shop).map((r) => r.period))].sort() : [];
  };
  RR.period = () => {
    const ps = RR.periods();
    if (RR.p && ps.includes(RR.p)) return RR.p;
    const label = (MT.meta('meta:month').r || {}).label;
    const mm = label && String(label).match(/^(\d{1,2})\/(\d{4})$/);
    const fromSheet = mm ? mm[2] + '-' + mm[1].padStart(2, '0') : null;
    if (fromSheet && ps.includes(fromSheet)) return fromSheet;
    const t = new Date(), cur = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0');
    if (ps.includes(cur)) return cur;
    return ps[ps.length - 1] || null;
  };
  RR.kpi = (m) => {
    const d = dash.data('rr_kpi');
    if (d.status !== 'ok' || !Array.isArray(d.data)) return {status: d.status === 'ok' ? 'error' : d.status};
    const key = RR.shop + ':' + RR.period() + ':' + m;
    const i = d.data.findIndex((r) => r.key === key);
    return {status: 'ok', i, r: i >= 0 ? d.data[i] : null};
  };
  RR.redraw = () => NAMES.forEach((n) => dash.draw(n));

  // ---------- view switch: Actual (tong) or Runrate; listen + set class / hidden only ----------
  const hashId = decodeURIComponent(location.hash.slice(1));
  const hashEl = hashId ? document.getElementById(hashId) : null;
  RR.view = hashId === 'runrate' || (hashEl && hashEl.closest('#runrate-view')) ? 'runrate'
    : hashId === 'planing-target' || (hashEl && hashEl.closest('#pfm-view')) ? 'pfm' : 'actual';
  RR.flags = () => {
    const k = dash.data('rr_kpi');
    const p = RR.period();
    const rows = k.status === 'ok' && Array.isArray(k.data) ? k.data.filter((r) => r.period === p && r.shop === RR.shop) : [];
    const none = rows.length > 0 && rows[0].passed > 0 && rows.every((r) => r.actual == null);
    document.querySelectorAll('[data-rr-when="noactual"]').forEach((e) => { e.hidden = !none; });
    const dd = dash.data('rr_days');
    const noplan = dd.status === 'ok' && dd.data.some((r) => r.shop === RR.shop && r.period === p) && dd.data.filter((r) => r.shop === RR.shop && r.period === p).every((r) => !r.gmv_t && !r.video_t);
    document.querySelectorAll('[data-rr-when="noplan"]').forEach((e) => { e.hidden = !noplan; });
  };
  RR.sync = () => {
    const view = RR.view;
    document.querySelectorAll('#mt').forEach((root) => {
      root.classList.toggle('mt-view-rr', view === 'runrate');
      root.classList.toggle('mt-view-pfm', view === 'pfm');
    });
    document.querySelectorAll('#runrate-view').forEach((s) => { s.hidden = view !== 'runrate'; });
    document.querySelectorAll('#pfm-view').forEach((s) => { s.hidden = view !== 'pfm'; });
    document.querySelectorAll('.mt-tab[data-view]').forEach((b) => {
      const sel = b.dataset.view === view;
      b.classList.toggle('is-on', sel);
      b.setAttribute('aria-selected', sel ? 'true' : 'false');
    });
    if (view === 'runrate') RR.flags();
  };
  document.querySelectorAll('.mt-tab[data-view]').forEach((b) => b.addEventListener('click', () => {
    RR.view = b.dataset.view;
    RR.sync();
    dash.setLink(b.id);
  }));
  document.querySelectorAll('[data-rr-metric]').forEach((b) => b.addEventListener('click', () => {
    RR.m = b.dataset.rrMetric;
    document.querySelectorAll('[data-rr-metric]').forEach((x) => {
      const sel = x.dataset.rrMetric === RR.m;
      x.classList.toggle('is-on', sel);
      x.setAttribute('aria-pressed', sel ? 'true' : 'false');
    });
    dash.draw('rr_daily');
    dash.draw('rr_cum');
  }));
  document.querySelectorAll('#refresh').forEach((b) => b.addEventListener('click', () => { if (RR.view === 'runrate') dash.refresh('runrate'); }));
  document.querySelectorAll('[data-rr-shop]').forEach((b) => b.addEventListener('click', () => {
    RR.shop = b.dataset.rrShop;
    document.querySelectorAll('[data-rr-shop]').forEach((x) => {
      const sel = x.dataset.rrShop === RR.shop;
      x.classList.toggle('is-on', sel);
      x.setAttribute('aria-pressed', sel ? 'true' : 'false');
    });
    RR.sync();
    RR.redraw();
  }));
  dash.draw('rr_shop', (el) => { el.textContent = RR.shop === 'nam' ? 'Shop Nam' : 'Shop Nữ'; });
  dash.onData(() => RR.sync());
  RR.sync();

  // ---------- drawings ----------
  dash.draw('rr_month', (sel) => {
    const ps = RR.periods();
    const cur = RR.period();
    sel.replaceChildren(...(ps.length ? ps : ['']).map((p) => new Option(lab(p), p)));
    sel.value = cur || '';
    sel.disabled = !ps.length;
    sel.onchange = () => { RR.p = sel.value; RR.flags(); RR.redraw(); };
  });

  dash.draw('rr_label', (el) => {
    const d = dash.data('runrate');
    if (!MT.ready(el, d.status)) return;
    el.replaceChildren(lab(RR.period()));
  });

  dash.draw('rr_v', (el) => {
    const k = RR.kpi(el.dataset.metric);
    if (!MT.ready(el, k.status)) return;
    const f = el.dataset.f;
    const v = k.r ? k.r[f] : null;
    if (v == null) { el.replaceChildren('—'); return; }
    el.replaceChildren(MT.mark(RR.fmt(v, el.dataset.fmt), 'rr_kpi', f, k.i));
  });

  dash.draw('rr_chip', (el) => {
    const k = RR.kpi(el.dataset.metric);
    if (k.status !== 'ok' || !k.r) { el.replaceChildren(); return; }
    el.replaceChildren(MT.chip(k.r.status, 'rr_kpi', k.i));
  });

  dash.draw('rr_bar', (el) => {
    const k = RR.kpi(el.dataset.metric);
    if (!MT.ready(el, k.status, true)) return;
    el.replaceChildren();
    if (!k.r || !k.r.target) return;
    const pct = k.r.actual != null ? k.r.actual / k.r.target : 0;
    const f = h('div', 'mt-bar-fill ' + tone2lv(k.r.status));
    f.style.width = Math.max(0, Math.min(pct, 1)) * 100 + '%';
    f.setAttribute('data-source', 'rr_kpi');
    f.setAttribute('data-field', 'pct');
    f.setAttribute('data-row', String(k.i));
    el.append(f);
    if (k.r.expected != null) {
      const mk = h('div', 'mt-bar-mark');
      mk.style.left = Math.min(k.r.expected / k.r.target, 1) * 100 + '%';
      mk.setAttribute('aria-hidden', 'true');
      el.append(mk);
    }
  });

  const dayRows = (el) => {
    const d = dash.data('rr_days');
    if (!MT.ready(el, d.status, true)) return null;
    const p = RR.period();
    const rows = d.data.map((r, i) => ({r, i})).filter((x) => x.r.period === p && x.r.shop === RR.shop);
    if (!rows.length) { el.replaceChildren(MT.empty('Không có số theo ngày cho tháng này.')); return null; }
    return {p, rows};
  };
  // y-axis labels measured as drawn, so the left margin fits the widest one
  const yAxis = (svg, y, ticks, fmt) => {
    const g = svg.append('g');
    const t = g.selectAll('text').data(ticks).join('text').attr('class', 'mt-rr-tick').attr('text-anchor', 'end').text(fmt);
    let w = 0;
    t.each(function () { w = Math.max(w, this.getComputedTextLength() || 0); });
    const ml = Math.ceil(w) + 10;
    t.attr('x', ml - 6).attr('y', (v) => y(v) + 4);
    return ml;
  };
  const xLabels = (svg, items, xOf, yPos, width) => {
    const step = Math.max(1, Math.ceil(items.length / Math.max(1, Math.floor(width / 30))));
    svg.append('g').selectAll('text').data(items.filter((r, k) => k % step === 0)).join('text')
      .attr('class', 'mt-rr-tick').attr('text-anchor', 'middle').attr('x', xOf).attr('y', yPos).text((r) => String(r.day));
  };
  const showTip = (tip, W, cx, top, title, lines) => {
    tip.replaceChildren(h('b', null, title), ...lines.map(([a, b]) => h('div', null, h('span', null, a), h('span', null, b))));
    tip.hidden = false;
    const tw = tip.offsetWidth || 170, th = tip.offsetHeight || 80;
    tip.style.left = Math.max(0, Math.min(W - tw, cx - tw / 2)) + 'px';
    tip.style.top = Math.max(0, top - th - 10) + 'px';
  };
  const dayTitle = (r) => {
    const wd = r.date_iso ? WD[new Date(r.date_iso + 'T00:00:00').getDay()] : '';
    return (wd ? wd + ' ' : '') + String(r.date || '').slice(0, 5);
  };

  dash.draw('rr_daily', (el) => {
    const w = dayRows(el);
    if (!w) return;
    const m = RR.metric(), fmt = (v) => RR.fmt(v, valFmt(m));
    const W = Math.max(280, el.clientWidth || 320), H = 240, mt = 12, mb = 24;
    const maxV = d3.max(w.rows, ({r}) => Math.max(r[m + '_t'] || 0, r[m + '_a'] || 0)) || 1;
    const y = d3.scaleLinear().domain([0, maxV * 1.08]).nice(4).range([H - mb, mt]);
    const ticks = y.ticks(4);
    const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('width', W).attr('height', H).attr('role', 'img')
      .attr('aria-label', LABEL[m] + ' theo ngày, tháng ' + lab(w.p) + ': cột là thực đạt, vạch ngang là target ngày');
    const tip = h('div', 'mt-tip');
    tip.hidden = true;
    el.replaceChildren(svg.node(), tip);
    const grid = svg.append('g');
    const ml = yAxis(svg, y, ticks, fmt);
    grid.selectAll('line').data(ticks).join('line').attr('class', 'mt-rr-grid')
      .attr('x1', ml).attr('x2', W - 4).attr('y1', (t) => Math.round(y(t)) + 0.5).attr('y2', (t) => Math.round(y(t)) + 0.5);
    const x = d3.scaleBand().domain(w.rows.map(({r}) => r.day)).range([ml, W - 4]).paddingInner(0.22).paddingOuter(0.08);
    const bw = x.bandwidth();
    const g = svg.append('g');
    w.rows.forEach(({r, i}) => {
      const a = r[m + '_a'], t = r[m + '_t'];
      if (a != null && a > 0) {
        g.append('rect').attr('class', 'mt-rr-bar ' + (r[m + '_pct'] == null ? 'lv-ok' : MT.level(r[m + '_pct']))).attr('x', x(r.day)).attr('y', y(a))
          .attr('width', bw).attr('height', Math.max(0, y(0) - y(a))).attr('rx', Math.min(3, bw / 3))
          .attr('data-source', 'rr_days').attr('data-field', m + '_a').attr('data-row', i);
      }
      if (t != null) {
        g.append('line').attr('class', 'mt-rr-tgt' + (r.past ? '' : ' is-future'))
          .attr('x1', x(r.day) - 1).attr('x2', x(r.day) + bw + 1).attr('y1', y(t)).attr('y2', y(t))
          .attr('data-source', 'rr_days').attr('data-field', m + '_t').attr('data-row', i);
      }
    });
    const lastPast = w.rows.filter(({r}) => r.past).pop();
    if (lastPast && lastPast.r.day < w.rows.length) {
      const xm = x(lastPast.r.day) + bw + (x.step() - bw) / 2;
      svg.append('line').attr('class', 'mt-rr-today').attr('x1', xm).attr('x2', xm).attr('y1', mt).attr('y2', H - mb);
      svg.append('text').attr('class', 'mt-rr-tick').attr('x', xm + 4).attr('y', mt + 9).text('Hôm nay');
    }
    svg.append('line').attr('class', 'mt-c-base').attr('x1', ml).attr('x2', W - 4).attr('y1', y(0) + 0.5).attr('y2', y(0) + 0.5);
    xLabels(svg, w.rows.map((x0) => x0.r), (r) => x(r.day) + bw / 2, H - mb + 15, W - ml);
    svg.append('g').selectAll('rect').data(w.rows).join('rect').attr('class', 'mt-c-hit')
      .attr('x', ({r}) => x(r.day) - (x.step() - bw) / 2).attr('width', x.step()).attr('y', 0).attr('height', H)
      .on('pointerenter click', (ev, {r}) => {
        ev.stopPropagation();
        const a = r[m + '_a'], t = r[m + '_t'];
        showTip(tip, W, x(r.day) + bw / 2, y(Math.max(a || 0, t || 0)), dayTitle(r),
          [['Target ngày', fmt(t)], ['Thực đạt', a == null ? (r.past ? 'chưa có số' : 'chưa tới') : fmt(a)], ['% đạt', RR.fmt(r[m + '_pct'], 'pct0')]]);
      });
    svg.on('pointerleave click', () => { tip.hidden = true; });
  });

  dash.draw('rr_cum', (el) => {
    const w = dayRows(el);
    if (!w) return;
    const m = RR.metric(), fmt = (v) => RR.fmt(v, valFmt(m));
    const k = RR.kpi(m);
    const rows = w.rows.map(({r, i}) => ({r, i}));
    const n = rows.length;
    const refV = rows[n - 1].r[m + '_cum_exp'];
    const act = rows.filter(({r}) => r[m + '_cum_a'] != null);
    const last = act[act.length - 1];
    const fc = k.r && k.r.forecast != null && last && last.r.day < n ? k.r.forecast : null;
    const W = Math.max(280, el.clientWidth || 320), H = 240, mt = 16, mb = 24, mr = 10;
    const maxV = Math.max(refV || 0, d3.max(act, ({r}) => r[m + '_cum_a']) || 0, fc || 0) || 1;
    const y = d3.scaleLinear().domain([0, maxV * 1.06]).nice(4).range([H - mb, mt]);
    const ticks = y.ticks(4);
    const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('width', W).attr('height', H).attr('role', 'img')
      .attr('aria-label', LABEL[m] + ' lũy kế tháng ' + lab(w.p) + ': thực đạt cộng dồn so với kỳ vọng cộng dồn và target tháng');
    const tip = h('div', 'mt-tip');
    tip.hidden = true;
    el.replaceChildren(svg.node(), tip);
    const grid = svg.append('g');
    const ml = yAxis(svg, y, ticks, fmt);
    grid.selectAll('line').data(ticks).join('line').attr('class', 'mt-rr-grid')
      .attr('x1', ml).attr('x2', W - mr).attr('y1', (t) => Math.round(y(t)) + 0.5).attr('y2', (t) => Math.round(y(t)) + 0.5);
    const x = d3.scaleLinear().domain([1, n]).range([ml + 4, W - mr - 4]);
    if (refV) {
      svg.append('line').attr('class', 'mt-rr-ref').attr('x1', ml).attr('x2', W - mr).attr('y1', y(refV)).attr('y2', y(refV));
      svg.append('text').attr('class', 'mt-rr-tick').attr('text-anchor', 'start').attr('x', ml + 4).attr('y', y(refV) - 5)
        .text('Target tháng ' + fmt(refV));
    }
    const line = d3.line().x(({r}) => x(r.day));
    svg.append('path').attr('class', 'mt-rr-line-e').attr('data-source', 'rr_days').attr('data-field', m + '_cum_exp')
      .attr('d', line.y(({r}) => y(r[m + '_cum_exp'] || 0))(rows.filter(({r}) => r[m + '_cum_exp'] != null)));
    if (act.length) {
      svg.append('path').attr('class', 'mt-rr-line-a').attr('data-source', 'rr_days').attr('data-field', m + '_cum_a')
        .attr('d', d3.line().x(({r}) => x(r.day)).y(({r}) => y(r[m + '_cum_a']))(act));
      svg.append('circle').attr('class', 'mt-rr-dot').attr('r', 3.5).attr('cx', x(last.r.day)).attr('cy', y(last.r[m + '_cum_a']))
        .attr('data-source', 'rr_days').attr('data-field', m + '_cum_a').attr('data-row', last.i);
    }
    if (fc != null) {
      svg.append('path').attr('class', 'mt-rr-line-f').attr('d', `M${x(last.r.day)},${y(last.r[m + '_cum_a'])}L${x(n)},${y(fc)}`);
      svg.append('circle').attr('class', 'mt-rr-dot is-fc').attr('r', 3).attr('cx', x(n)).attr('cy', y(fc))
        .attr('data-source', 'rr_kpi').attr('data-field', 'forecast').attr('data-row', k.i);
    }
    svg.append('line').attr('class', 'mt-c-base').attr('x1', ml).attr('x2', W - mr).attr('y1', y(0) + 0.5).attr('y2', y(0) + 0.5);
    xLabels(svg, rows.map((x0) => x0.r), (r) => x(r.day), H - mb + 15, W - ml - mr);
    const guide = svg.append('line').attr('class', 'mt-rr-today').attr('y1', mt).attr('y2', H - mb).style('opacity', 0);
    svg.append('rect').attr('class', 'mt-c-hit').attr('x', ml).attr('y', 0).attr('width', W - ml - mr).attr('height', H)
      .on('pointermove click', (ev) => {
        ev.stopPropagation();
        const [px] = d3.pointer(ev, svg.node());
        const day = Math.max(1, Math.min(n, Math.round(x.invert(px))));
        const r = rows[day - 1].r;
        guide.attr('x1', x(day)).attr('x2', x(day)).style('opacity', 0.5);
        const a = r[m + '_cum_a'], e = r[m + '_cum_exp'];
        showTip(tip, W, x(day), y(Math.max(a || 0, e || 0)), dayTitle(r),
          [['Thực đạt lũy kế', a == null ? '—' : fmt(a)], ['Kỳ vọng lũy kế', fmt(e)], ['% kỳ vọng', a != null && e ? RR.fmt(a / e, 'pct0') : '—']]);
      });
    svg.on('pointerleave', () => { tip.hidden = true; guide.style('opacity', 0); });
  });

  dash.draw('rr_rows', (el) => {
    const d = dash.data('rr_days');
    if (d.status === 'loading') { el.replaceChildren(); return; }
    const td = (cls, ...kids) => h('td', cls, ...kids);
    const msg = (text) => { const c = td('mt-empty', text); c.colSpan = 12; return h('tr', null, c); };
    if (d.status !== 'ok') { el.replaceChildren(msg(d.status === 'error' ? 'Không tải được tab Actual By Source từ Google Sheet.' : '—')); return; }
    const p = RR.period();
    const rows = d.data.filter((r) => r.period === p && r.shop === RR.shop);
    if (!rows.length) { el.replaceChildren(msg('Không có số theo ngày cho tháng này.')); return; }
    const pctCell = (v, cls) => td('mt-col-pct' + (cls ? ' ' + cls : ''), ...(v == null ? ['—'] : [h('span', 'mt-lv-dot ' + MT.level(v), ''), RR.fmt(v, 'pct0')]));
    const val = (v, f, past) => (v == null ? (past ? '—' : '') : RR.fmt(v, f));
    const lastPast = rows.filter((r) => r.past).length;
    const out = rows.map((r) => {
      const tr = h('tr', !r.past ? (r.day === lastPast + 1 ? 'is-today is-future' : 'is-future') : null);
      tr.setAttribute('data-key', enc(r.key));
      tr.append(td(null, dayTitle(r)),
        td(null, val(r.video_t, 'int', true)), td(null, val(r.video_a, 'int', r.past)), pctCell(r.video_pct),
        td('mt-grp-start', val(r.koc_t, 'int', true)), td(null, val(r.koc_a, 'int', r.past)), pctCell(r.koc_pct),
        td('mt-grp-start', val(r.gmv_t, 'vnd', true)), td(null, val(r.gmv_a, 'vnd', r.past)), pctCell(r.gmv_pct),
        td('mt-grp-start', val(r.gmv_cum_a, 'vnd', r.past)), pctCell(r.gmv_cum_pct));
      return tr;
    });
    const kp = dash.data('rr_kpi');
    if (kp.status === 'ok' && Array.isArray(kp.data)) {
      const get = (m) => { const i = kp.data.findIndex((r) => r.key === RR.shop + ':' + p + ':' + m); return {i, r: i >= 0 ? kp.data[i] : null}; };
      const mk = (m, f, fmtType) => {
        const g = get(m);
        if (!g.r || g.r[f] == null) return '—';
        return MT.mark(RR.fmt(g.r[f], fmtType), 'rr_kpi', f, g.i);
      };
      const pk = (m, cls) => {
        const g = get(m);
        if (!g.r || g.r.pct == null) return td('mt-col-pct' + (cls ? ' ' + cls : ''), '—');
        return td('mt-col-pct' + (cls ? ' ' + cls : ''), h('span', 'mt-lv-dot ' + tone2lv(g.r.status), ''), MT.mark(RR.fmt(g.r.pct, 'pct0'), 'rr_kpi', 'pct', g.i));
      };
      const tot = h('tr', 'is-total');
      tot.append(td(null, 'Cả tháng'),
        td(null, mk('video', 'target', 'int')), td(null, mk('video', 'actual', 'int')), pk('video'),
        td('mt-grp-start', mk('koc', 'target', 'int')), td(null, mk('koc', 'actual', 'int')), pk('koc'),
        td('mt-grp-start', mk('gmv', 'target', 'vnd')), td(null, mk('gmv', 'actual', 'vnd')), pk('gmv'),
        td('mt-grp-start', mk('gmv', 'actual', 'vnd')),
        td('mt-col-pct', mk('gmv', 'pace', 'pct0')));
      out.push(tot);
    }
    el.replaceChildren(...out);
  });
})();
