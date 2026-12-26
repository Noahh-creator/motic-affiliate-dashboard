// MOTIC Affiliate dashboard: shared helpers, controls and drawings.
(function () {
  const MT = (window.MT = window.MT || {});
  MT.weekKind = MT.weekKind || 'video';
  MT.costKind = MT.costKind || 'video';

  const NAMES = {all: 'Tổng 3 shop', nu: 'Shop Nữ', nam: 'Shop Nam', shp: 'Shopee'};
  const LABELS = {gmv_total: 'GMV Aff', gmv_video: 'GMV Video', gmv_live: 'GMV Live', gmv_social: 'GMV Social',
    videos: 'Video on air', koc: 'KOC', sessions: 'Phiên Live', posts: 'Bài Social'};
  const TAB_IDS = {all: 'ca-3-shop', nu: 'shop-nu', nam: 'shop-nam', shp: 'shopee'};
  const PIC_LO = 0.5, PIC_HI = 0.8; // progress colors: red below 50%, yellow 50-80%, green from 80% (PIC and weekly bars)
  MT.level = (pct) => ((pct ?? 0) < PIC_LO ? 'lv-bad' : (pct ?? 0) < PIC_HI ? 'lv-warn' : 'lv-ok');
  MT.NAMES = NAMES;

  // ---------- formatting ----------
  const nfs = {};
  const nf = (d) => (nfs[d] = nfs[d] || new Intl.NumberFormat('vi-VN', {maximumFractionDigits: d}));
  function vnd(v) {
    const a = Math.abs(v), s = v < 0 ? '-' : '';
    if (a >= 1e9) return s + nf(2).format(a / 1e9) + ' Tỷ';
    if (a >= 1e6) return s + nf(1).format(a / 1e6) + ' Tr';
    if (a >= 1e3) return s + nf(0).format(a / 1e3) + ' N';
    return s + nf(0).format(a);
  }
  MT.fmt = (v, t) => {
    if (!t || t === 'text') return v == null || v === '' ? '—' : String(v);
    if (t === 'lower') return v == null ? '—' : String(v).toLowerCase();
    if (v == null || !Number.isFinite(v)) return '—';
    switch (t) {
      case 'vnd': return vnd(v);
      case 'signed': return (v > 0 ? '+' : '') + vnd(v);
      case 'pct': return nf(1).format(v * 100) + '%';
      case 'pct0': return nf(0).format(v * 100) + '%';
      case 'spct': return (v > 0 ? '+' : '') + nf(0).format(v * 100) + '%';
      case 'int': return nf(0).format(v);
      case 'roas': return nf(2).format(v);
    }
    return String(v);
  };
  const isMoney = (metric) => /^(gmv|nmv)/.test(metric);
  MT.val = (v, metric) => MT.fmt(v, isMoney(metric) ? 'vnd' : 'int');

  // ---------- small DOM helpers (used inside drawings only) ----------
  const h = (tag, cls, ...kids) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    kids.forEach((k) => k != null && e.append(k));
    return e;
  };
  MT.h = h;
  MT.mark = (text, src, field, row) => {
    const s = document.createElement('span');
    s.textContent = text;
    if (src) {
      s.setAttribute('data-source', src);
      s.setAttribute('data-field', field);
      if (row != null && row >= 0) s.setAttribute('data-row', String(row));
    }
    return s;
  };
  MT.b = (text, src, field, row) => h('b', null, MT.mark(text, src, field, row));
  MT.tone = (s) => {
    const t = String(s || '').toLowerCase();
    if (/nguy cơ vượt|chậm tiến độ|chưa đạt|không đạt|vượt/.test(t)) return 'bad';
    if (/chậm nhẹ|gần đạt|chờ nhập|chưa có số/.test(t)) return 'warn';
    if (/đúng tiến độ|hoàn thành|trong ngân sách|^đạt/.test(t)) return 'ok';
    return 'mute';
  };
  MT.chip = (status, src, row, tone) => {
    const c = h('span', 'mt-chip t-' + (tone || MT.tone(status)));
    if (src) c.append(MT.mark(status || '—', src, 'status', row));
    else c.append(status || '—');
    return c;
  };
  MT.empty = (text) => h('div', 'mt-empty', text);
  // true when data is ready; otherwise shows a placeholder or a failure note in place
  MT.ready = (el, status, box) => {
    if (status === 'loading') {
      el.classList.add('dash-skeleton');
      if (box) el.replaceChildren(); else el.replaceChildren('—');
      return false;
    }
    el.classList.remove('dash-skeleton');
    if (status !== 'ok') {
      el.replaceChildren(box && status === 'error' ? MT.empty('Không tải được phần này từ Google Sheet.') : '—');
      return false;
    }
    return true;
  };

  // ---------- data lookups ----------
  MT.shop = () => {
    const s = (dash.params() || {}).shop;
    return NAMES[s] ? s : 'all';
  };
  MT.metric = (metric, shop) => {
    shop = shop || MT.shop();
    const src = shop === 'all' ? 'tong' : 'kpi';
    const d = dash.data(src);
    if (d.status !== 'ok' || !Array.isArray(d.data)) return {status: d.status === 'ok' ? 'error' : d.status, src};
    const i = d.data.findIndex((r) => (shop === 'all' ? r.metric === metric : r.key === shop + ':' + metric));
    return {status: 'ok', src, i, r: i >= 0 ? d.data[i] : null};
  };
  MT.meta = (key) => {
    const d = dash.data('kpi');
    if (d.status !== 'ok') return {status: d.status, src: 'kpi'};
    const i = d.data.findIndex((r) => r.key === key);
    return {status: 'ok', src: 'kpi', i, r: i >= 0 ? d.data[i] : null};
  };
  MT.timePct = () => {
    const m = MT.meta('meta:time');
    return m.r && Number.isFinite(m.r.actual) ? m.r.actual : null;
  };
  MT.today = () => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };

  // progress row: name + chip, bar (fill/ghost/marker), and a sub line
  MT.progressRow = (o) => {
    const row = h('div', 'mt-prow');
    const head = h('div', 'mt-row-h', h('span', 'mt-row-name', o.name), o.chip || null);
    const bar = h('div', 'mt-bar');
    if (o.ghost != null && o.ghost > 0) {
      const g = h('div', 'mt-bar-ghost');
      g.style.width = Math.min(o.ghost, 1) * 100 + '%';
      if (o.ghostMark) ['data-source', 'data-field', 'data-row'].forEach((a, k) => g.setAttribute(a, String(o.ghostMark[k])));
      bar.append(g);
    }
    if (o.fill != null) {
      const f = h('div', 'mt-bar-fill' + (o.fillClass ? ' ' + o.fillClass : ''));
      f.style.width = Math.max(0, Math.min(o.fill, 1)) * 100 + '%';
      if (o.fillMark) ['data-source', 'data-field', 'data-row'].forEach((a, k) => f.setAttribute(a, String(o.fillMark[k])));
      bar.append(f);
    }
    if (o.marker != null) {
      const mk = h('div', 'mt-bar-mark');
      mk.style.left = Math.max(0, Math.min(o.marker, 1)) * 100 + '%';
      mk.setAttribute('aria-hidden', 'true');
      bar.append(mk);
    }
    const sub = h('div', 'mt-row-sub', h('span', null, ...(o.left || [])), h('span', null, ...(o.right || [])));
    row.append(head, bar, sub);
    return row;
  };

  // column chart: target as a muted track, actual as a green bar in front; % above
  const topRound = (x, y, w, hh, r) => {
    if (!(hh > 0) || !(w > 0)) return '';
    r = Math.min(r, w / 2, hh);
    return `M${x},${y + hh}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + hh}Z`;
  };
  MT.columns = (el, items, opts) => {
    const W = Math.max(260, el.clientWidth || 320), H = opts.height || 200, mt = 34, mb = opts.subs ? 40 : 26;
    const x = d3.scaleBand().domain(items.map((d, k) => k)).range([2, W - 2]).paddingInner(0.3).paddingOuter(0.08);
    const maxV = d3.max(items, (d) => Math.max(d.target || 0, d.actual || 0)) || 1;
    const y = d3.scaleLinear().domain([0, maxV]).range([H - mb, mt]);
    const bw = x.bandwidth(), aw = Math.max(8, bw * 0.58);
    const top = (d) => y(Math.max(d.target || 0, d.actual || 0));
    const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('width', W).attr('height', H)
      .attr('role', 'img').attr('aria-label', opts.aria);
    const g = svg.selectAll('g.col').data(items).join('g').attr('class', 'col');
    g.append('path').attr('class', 'mt-c-track')
      .attr('d', (d, k) => topRound(x(k), y(d.target || 0), bw, y(0) - y(d.target || 0), 6))
      .attr('data-source', (d) => d.src).attr('data-field', (d) => d.fields.target).attr('data-row', (d) => d.row);
    g.append('path').attr('class', (d) => 'mt-c-actual' + (opts.levels && d.actual != null ? ' ' + MT.level(d.pct) : ''))
      .attr('d', (d, k) => topRound(x(k) + (bw - aw) / 2, y(d.actual || 0), aw, y(0) - y(d.actual || 0), 4))
      .attr('data-source', (d) => d.src).attr('data-field', (d) => d.fields.actual).attr('data-row', (d) => d.row);
    svg.append('line').attr('class', 'mt-c-base').attr('x1', 0).attr('x2', W).attr('y1', y(0) + 0.5).attr('y2', y(0) + 0.5);
    g.append('text').attr('class', 'mt-c-val').attr('text-anchor', 'middle')
      .attr('x', (d, k) => x(k) + bw / 2).attr('y', (d) => top(d) - 18)
      .attr('data-source', (d) => (d.actual != null ? d.src : null)).attr('data-field', (d) => d.fields.actual).attr('data-row', (d) => d.row)
      .text((d) => (d.actual == null ? '—' : d.valText));
    g.append('text').attr('class', 'mt-c-pct').attr('text-anchor', 'middle')
      .attr('x', (d, k) => x(k) + bw / 2).attr('y', (d) => top(d) - 6)
      .attr('data-source', (d) => (d.actual != null && d.pct != null ? d.src : null)).attr('data-field', (d) => d.fields.pct).attr('data-row', (d) => d.row)
      .text((d) => (d.actual == null || d.pct == null ? '' : MT.fmt(d.pct, 'pct0')));
    g.append('text').attr('class', 'mt-c-x').attr('text-anchor', 'middle')
      .attr('x', (d, k) => x(k) + bw / 2).attr('y', H - mb + 15).text((d) => d.label);
    if (opts.subs) {
      g.append('text').attr('class', 'mt-c-sub').attr('text-anchor', 'middle')
        .attr('x', (d, k) => x(k) + bw / 2).attr('y', H - mb + 29)
        .attr('data-source', (d) => (d.subMark ? d.src : null)).attr('data-field', (d) => (d.subMark ? d.fields.target : null)).attr('data-row', (d) => (d.subMark ? d.row : null))
        .text((d) => d.sub || '');
    }
    const tip = h('div', 'mt-tip');
    tip.hidden = true;
    const show = (ev, d) => {
      const k = items.indexOf(d);
      tip.replaceChildren(h('b', null, d.tipTitle || d.label), ...d.tip.map(([a, b]) => h('div', null, h('span', null, a), h('span', null, b))));
      tip.hidden = false;
      const tw = tip.offsetWidth || 170, th = tip.offsetHeight || 80;
      tip.style.left = Math.max(0, Math.min(W - tw, x(k) + bw / 2 - tw / 2)) + 'px';
      tip.style.top = Math.max(0, top(d) - th - 22) + 'px';
    };
    g.append('rect').attr('class', 'mt-c-hit').attr('x', (d, k) => x(k) - 4).attr('width', bw + 8).attr('y', 0).attr('height', H)
      .on('pointerenter', show).on('click', (ev, d) => { ev.stopPropagation(); show(ev, d); });
    svg.on('pointerleave', () => { tip.hidden = true; }).on('click', () => { tip.hidden = true; });
    el.replaceChildren(svg.node(), tip);
  };

  // ---------- controls (listen + set state only) ----------
  const fromHash = location.hash === '#tong' ? 'all' : Object.keys(TAB_IDS).find((k) => '#' + TAB_IDS[k] === location.hash);
  if (fromHash && fromHash !== MT.shop()) dash.setParams({shop: fromHash});

  // Tổng is the only live section for now; its shops are sub-items
  document.querySelectorAll('.mt-tab[data-shop]').forEach((b) => b.addEventListener('click', () => {
    dash.setParams({shop: b.dataset.shop});
    dash.setLink(b.id);
  }));
  document.querySelectorAll('.mt-subtab').forEach((b) => b.addEventListener('click', () => {
    dash.setParams({shop: b.dataset.shop});
    dash.setLink(b.id);
  }));
  document.querySelectorAll('.mt-board-go').forEach((b) => b.addEventListener('click', () => {
    dash.setParams({shop: b.dataset.go});
    dash.setLink(TAB_IDS[b.dataset.go]);
    const top = document.getElementById('mt');
    if (top) top.scrollIntoView({behavior: 'smooth', block: 'start'});
  }));
  const syncSeg = () => {
    const shop = MT.shop();
    if (MT.weekKind === 'social' && shop !== 'shp') MT.weekKind = 'video';
    document.querySelectorAll('.mt-seg button[data-kind]').forEach((b) => {
      b.hidden = !!b.dataset.only && b.dataset.only !== shop;
      b.classList.toggle('is-on', b.dataset.kind === MT.weekKind);
      b.setAttribute('aria-pressed', b.dataset.kind === MT.weekKind ? 'true' : 'false');
    });
    document.querySelectorAll('[data-kind-label]').forEach((t) => { t.hidden = t.dataset.kindLabel !== MT.weekKind; });
  };
  document.querySelectorAll('.mt-seg button[data-kind]').forEach((b) => b.addEventListener('click', () => {
    MT.weekKind = b.dataset.kind;
    syncSeg();
    dash.draw('week_gmv');
    dash.draw('week_qty');
    dash.draw('week_tbl');
  }));
  // tab Video / Live của thẻ chi phí
  const syncCost = () => document.querySelectorAll('.mt-seg button[data-cost]').forEach((b) => {
    b.classList.toggle('is-on', b.dataset.cost === MT.costKind);
    b.setAttribute('aria-pressed', b.dataset.cost === MT.costKind ? 'true' : 'false');
  });
  document.querySelectorAll('.mt-seg button[data-cost]').forEach((b) => b.addEventListener('click', () => {
    MT.costKind = b.dataset.cost;
    syncCost();
    dash.draw('cost_rows');
  }));
  syncCost();

  // theme: pick the dark-surface greens when the dashboard text is light
  let ctx = null;
  const syncTheme = () => {
    const root = document.getElementById('mt'), probe = document.querySelector('.mt-probe');
    if (!root || !probe) return;
    try {
      ctx = ctx || document.createElement('canvas').getContext('2d', {willReadFrequently: true});
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000';
      ctx.fillStyle = getComputedStyle(probe).color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      root.classList.toggle('mt-dark', (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5);
    } catch (e) { /* keep light greens */ }
  };
  try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncTheme); } catch (e) {}

  dash.onData(() => {
    const shop = MT.shop();
    document.querySelectorAll('.mt-subtab').forEach((b) => {
      const on = b.dataset.shop === shop;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('[data-shops]').forEach((c) => { c.hidden = !c.dataset.shops.split(' ').includes(shop); });
    const root = document.getElementById('mt');
    if (root) ['nu', 'nam', 'shp'].forEach((id) => root.classList.toggle('mt-shop-' + id, shop === id));
    syncSeg();
    syncTheme();
  });

  // ---------- toolbar: month switch, Excel export, refresh ----------
  const SHEET_ID = ''; // bản web chỉ đọc, ID sheet nằm trong Apps Script
  const MONTH_CELL = "'Aff Target Planing '!F3"; // the sheet's own month selector cell
  const LIVE_IDS = ['kpi', 'sessions', 'nu', 'nam', 'shp', 'shp_tk', 'live_plan', 'months', 'history'];
  MT.toolMsg = MT.toolMsg || {text: '', tone: ''};
  const say = (text, tone) => { MT.toolMsg = {text, tone: tone || ''}; dash.draw('tool_msg'); };
  const hhmm = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const busyNow = (ids) => ids.some((id) => { const d = dash.data(id); return d.status === 'loading' || d.refreshing; });
  const waitIdle = (ids, ms) => new Promise((resolve) => {
    const t0 = Date.now();
    const tick = () => (!busyNow(ids) || Date.now() - t0 > ms ? resolve(!busyNow(ids)) : setTimeout(tick, 300));
    setTimeout(tick, 400);
  });
  const mcpError = (e) => {
    const code = e && e.code;
    if (code === 'needs_reauth') return 'Kết nối Google Sheets đã hết hạn: kết nối lại trong Settings → Connectors của claude.ai.';
    if (code === 'server_not_connected' || code === 'selection_required') return 'Chưa có kết nối Google Sheets: thêm trong Settings → Connectors của claude.ai.';
    if (code === 'not_in_manifest' || code === 'consent_required') return 'Trang chưa được phép ghi vào Google Sheets (quyền đã bị từ chối hoặc tắt).';
    if (code === 'blocked_by_policy' || code === 'approval_required') return 'Tổ chức của bạn chặn thao tác ghi này.';
    if (code === 'tool_error') return 'Google Sheets từ chối: ' + (e.message || 'không rõ lý do') + '.';
    if (code === 'server_unavailable' || code === 'upstream_error' || code === 'cancelled') return 'Không chắc đã đổi được tháng. Bấm Làm mới để kiểm tra trước khi thử lại.';
    return 'Không đổi được tháng (' + (code || 'lỗi') + ').';
  };

  MT.refreshAll = () => {
    MT.refreshing = true;
    LIVE_IDS.forEach((id) => dash.refresh(id));
    dash.draw('refreshed');
    waitIdle(LIVE_IDS, 120000).then(() => {
      MT.refreshing = false;
      MT.lastRefresh = new Date();
      dash.draw('refreshed');
      if (MT.pendingMonth) {
        const cur = (MT.meta('meta:month').r || {}).label;
        if (cur === MT.pendingMonth) say('Đã chuyển sang tháng ' + cur + '.', 'ok');
        else say('Sheet vẫn đang ở tháng ' + (cur || '?') + '. Bấm Làm mới thêm lần nữa sau vài giây.', 'warn');
        MT.pendingMonth = null;
        dash.draw('month_sel');
      }
    });
  };

  MT.switchMonth = async (label) => {
    const cur = (MT.meta('meta:month').r || {}).label;
    const m = String(label || '').match(/^(\d{1,2})\/(\d{4})$/);
    if (!m || label === cur || MT.pendingMonth) return;
    const serial = (Date.UTC(Number(m[2]), Number(m[1]) - 1, 1) - Date.UTC(1899, 11, 30)) / 86400000;
    MT.pendingMonth = label;
    dash.draw('month_sel');
    say('Đang chuyển sheet sang tháng ' + label + '…', 'busy');
    const mcp = await claude.use('mcp');
    if (!mcp) {
      MT.pendingMonth = null; dash.draw('month_sel');
      say('Chế độ xem này không ghi được vào Google Sheets. Đổi ô F3 trong sheet rồi bấm Làm mới.', 'warn');
      return;
    }
    try {
      await mcp.callTool('Google Sheets', 'update_values', {spreadsheetId: SHEET_ID, range: MONTH_CELL, values: [[serial]]});
    } catch (e) {
      MT.pendingMonth = null; dash.draw('month_sel');
      say(mcpError(e), 'warn');
      return;
    }
    say('Đã đổi ô Tháng trong sheet sang ' + label + '. Đang tải lại số…', 'busy');
    MT.refreshAll();
  };

  const exportSheets = () => {
    const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
    const kpi = rows('kpi');
    const meta = (k) => (kpi.find((r) => r.key === k) || {});
    const T = (key, label, type, width) => ({key, label, type, width});
    const shopRows = (fn) => ['nu', 'nam', 'shp'].flatMap((id) => rows(id).filter(fn).map((r) => ({...r, shop: NAMES[id]})));
    const kind = (t) => ({video: 'Video', live: 'Live', social: 'Social'})[t.replace(/^week_/, '').replace(/_total$/, '')] || t;
    const sp = (id, table) => rows(id).filter((r) => r.table === table);
    const shopee = [
      {name: 'Shopee theo kênh', columns: [T('name', 'Kênh', null, 10), T('target', 'GMV target', 'int', 15), T('actual', 'GMV thực đạt', 'int', 15), T('pct', '% GMV', 'pct', 9),
        T('gap', 'GAP', 'int', 15), T('run_rate', 'Run rate', 'int', 15), T('run_rate_pct', '% run rate', 'pct', 11), T('nmv', 'NMV', 'int', 15), T('status', 'Status', null, 16)], rows: sp('shp', 'sp_channel')},
      {name: 'Shopee theo tuần', columns: [T('name', 'Tuần', null, 20), T('target', 'Target', 'int', 15), T('actual', 'Thực đạt', 'int', 15), T('pct', '% GMV', 'pct', 9),
        T('gap', 'GAP', 'int', 15), T('nmv', 'NMV', 'int', 15), T('status', 'Status', null, 16)], rows: sp('shp', 'sp_week').map((r) => ({...r, name: r.name.replace(/^Week\s*/i, 'Tuần ')}))},
      {name: 'Shopee chi phí ROAS', columns: [T('name', 'Kênh', null, 10), T('booking', 'Booking fee', 'int', 14), T('commission', 'Hoa hồng', 'int', 14), T('cost', 'Tổng cost', 'int', 14),
        T('roas', 'ROAS', 'dec', 9), T('roas_target', 'ROAS mục tiêu', 'dec', 14), T('cost_pct', '% cost/GMV', 'pct', 12), T('status', 'Status', null, 12)], rows: sp('shp', 'sp_roas')},
      {name: 'Shopee ngân sách', columns: [T('name', 'Chỉ tiêu', null, 20), T('budget', 'Ngân sách', 'int', 15), T('used', 'Đã dùng', 'int', 15), T('used_pct', '% dùng', 'pct', 9),
        T('run_rate', 'Run rate', 'int', 15), T('run_rate_pct', '% run rate', 'pct', 11), T('remaining', 'Còn lại', 'int', 15), T('status', 'Status', null, 18)],
        rows: sp('shp', 'sp_budget').map((r) => (r.unit === '%' ? {...r, budget: MT.fmt(r.budget, 'pct'), used: MT.fmt(r.used, 'pct')} : r))},
      {name: 'Shopee KOL plan', columns: [T('name', 'Name KOL', null, 24), T('kol_id', 'ID KOL', null, 24), T('tier', 'Tier', null, 15), T('text', 'Dealist', null, 30),
        T('booking', 'Booking fee', 'int', 13), T('cms', 'Cms', 'pct', 8), T('target', 'GMV target', 'int', 15), T('roas_target', 'ROAS mục tiêu', 'dec', 14)], rows: sp('shp', 'sp_plan')},
      {name: 'Shopee KOL thực đạt', columns: [T('name', 'Name KOL', null, 24), T('kol_id', 'ID KOL', null, 24), T('gmv', 'GMV Real', 'int', 15), T('nmv', 'NMV', 'int', 15),
        T('cancel_rate', '% hủy', 'pct', 9), T('booking', 'Booking fee', 'int', 13), T('commission', 'Commission', 'int', 13), T('cost', 'Total cost', 'int', 13), T('roas', 'ROAS', 'dec', 9)], rows: sp('shp_tk', 'kol')},
      {name: 'Shopee đánh giá', columns: [T('name', 'Chỉ tiêu', null, 28), T('group', 'Nhóm', null, 10), T('goal', 'Mục tiêu', null, 15), T('actual', 'Thực đạt', null, 15),
        T('pct', '% đạt / dùng', 'pct', 12), T('status', 'Đánh giá', null, 17), T('action', 'Việc cần làm', null, 50)],
        rows: sp('shp_tk', 'eval').concat(sp('shp_tk', 'conclusion').map((r) => ({name: 'Kết luận', action: r.name})), sp('shp_tk', 'note').map((r) => ({name: 'Nhận xét', action: r.name})))},
    ];
    return [
      {name: 'Thông tin', columns: [T('k', 'Mục', null, 26), T('v', 'Giá trị', null, 60)], rows: [
        {k: 'Tháng', v: meta('meta:month').label || ''},
        {k: 'Số ngày đã qua', v: meta('meta:days').actual ?? ''},
        {k: '% thời gian đã qua', v: meta('meta:time').actual != null ? MT.fmt(meta('meta:time').actual, 'pct') : ''},
        {k: 'Ngưỡng gần đạt', v: meta('meta:near').actual != null ? MT.fmt(meta('meta:near').actual, 'pct0') : ''},
        {k: 'ROAS mục tiêu', v: meta('meta:roas_target').actual ?? ''},
        {k: 'ROAS tối thiểu', v: meta('meta:roas_min').actual ?? ''},
        {k: 'Cảnh báo trong sheet', v: meta('meta:warning').label || ''},
        {k: 'Xuất lúc', v: new Date().toLocaleString('vi-VN')},
      ]},
      {name: 'Tổng quan 3 shop', columns: [T('shop', 'Shop', null, 12), T('section', 'Nhóm', null, 10), T('label', 'Chỉ tiêu', null, 34), T('unit', 'Đơn vị', null, 9),
        T('target', 'Target', 'int', 16), T('actual', 'Thực đạt', 'int', 16), T('pct', '% hoàn thành', 'pct', 13), T('gap', 'GAP', 'int', 16),
        T('expected', 'Kỳ vọng đến nay', 'int', 17), T('deviation', 'Lệch tiến độ', 'int', 16), T('status', 'Status', null, 16)],
        rows: kpi.filter((r) => r.shop_id !== 'all' && r.section !== 'Meta')},
      {name: 'Actual Planing theo tuần', columns: [T('shop', 'Shop', null, 12), T('kind', 'Kênh', null, 9), T('name', 'Tuần', null, 12),
        T('gmv_target', 'GMV target', 'int', 15), T('gmv_actual', 'GMV thực đạt', 'int', 15), T('gmv_pct', '% GMV', 'pct', 10), T('gmv_gap', 'GAP GMV', 'int', 15),
        T('qty_target', 'Số lượng target', 'int', 15), T('qty_actual', 'Số lượng thực', 'int', 14), T('qty_pct', '% số lượng', 'pct', 11), T('status', 'Status', null, 16)],
        rows: shopRows((r) => /^week_/.test(r.table)).map((r) => ({...r, kind: kind(r.table), name: /_total$/.test(r.table) ? 'Tổng tháng' : r.name.replace(/^Week\s*/i, 'Tuần ')}))},
      {name: 'Tiến độ PIC', columns: [T('shop', 'Shop', null, 12), T('name', 'PIC', null, 14), T('video_target', 'Video target', 'int', 13), T('video_actual', 'Video on air', 'int', 13),
        T('video_pct', '% video', 'pct', 10), T('video_gap', 'Còn thiếu', 'int', 11), T('koc_target', 'KOC target', 'int', 12), T('koc_actual', 'KOC thực', 'int', 11),
        T('koc_pct', '% KOC', 'pct', 10), T('status', 'Status', null, 16)],
        rows: shopRows((r) => r.table === 'pic')},
      {name: 'Ngân sách chi phí', columns: [T('shop', 'Shop', null, 12), T('group', 'Nhóm', null, 8), T('name', 'Hạng mục', null, 26), T('unit', 'Đơn vị', null, 8),
        T('budget', 'Ngân sách', 'int', 15), T('used', 'Đã dùng', 'int', 15), T('used_pct', '% dùng', 'pct', 10), T('run_rate', 'Run rate', 'int', 15),
        T('run_rate_pct', '% run rate', 'pct', 11), T('remaining', 'Còn lại', 'int', 15), T('status', 'Status', null, 16)],
        rows: shopRows((r) => r.table === 'cost').map((r) => (r.unit === '%'
          ? {...r, budget: MT.fmt(r.budget, 'pct'), used: MT.fmt(r.used, 'pct'), run_rate: MT.fmt(r.run_rate, 'pct'), remaining: MT.fmt(r.remaining, 'pct')} : r))},
      {name: 'Target Live of phiên', columns: [T('shop', 'Shop', null, 12), T('kol', 'KOL', null, 28), T('date', 'Ngày', null, 12), T('timeline', 'Timeline', null, 14),
        T('gmv_target', 'GMV target', 'int', 15), T('deallist_url', 'Deallist', null, 40), T('booking', 'Booking', 'int', 13), T('gmv_actual', 'GMV Real', 'int', 13),
        T('gmv_pct', '% GMV', 'pct', 10), T('status', 'Status GMV', null, 14)],
        rows: rows('live_plan')},
      {name: 'Kết quả phiên Live', columns: [T('shop', 'Shop', null, 12), T('kol', 'KOL', null, 28), T('date', 'Ngày', null, 12), T('off_plan', 'Ngoài plan', null, 11),
        T('gmv_target', 'GMV target', 'int', 15), T('gmv_actual', 'GMV thực đạt', 'int', 15), T('pct', '% đạt', 'pct', 10), T('nmv', 'NMV', 'int', 14),
        T('cancel_rate', '% hủy', 'pct', 9), T('cost', 'Tổng chi phí', 'int', 15), T('roas', 'ROAS', 'dec', 9), T('note', 'Ghi chú', null, 14)],
        rows: rows('sessions')},
      {name: 'GMV Video TTS Nữ theo tháng', columns: [T('month', 'Tháng', null, 11), T('video_plan', 'Video plan', 'int', 12), T('video_actual', 'Video thực', 'int', 12),
        T('video_pct', '% video', 'pct', 10), T('gmv_plan', 'GMV plan', 'int', 15), T('gmv_actual', 'GMV thực đạt', 'int', 15), T('gmv_pct', '% GMV', 'pct', 10)],
        rows: rows('history')},
      ...shopee,
    ];
  };

  MT.exportXlsx = async () => {
    if (MT.exporting) return;
    MT.exporting = true;
    say('Đang gom dữ liệu để xuất Excel…', 'busy');
    try {
      LIVE_IDS.forEach((id) => dash.data(id)); // make sure every source is loaded
      const ready = await waitIdle(LIVE_IDS, 60000);
      const failed = LIVE_IDS.filter((id) => dash.data(id).status !== 'ok');
      const downloads = await claude.use('downloads');
      if (!downloads) { say('Chế độ xem này không tải file được.', 'warn'); return; }
      const month = ((MT.meta('meta:month').r || {}).label || 'thang').replace('/', '-');
      const bytes = window.MTX.build(exportSheets());
      await downloads.save({filename: 'Aff Target MOTIC ' + month + '.xlsx', data: new Blob([bytes])});
      say(failed.length || !ready ? 'Đã xuất Excel, nhưng thiếu phần chưa tải được: ' + failed.join(', ') + '.' : 'Đã xuất file Excel.', failed.length ? 'warn' : 'ok');
    } catch (e) {
      const code = e && e.code;
      say(code === 'declined' ? 'Đã hủy xuất file.' : code === 'rate_limited' ? 'Đang có một hộp lưu file mở, thử lại sau.' : 'Không xuất được file (' + (code || 'lỗi') + ').', 'warn');
    } finally {
      MT.exporting = false;
    }
  };

  document.querySelectorAll('#refresh').forEach((b) => b.addEventListener('click', () => {
    if (MT.refreshing) return;
    say('', '');
    MT.refreshAll();
  }));
  document.querySelectorAll('#export-xlsx').forEach((b) => b.addEventListener('click', () => MT.exportXlsx()));

  // ---------- drawings ----------
  dash.draw('month_sel', (sel) => {
    const d = dash.data('months');
    const cur = (MT.meta('meta:month').r || {}).label;
    const list = d.status === 'ok' ? d.data.map((r) => r.month) : [];
    if (cur && !list.includes(cur)) list.unshift(cur);
    if (!list.length) list.push('');
    sel.replaceChildren(...list.map((m) => new Option(m || '—', m)));
    sel.value = MT.pendingMonth || cur || '';
    sel.disabled = !cur || !!MT.pendingMonth;
    sel.onchange = () => MT.switchMonth(sel.value);
  });

  dash.draw('refreshed', (el) => {
    if (MT.refreshing) { el.replaceChildren('Đang làm mới…'); return; }
    if (!MT.lastRefresh) {
      const k = dash.data('kpi');
      if (k.status === 'ok' && !k.refreshing) MT.lastRefresh = new Date();
    }
    el.replaceChildren(MT.lastRefresh ? 'Đã làm mới ' + hhmm(MT.lastRefresh) : '—');
  });

  dash.draw('tool_msg', (el) => {
    el.className = 'mt-toolmsg' + (MT.toolMsg.tone ? ' is-' + MT.toolMsg.tone : '');
    el.replaceChildren(MT.toolMsg.text || '');
  });

  dash.draw('warnbar', (el) => {
    const w = MT.meta('meta:warning');
    const text = w.r && w.r.label ? w.r.label.replace(/^⚠\s*/, '') : '';
    el.classList.toggle('is-empty', !text);
    el.replaceChildren(...(text ? [h('span', null, '⚠'), MT.mark(text, 'kpi', 'label', w.i)] : []));
  });

  dash.draw('scope', (el) => { el.replaceChildren(NAMES[MT.shop()]); });

  dash.draw('m', (el) => {
    const m = MT.metric(el.dataset.metric, el.dataset.shop);
    if (!MT.ready(el, m.status)) return;
    const f = el.dataset.f;
    if (!m.r || m.r[f] == null) { el.replaceChildren('—'); return; }
    el.replaceChildren(MT.mark(MT.fmt(m.r[f], el.dataset.fmt), m.src, f, m.i));
  });

  dash.draw('meta', (el) => {
    const m = MT.meta(el.dataset.key);
    if (!MT.ready(el, m.status)) return;
    const f = el.dataset.f;
    if (!m.r || m.r[f] == null) { el.replaceChildren('—'); return; }
    el.replaceChildren(MT.mark(MT.fmt(m.r[f], el.dataset.fmt || 'text'), 'kpi', f, m.i));
  });

  // Ô "Update Ngày": ngày cuối của tháng đang xem đã có video trong RAW Video Nữ.
  // Không đọc được bảng đó, hoặc bảng đang chọn tháng khác, thì lấy theo tab Aff Target Planing.
  dash.draw('update_day', (el) => {
    const month = MT.meta('meta:month');
    const raw = dash.data('raw_video_nu');
    if (!MT.ready(el, raw.status === 'loading' ? 'loading' : month.status)) return;
    const f = el.dataset.f;
    const m = String((month.r || {}).label || '').match(/^(\d{1,2})\/(\d{4})$/);
    let last = -1;
    if (m && raw.status === 'ok') {
      const period = m[2] + '-' + m[1].padStart(2, '0');
      raw.data.forEach((r, i) => {
        if (r.videos > 0 && r.date_iso.startsWith(period) && (last < 0 || r.date_iso > raw.data[last].date_iso)) last = i;
      });
    }
    // chỉ ghi vào chính ô đang vẽ: ghi chú đặt trên chữ số, không đặt lên khung bên ngoài
    const show = (node, note) => { node.title = note; el.replaceChildren(node); };
    if (last >= 0) {
      const day = Number(raw.data[last].date_iso.slice(8));
      const text = f === 'day' ? MT.fmt(day, 'int') : MT.fmt(day / new Date(Number(m[2]), Number(m[1]), 0).getDate(), 'pct0');
      show(MT.mark(text, 'raw_video_nu', 'date', last), 'Ngày mới nhất có video trong sheet RAW Video Nữ');
      return;
    }
    const sheet = MT.meta(f === 'day' ? 'meta:days' : 'meta:time');
    if (!sheet.r || sheet.r.actual == null) { el.replaceChildren('—'); return; }
    show(MT.mark(MT.fmt(sheet.r.actual, f === 'day' ? 'int' : 'pct0'), 'kpi', 'actual', sheet.i), 'Theo tab Aff Target Planing');
  });

  dash.draw('chip', (el) => {
    const m = MT.metric(el.dataset.metric, el.dataset.shop);
    if (m.status !== 'ok' || !m.r) { el.replaceChildren(); return; }
    el.replaceChildren(MT.chip(m.r.status, m.src, m.i));
  });

  dash.draw('bar', (el) => {
    const m = MT.metric(el.dataset.metric, el.dataset.shop);
    if (!MT.ready(el, m.status, true)) return;
    el.replaceChildren();
    if (!m.r || !m.r.target) return;
    const pct = m.r.pct != null ? m.r.pct : (m.r.actual || 0) / m.r.target;
    const f = h('div', 'mt-bar-fill ' + MT.level(pct));
    f.style.width = Math.max(0, Math.min(pct, 1)) * 100 + '%';
    f.setAttribute('data-source', m.src); f.setAttribute('data-field', 'pct'); f.setAttribute('data-row', String(m.i));
    el.append(f);
    if (m.r.expected != null) {
      const mk = h('div', 'mt-bar-mark');
      mk.style.left = Math.min(m.r.expected / m.r.target, 1) * 100 + '%';
      mk.setAttribute('aria-hidden', 'true');
      el.append(mk);
    }
  });

  dash.draw('pace', (el) => {
    const d = dash.data('pace');
    if (!MT.ready(el, d.status, true)) return;
    const shop = MT.shop();
    const row = ({r, i}) => {
      const v = r.vs_expected;
      const fill = h('div', 'mt-pace-fill ' + (v >= 0 ? 'up' : 'down'));
      fill.style.width = Math.min(Math.abs(v), 1) * 50 + '%';
      fill.setAttribute('data-source', 'pace'); fill.setAttribute('data-field', 'vs_expected'); fill.setAttribute('data-row', String(i));
      return h('div', 'mt-pace',
        h('div', 'mt-pace-name', LABELS[r.metric] || r.metric,
          h('small', null, MT.mark(MT.val(r.actual, r.metric), 'pace', 'actual', i), ' / ', MT.mark(MT.val(r.expected, r.metric), 'pace', 'expected', i))),
        h('div', 'mt-pace-bar', fill),
        h('div', 'mt-pace-v', MT.mark(MT.fmt(v, 'spct'), 'pace', 'vs_expected', i)));
    };
    const all = d.data.map((r, i) => ({r, i}));
    const groups = shop === 'all' ? ['nu', 'nam', 'shp'] : [shop];
    const out = [];
    groups.forEach((g) => {
      const rows = all.filter((x) => x.r.scope === g);
      if (shop === 'all') out.push(h('div', 'mt-pace-group mt-shop-' + g, NAMES[g]));
      if (rows.length) rows.forEach((x) => out.push(row(x)));
      else out.push(MT.empty('Chưa có chỉ tiêu nào có target.'));
    });
    el.replaceChildren(...out);
  });

  const KIND = {video: ['video', 'Video'], live: ['phiên', 'Live'], social: ['bài', 'Social']};
  const weekRows = (el) => {
    const shop = MT.shop();
    if (shop === 'all') return null;
    const d = dash.data(shop);
    if (!MT.ready(el, d.status, true)) return null;
    let kind = MT.weekKind;
    if (kind === 'social' && shop !== 'shp') kind = 'video';
    const rows = d.data.map((r, i) => ({r, i})).filter((x) => x.r.table === 'week_' + kind);
    if (!rows.length) { el.replaceChildren(MT.empty('Tab ' + NAMES[shop] + ' chưa có bảng ' + KIND[kind][1] + ' theo tuần.')); return null; }
    return {shop, kind, rows};
  };
  const weekLabel = (r) => r.name.replace(/^Week\s*/i, 'Tuần ');
  dash.draw('week_gmv', (el) => {
    const w = weekRows(el);
    if (!w) return;
    if (w.rows.every(({r}) => !r.gmv_target && r.gmv_actual == null)) { el.replaceChildren(MT.empty('Chưa có target GMV tuần cho kênh này.')); return; }
    MT.columns(el, w.rows.map(({r, i}) => ({
      label: weekLabel(r), src: w.shop, row: i, target: r.gmv_target, actual: r.gmv_actual, pct: r.gmv_pct,
      valText: MT.fmt(r.gmv_actual, 'vnd'), sub: 'Target ' + MT.fmt(r.gmv_target, 'vnd'), subMark: true,
      fields: {target: 'gmv_target', actual: 'gmv_actual', pct: 'gmv_pct'},
      tip: [['GMV thực đạt', MT.fmt(r.gmv_actual, 'vnd')], ['GMV target', MT.fmt(r.gmv_target, 'vnd')], ['% GMV', MT.fmt(r.gmv_pct, 'pct')], ['Status', r.status || '—']],
    })), {subs: true, levels: true, aria: 'GMV ' + KIND[w.kind][1] + ' theo tuần của ' + NAMES[w.shop] + ': thực đạt so với target tuần'});
    if (w.rows.every(({r}) => r.gmv_actual == null)) el.append(h('p', 'mt-note', 'Sheet chưa có GMV thực đạt theo tuần cho kênh này.'));
  });
  dash.draw('week_qty', (el) => {
    const w = weekRows(el);
    if (!w) return;
    const unit = KIND[w.kind][0];
    if (w.rows.every(({r}) => !r.qty_target && r.qty_actual == null)) { el.replaceChildren(MT.empty('Chưa có target số ' + unit + ' theo tuần cho kênh này.')); return; }
    MT.columns(el, w.rows.map(({r, i}) => ({
      label: weekLabel(r), src: w.shop, row: i, target: r.qty_target, actual: r.qty_actual, pct: r.qty_pct,
      valText: MT.fmt(r.qty_actual, 'int'), sub: 'Target ' + MT.fmt(r.qty_target, 'int'), subMark: true,
      fields: {target: 'qty_target', actual: 'qty_actual', pct: 'qty_pct'},
      tip: [['Số ' + unit + ' thực', MT.fmt(r.qty_actual, 'int')], ['Target', MT.fmt(r.qty_target, 'int')], ['% đạt', MT.fmt(r.qty_pct, 'pct')]],
    })), {subs: true, levels: true, aria: 'Số ' + unit + ' theo tuần của ' + NAMES[w.shop] + ': thực đạt so với target tuần'});
    if (w.rows.every(({r}) => r.qty_actual == null)) el.append(h('p', 'mt-note', 'Sheet chưa có số ' + unit + ' thực theo tuần cho kênh này.'));
  });

  dash.draw('week_tbl', (el) => {
    const id = el.dataset.for;
    const d = dash.data(id);
    if (d.status === 'loading') { el.replaceChildren(); return; }
    const msg = (text) => { const c = td('mt-empty', text); c.colSpan = 7; return h('tr', null, c); };
    if (d.status !== 'ok') { el.replaceChildren(msg(d.status === 'error' ? 'Không tải được phần này từ Google Sheet.' : '—')); return; }
    let kind = el.dataset.kind || MT.weekKind; // mỗi thẻ tuần cố định 1 kênh
    if (kind === 'social' && id !== 'shp') kind = 'video';
    const rows = d.data.map((r, i) => ({r, i})).filter((x) => x.r.table === 'week_' + kind || x.r.table === 'week_' + kind + '_total');
    if (!rows.length) { el.replaceChildren(msg('Chưa có bảng theo tuần cho kênh này.')); return; }
    const pctCell = (pct, act) => (act == null || pct == null ? td('mt-col-pct', '—')
      : td('mt-col-pct', h('span', 'mt-lv-dot ' + MT.level(pct), ''), MT.fmt(pct, 'pct')));
    el.replaceChildren(...rows.map(({r}) => {
      const total = /_total$/.test(r.table);
      const tr = h('tr', total ? 'is-total' : null);
      tr.setAttribute('data-key', enc(r.table) + ',' + enc(r.name));
      tr.append(td(null, total ? 'Tổng tháng' : weekLabel(r)),
        td(null, MT.fmt(r.gmv_target, 'vnd')), td(null, r.gmv_actual == null ? '—' : MT.fmt(r.gmv_actual, 'vnd')), pctCell(r.gmv_pct, r.gmv_actual),
        td('mt-grp-start', MT.fmt(r.qty_target, 'int')), td(null, r.qty_actual == null ? '—' : MT.fmt(r.qty_actual, 'int')), pctCell(r.qty_pct, r.qty_actual));
      return tr;
    }));
  });

  // Kết quả từng phiên Live (bảng tổng kết trong tab Aff Target Planing); dòng Tổng cộng lại từ các phiên
  dash.draw('live_result', (el) => {
    const id = el.dataset.for;
    const d = dash.data('sessions');
    if (d.status === 'loading') { el.replaceChildren(); return; }
    const msg = (text) => { const c = td('mt-empty', text); c.colSpan = 9; return h('tr', null, c); };
    if (d.status !== 'ok') { el.replaceChildren(msg(d.status === 'error' ? 'Không tải được phần này từ Google Sheet.' : '—')); return; }
    const rows = d.data.map((r, i) => ({r, i})).filter((x) => x.r.shop_id === id);
    if (!rows.length) { el.replaceChildren(msg('Chưa có phiên Live nào của ' + NAMES[id] + ' trong tháng này.')); return; }
    const full = new Intl.NumberFormat('vi-VN');
    const money = (v, field, i) => {
      if (v == null) return td(null, '');
      const c = td(null, i == null ? MT.fmt(v, 'vnd') : MT.mark(MT.fmt(v, 'vnd'), 'sessions', field, i));
      c.title = full.format(v) + ' ₫';
      return c;
    };
    const line = (cls, name, date, v, i) => {
      const cell = (value, field) => (value == null ? '' : i == null ? value : MT.mark(value, 'sessions', field, i));
      const pct = v.pct == null ? v.note || '' : MT.fmt(v.pct, 'pct');
      const tr = h('tr', cls,
        td(null, cell(name, 'kol')), td(null, cell(date, 'date')), money(v.gmv_target, 'gmv_target', i), money(v.gmv_actual, 'gmv_actual', i),
        td('mt-col-pct', cell(pct, 'pct')), money(v.nmv, 'nmv', i),
        td(v.cancel_rate >= 0.5 ? 'is-over' : null, cell(v.cancel_rate == null ? '' : MT.fmt(v.cancel_rate, 'pct'), 'cancel_rate')),
        money(v.cost, 'cost', i), td(null, cell(v.roas == null ? '' : MT.fmt(v.roas, 'roas'), 'roas')));
      tr.setAttribute('data-key', enc(id) + ',' + enc(name) + ',' + enc(date || ''));
      return tr;
    };
    const sum = (k) => rows.reduce((s, x) => s + (x.r[k] || 0), 0);
    const ratio = (a, b) => (b ? a / b : null);
    const target = sum('gmv_target'), gmv = sum('gmv_actual'), nmv = sum('nmv'), cost = sum('cost');
    el.replaceChildren(...rows.map(({r, i}) => line(null, r.kol, r.date, r, i)),
      line('is-total', 'Tổng', '', {gmv_target: target, gmv_actual: gmv, pct: ratio(gmv, target), nmv,
        cancel_rate: gmv ? 1 - nmv / gmv : null, cost, roas: ratio(gmv, cost)}));
  });

  dash.draw('live_rows', (el) => {
    const id = el.dataset.for;
    const d = dash.data('live_plan');
    if (d.status === 'loading') { el.replaceChildren(); return; }
    const msg = (text) => { const c = td('mt-empty', text); c.colSpan = 9; return h('tr', null, c); };
    if (d.status !== 'ok') { el.replaceChildren(msg(d.status === 'error' ? 'Không tải được phần này từ Google Sheet.' : '—')); return; }
    const rows = d.data.map((r, i) => ({r, i})).filter((x) => x.r.shop_id === id);
    if (!rows.some((x) => !x.r.is_total)) { el.replaceChildren(msg('Chưa có plan phiên Live của ' + NAMES[id] + ' trong tháng này.')); return; }
    el.replaceChildren(...rows.map(({r, i}) => {
      const tr = h('tr', r.is_total ? 'is-total' : null);
      tr.setAttribute('data-key', enc(r.key));
      let deal = '';
      if (r.deallist_url) {
        const a = h('a', 'mt-link', 'Mở deal list ↗');
        a.href = r.deallist_url; a.target = '_blank'; a.rel = 'noopener noreferrer';
        deal = a;
      }
      tr.append(td(null, r.kol), td(null, r.date || ''), td(null, r.timeline || ''), td(null, MT.fmt(r.gmv_target, 'vnd')), td(null, deal),
        td(null, r.booking == null ? '' : MT.fmt(r.booking, 'vnd')), td(null, r.gmv_actual == null ? '' : MT.fmt(r.gmv_actual, 'vnd')),
        td('mt-col-pct', r.gmv_pct == null ? '' : MT.fmt(r.gmv_pct, 'pct')), td(null, r.status ? MT.chip(r.status, 'live_plan', i) : ''));
      return tr;
    }));
  });

  dash.draw('history', (el) => {
    const d = dash.data('history');
    if (!MT.ready(el, d.status, true)) return;
    if (!d.data.length) { el.replaceChildren(MT.empty('Chưa có số theo tháng.')); return; }
    const month = MT.meta('meta:month');
    const cur = month.r && /^(\d{1,2})\/(\d{4})$/.test(month.r.label || '') ? month.r.label.replace(/^(\d{1,2})\/(\d{4})$/, (s, m, y) => y + '-' + m.padStart(2, '0')) : null;
    const cols = d.data.map((r, i) => ({
      label: r.month.split('/')[0], src: 'history', row: i, target: r.gmv_plan, actual: r.gmv_actual, pct: r.gmv_pct,
      fields: {target: 'gmv_plan', actual: 'gmv_actual', pct: 'gmv_pct'}, sub: r.period === cur ? 'đến nay' : '', valText: MT.fmt(r.gmv_actual, 'vnd'),
      tipTitle: r.month + (r.period === cur ? ' (đến nay)' : ''),
      tip: [['GMV thực đạt', MT.fmt(r.gmv_actual, 'vnd')], ['GMV target', MT.fmt(r.gmv_plan, 'vnd')], ['% GMV', MT.fmt(r.gmv_pct, 'pct')],
        ['Video', MT.fmt(r.video_actual, 'int') + ' / ' + MT.fmt(r.video_plan, 'int')]],
    }));
    MT.columns(el, cols, {subs: true, aria: 'GMV Video TTS Nữ theo tháng: thực đạt so với target'});
  });

  dash.draw('pic', (el) => {
    const shop = MT.shop();
    if (shop !== 'nu' && shop !== 'nam') return;
    const d = dash.data(shop);
    if (!MT.ready(el, d.status, true)) return;
    const t = MT.timePct();
    // Shop Nữ: ẩn dòng Tammy khi không được giao target video (ở Shop Nam Tammy vẫn là PIC có target)
    const hidden = (r) => shop === 'nu' && String(r.name).trim().toLowerCase() === 'tammy' && !r.video_target;
    const rows = d.data.map((r, i) => ({r, i})).filter((x) => x.r.table === 'pic' && !hidden(x.r))
      .sort((a, b) => (b.r.video_pct ?? -1) - (a.r.video_pct ?? -1));
    if (!rows.length) { el.replaceChildren(MT.empty('Tab ' + NAMES[shop] + ' chưa có bảng PIC.')); return; }
    el.replaceChildren(...rows.map(({r, i}) => MT.progressRow({
      name: r.name, chip: MT.chip(r.status, shop, i),
      fill: r.video_target ? r.video_pct ?? 0 : null, fillMark: [shop, 'video_pct', i], marker: r.video_target ? t : null,
      fillClass: MT.level(r.video_pct),
      left: [MT.mark(MT.fmt(r.video_actual, 'int'), shop, 'video_actual', i), '/', MT.mark(MT.fmt(r.video_target, 'int'), shop, 'video_target', i),
        ' video · ', MT.mark(MT.fmt(r.video_pct, 'pct'), shop, 'video_pct', i)],
      right: ['KOC ', MT.mark(MT.fmt(r.koc_actual, 'int'), shop, 'koc_actual', i), '/', MT.mark(MT.fmt(r.koc_target, 'int'), shop, 'koc_target', i)],
    })));
  });

  const PROGRESS = [['gmv_video', 'GMV Video'], ['gmv_live', 'GMV Live'], ['videos', 'Số lượng video'], ['koc', 'Số lượng KOC'], ['sessions', 'Số phiên Live']];
  dash.draw('progress', (el) => {
    const shop = MT.shop();
    if (shop === 'all') return;
    const d = dash.data('kpi');
    if (!MT.ready(el, d.status, true)) return;
    const out = [], none = [];
    const size = 112, R = size / 2 - 4, W = 11;
    const ring = d3.arc().innerRadius(R - W).outerRadius(R).cornerRadius(W / 2);
    PROGRESS.forEach(([metric, name]) => {
      const i = d.data.findIndex((r) => r.key === shop + ':' + metric);
      const r = i >= 0 ? d.data[i] : null;
      if (!r) return;
      if (!r.target) { none.push(name); return; }
      const f = metric.startsWith('gmv') ? 'vnd' : 'int';
      const pct = r.pct != null ? r.pct : (r.actual || 0) / r.target;
      const exp = r.expected != null ? Math.min(r.expected / r.target, 1) : null;
      const svg = d3.create('svg').attr('viewBox', `0 0 ${size} ${size}`).attr('class', 'mt-ring-chart')
        .attr('role', 'img').attr('aria-label', name + ': đạt ' + MT.fmt(pct, 'pct') + ' target' + (exp != null ? ', kỳ vọng đến nay ' + MT.fmt(exp, 'pct0') : ''));
      const g = svg.append('g').attr('transform', `translate(${size / 2},${size / 2})`);
      g.append('path').attr('class', 'mt-ring-track').attr('d', ring({startAngle: 0, endAngle: 2 * Math.PI}));
      if (pct > 0) {
        const fill = g.append('path').attr('class', 'mt-ring-fill ' + MT.level(pct)).attr('d', ring({startAngle: 0, endAngle: 2 * Math.PI * Math.min(pct, 1)}))
          .attr('data-source', 'kpi').attr('data-field', 'pct').attr('data-row', i);
        fill.node().mtArc = (t) => ring({startAngle: 0, endAngle: 2 * Math.PI * Math.min(pct, 1) * t});
      }
      if (exp != null) {
        const a = 2 * Math.PI * exp;
        g.append('line').attr('class', 'mt-ring-mark')
          .attr('x1', Math.sin(a) * (R - W - 3)).attr('y1', -Math.cos(a) * (R - W - 3)).attr('x2', Math.sin(a) * (R + 3)).attr('y2', -Math.cos(a) * (R + 3));
      }
      g.append('text').attr('class', 'mt-ring-pct').attr('text-anchor', 'middle').attr('dy', '0.35em')
        .attr('data-source', 'kpi').attr('data-field', 'pct').attr('data-row', i).text(MT.fmt(pct, 'pct0'));
      out.push(h('div', 'mt-ring',
        h('div', 'mt-ring-svg', svg.node()),
        h('div', 'mt-ring-name', name),
        h('div', 'mt-ring-val', MT.mark(r.actual == null ? '0' : MT.fmt(r.actual, f), 'kpi', 'actual', i), ' / ', MT.mark(MT.fmt(r.target, f), 'kpi', 'target', i)),
        h('div', 'mt-ring-chip', MT.chip(r.status, 'kpi', i))));
    });
    const grid = h('div', 'mt-rings', ...out);
    el.replaceChildren(...(out.length ? [grid] : [MT.empty('Chưa có target nào cho shop này.')]), ...(none.length ? [h('p', 'mt-note', 'Chưa có target: ' + none.join(', ') + '.')] : []));
  });

  dash.draw('pic_legend', (el) => {
    const p = (v) => MT.fmt(v, 'pct0');
    el.replaceChildren(h('span', null, h('i', 'sw-bad'), 'Dưới ' + p(PIC_LO)), h('span', null, h('i', 'sw-warn'), p(PIC_LO) + '–' + p(PIC_HI)),
      h('span', null, h('i', 'sw-ok'), 'Từ ' + p(PIC_HI)), h('span', null, h('i', 'sw-m'), 'Thời gian đã qua'));
  });

  dash.draw('lv_legend', (el) => {
    const p = (v) => MT.fmt(v, 'pct0');
    el.replaceChildren(h('span', null, h('i', 'sw-bad'), 'Dưới ' + p(PIC_LO)), h('span', null, h('i', 'sw-warn'), p(PIC_LO) + '–' + p(PIC_HI)),
      h('span', null, h('i', 'sw-ok'), 'Từ ' + p(PIC_HI)));
  });

  dash.draw('sess_line', (el) => {
    const d = dash.data('sess_sum');
    if (d.status !== 'ok') { el.replaceChildren(); return; }
    const shop = MT.shop();
    const rows = d.data.map((r, i) => ({r, i})).filter((x) => (shop === 'all' || x.r.shop_id === shop) && (x.r.sessions > 0 || x.r.live_target > 0));
    el.replaceChildren(...rows.map(({r, i}) => {
      const p = h('div', 'mt-sumline');
      if (shop === 'all') p.append(h('b', null, NAMES[r.shop_id] + ': '));
      if (!r.sessions) {
        p.append('Target Live ', MT.b(MT.fmt(r.live_target, 'vnd'), 'sess_sum', 'live_target', i), ' nhưng chưa có phiên nào trong plan.');
        return p;
      }
      p.append(MT.b(MT.fmt(r.sessions, 'int'), 'sess_sum', 'sessions', i), ' phiên · GMV plan ', MT.b(MT.fmt(r.plan_gmv, 'vnd'), 'sess_sum', 'plan_gmv', i),
        ' / target Live ', MT.b(MT.fmt(r.live_target, 'vnd'), 'sess_sum', 'live_target', i));
      if (r.shortfall > 0) p.append(' → còn thiếu ', MT.b(MT.fmt(r.shortfall, 'vnd'), 'sess_sum', 'shortfall', i));
      p.append(' · chi phí ', MT.b(MT.fmt(r.cost, 'vnd'), 'sess_sum', 'cost', i));
      return p;
    }));
  });

  dash.draw('sessions', (el) => {
    const d = dash.data('sessions');
    if (!MT.ready(el, d.status, true)) return;
    const shop = MT.shop(), today = MT.today();
    const rows = d.data.map((r, i) => ({r, i})).filter((x) => shop === 'all' || x.r.shop_id === shop)
      .sort((a, b) => (a.r.off_plan - b.r.off_plan) || String(a.r.date_iso || '9').localeCompare(String(b.r.date_iso || '9')));
    if (!rows.length) {
      el.replaceChildren(MT.empty(shop === 'all' ? 'Chưa có phiên Live nào trong tháng.' : 'Chưa có plan phiên Live của ' + NAMES[shop] + ' trong tháng này.'));
      return;
    }
    el.replaceChildren(...rows.map(({r, i}) => {
      let state, tone;
      if (r.off_plan) { state = 'Ngoài plan'; tone = 'mute'; }
      else if (!r.date_iso) { state = 'Chưa có ngày'; tone = 'warn'; }
      else if (r.date_iso > today) { state = 'Sắp live'; tone = 'mute'; }
      else if (r.gmv_actual > 0) { state = 'Đã có số'; tone = 'ok'; }
      else { state = 'Chưa nhập GMV'; tone = 'bad'; }
      const initials = r.off_plan ? '+' : r.kol.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
      const when = r.date_iso ? MT.mark(r.date_iso.slice(8, 10) + '/' + r.date_iso.slice(5, 7), 'sessions', 'date', i) : 'Chưa có ngày';
      const right = h('div', 'mt-sess-r');
      if (r.gmv_target != null) right.append(h('b', null, MT.mark(MT.fmt(r.gmv_target, 'vnd'), 'sessions', 'gmv_target', i)), h('div', null, 'target'));
      if (r.cost != null) right.append(h('div', null, 'Chi phí ', MT.mark(MT.fmt(r.cost, 'vnd'), 'sessions', 'cost', i)));
      if (r.gmv_actual > 0) right.append(h('div', null, 'Thực ', MT.mark(MT.fmt(r.gmv_actual, 'vnd'), 'sessions', 'gmv_actual', i)));
      return h('div', 'mt-sess-item',
        h('span', 'mt-ava', initials),
        h('div', null, h('div', 'mt-sess-name', r.kol), h('div', 'mt-sess-meta', when, shop === 'all' ? ' · ' + r.shop : ''), MT.chip(state, null, null, tone)),
        right);
    }));
  });

  const enc = (v) => String(v).replace(/%/g, '%25').replace(/&/g, '%26').replace(/=/g, '%3D').replace(/,/g, '%2C');
  const td = (cls, ...kids) => h('td', cls, ...kids);
  // ô có nhãn riêng để trên điện thoại mỗi dòng xếp thành khối, không cần vuốt ngang
  const cell = (label, cls, ...kids) => { const c = td(cls, ...kids); c.setAttribute('data-label', label); return c; };
  const tableMsg = (el, d, text, span) => { const c = td('mt-empty', d.status === 'ok' ? text : d.status === 'error' ? 'Không tải được phần này từ Google Sheet.' : '—'); c.colSpan = span; el.replaceChildren(h('tr', null, c)); };
  dash.draw('cost_rows', (el) => {
    const id = el.dataset.for;
    const d = dash.data(id);
    if (d.status === 'loading') { el.replaceChildren(); return; }
    const group = MT.costKind === 'live' ? 'Live' : 'Video';
    const rows = d.status === 'ok' ? d.data.map((r, i) => ({r, i})).filter((x) => x.r.table === 'cost' && x.r.group === group) : [];
    if (!rows.length) { tableMsg(el, d, 'Tab ' + NAMES[id] + ' chưa có bảng chi phí ' + group + '.', 6); return; }
    el.replaceChildren(...rows.map(({r, i}) => {
      const val = (field) => (r[field] == null ? '—' : MT.mark(MT.fmt(r[field], r.unit === '%' ? 'pct' : 'vnd'), id, field, i));
      const tr = h('tr', /^Tổng/i.test(r.name) ? 'is-total' : null);
      tr.setAttribute('data-key', enc('cost') + ',' + enc(r.name));
      tr.append(
        td(null, h('div', null, r.name.replace(/^Total /i, '')), h('div', 'mt-cell-chip', MT.chip(r.status, id, i))),
        cell('Kế hoạch', null, val('budget')), cell('Thực tế', null, val('used')),
        cell('% đạt / dùng', null, r.used_pct == null ? '—' : MT.mark(MT.fmt(r.used_pct, 'pct'), id, 'used_pct', i)),
        cell('Run rate', null, val('run_rate')), cell('Còn lại', r.unit !== '%' && !/^Total GMV/i.test(r.name) && r.budget > 0 && r.remaining <= 0 ? 'is-over' : null, r.unit === '%' ? '—' : val('remaining')));
      return tr;
    }));
  });

  dash.draw('roas_rows', (el) => {
    const id = el.dataset.for;
    const d = dash.data('roas_cost');
    if (d.status === 'loading') { el.replaceChildren(); return; }
    const rows = d.status === 'ok' ? d.data.map((r, i) => ({r, i})).filter((x) => x.r.table === id) : [];
    if (!rows.length) { tableMsg(el, d, 'Chưa đủ số để tính chi phí theo ROAS.', 7); return; }
    el.replaceChildren(...rows.map(({r, i}) => {
      const val = (field, type) => (r[field] == null ? '—' : MT.mark(MT.fmt(r[field], type), 'roas_cost', field, i));
      const tone = r.used == null ? 'warn' : r.diff < 0 ? 'bad' : 'ok';
      let meter = '—';
      if (r.used_pct != null) {
        const fill = h('div', 'mt-bar-fill ' + (r.used_pct > 1 ? 'lv-bad' : 'lv-ok'));
        fill.style.width = Math.min(100, r.used_pct * 100) + '%';
        meter = h('div', 'mt-meter', h('span', null, val('used_pct', 'pct0')), h('div', 'mt-bar', fill));
      }
      const diff = r.diff == null ? '—' : h('span', null, r.diff < 0 ? 'vượt ' : 'còn ', MT.mark(MT.fmt(Math.abs(r.diff), 'vnd'), 'roas_cost', 'diff', i));
      const tr = h('tr', null);
      tr.setAttribute('data-key', enc(r.table) + ',' + enc(r.name));
      tr.append(
        td(null, h('div', null, r.name), h('div', 'mt-cell-chip', MT.chip(r.status, 'roas_cost', i, tone))),
        cell('GMV thực', null, val('gmv', 'vnd')), cell('Được chi', null, val('allowed', 'vnd')),
        cell('Đã chi', null, val('used', 'vnd')), cell('Mức đã dùng', null, meter),
        cell('Còn / vượt', r.diff < 0 ? 'is-over' : null, diff),
        cell('ROAS thực / mục tiêu', null, h('span', null, val('roas', 'roas'), ' / ', val('roas_target', 'roas'))));
      return tr;
    }));
  });

  dash.draw('alerts', (el) => {
    const shop = MT.shop();
    const pace = dash.data('pace'), sess = dash.data('sess_sum'), kpi = dash.data('kpi');
    if (!MT.ready(el, [pace, kpi].some((x) => x.status === 'loading') ? 'loading' : pace.status === 'ok' && kpi.status === 'ok' ? 'ok' : 'error', true)) return;
    const shops = shop === 'all' ? ['nu', 'nam', 'shp'] : [shop];
    const pre = (id) => (shop === 'all' ? h('span', 'mt-tag mt-shop-' + id, NAMES[id]) : '');
    const items = [];
    // Chưa cập nhật = shop chưa có GMV thực đạt, hoặc dòng đó còn chờ nhập số: xếp xuống cuối
    const noData = (id) => !((kpi.data.find((r) => r.key === id + ':gmv_total') || {}).actual > 0);
    const add = (tone, id, waiting, ...parts) => items.push({tone, pending: waiting || noData(id), parts: [pre(id), ...parts]});
    // metrics behind / ahead of pace (per shop)
    const pr = pace.data.map((r, i) => ({r, i})).filter((x) => shops.includes(x.r.scope));
    const lag = pr.filter((x) => x.r.vs_expected <= -0.2).sort((a, b) => a.r.vs_expected - b.r.vs_expected);
    const has = (x) => x.r.actual > 0 && !noData(x.r.scope);
    lag.filter(has).slice(0, 3).concat(lag.filter((x) => !has(x)).slice(0, 3)).forEach(({r, i}) => {
      add('bad', r.scope, !(r.actual > 0), (LABELS[r.metric] || r.metric) + ' mới đạt ', MT.b(MT.val(r.actual, r.metric), 'pace', 'actual', i),
        ' so với kỳ vọng ', MT.b(MT.val(r.expected, r.metric), 'pace', 'expected', i), ' (', MT.b(MT.fmt(r.vs_expected, 'spct'), 'pace', 'vs_expected', i), ').');
    });
    const best = pr.filter((x) => x.r.vs_expected >= 0.05).sort((a, b) => b.r.vs_expected - a.r.vs_expected)[0];
    if (best) add('ok', best.r.scope, false, (LABELS[best.r.metric] || best.r.metric) + ' đang nhanh hơn kỳ vọng ',
      MT.b(MT.fmt(best.r.vs_expected, 'spct'), 'pace', 'vs_expected', best.i), ' (', MT.b(MT.val(best.r.actual, best.r.metric), 'pace', 'actual', best.i), ').');
    // live sessions
    if (sess.status === 'ok') sess.data.forEach((r, i) => {
      if (!shops.includes(r.shop_id)) return;
      if (r.no_result > 0) add('warn', r.shop_id, true, MT.b(MT.fmt(r.no_result, 'int'), 'sess_sum', 'no_result', i), ' phiên Live đã qua ngày nhưng GMV vẫn bằng 0: cần nhập kết quả phiên.');
      if (r.sessions > 0 && r.shortfall > 0) add('warn', r.shop_id, false, 'Plan phiên Live còn thiếu ', MT.b(MT.fmt(r.shortfall, 'vnd'), 'sess_sum', 'shortfall', i),
        ' so với target Live ', MT.b(MT.fmt(r.live_target, 'vnd'), 'sess_sum', 'live_target', i), '.');
      if (!r.sessions && r.live_target > 0) add('warn', r.shop_id, true, 'Có target Live ', MT.b(MT.fmt(r.live_target, 'vnd'), 'sess_sum', 'live_target', i), ' nhưng chưa có phiên nào trong plan.');
      if (r.no_date > 0) add('warn', r.shop_id, true, MT.b(MT.fmt(r.no_date, 'int'), 'sess_sum', 'no_date', i), ' phiên chưa có ngày live.');
    });
    // budgets at risk and slowest PIC
    shops.forEach((id) => {
      const dd = dash.data(id);
      if (dd.status !== 'ok') return;
      dd.data.forEach((r, i) => {
        if (r.table === 'cost' && /nguy cơ vượt/i.test(r.status || '')) {
          add('bad', id, false, r.name + ' đã dùng ', MT.b(MT.fmt(r.used, 'vnd'), id, 'used', i), ' / ', MT.b(MT.fmt(r.budget, 'vnd'), id, 'budget', i),
            ', run rate cuối tháng ', MT.b(MT.fmt(r.run_rate, 'vnd'), id, 'run_rate', i), ' (vượt ngân sách).');
        }
      });
      const pics = dd.data.map((r, i) => ({r, i})).filter((x) => x.r.table === 'pic' && x.r.video_target > 0 && MT.tone(x.r.status) === 'bad')
        .sort((a, b) => a.r.video_pct - b.r.video_pct);
      if (pics[0]) {
        const {r, i} = pics[0];
        add('warn', id, !(r.video_actual > 0), 'PIC ' + r.name + ' mới đạt ', MT.b(MT.fmt(r.video_pct, 'pct'), id, 'video_pct', i), ' video (',
          MT.mark(MT.fmt(r.video_actual, 'int'), id, 'video_actual', i), '/', MT.mark(MT.fmt(r.video_target, 'int'), id, 'video_target', i), ').');
      }
    });
    const order = {bad: 0, warn: 1, ok: 2};
    items.sort((a, b) => order[a.tone] - order[b.tone]);
    if (!items.length) { el.replaceChildren(h('li', 'mt-empty', 'Không có gì cần chú ý.')); return; }
    const li = (it) => h('li', 't-' + it.tone + (it.pending ? ' is-pending' : ''),
      h('span', 'mt-dot', it.tone === 'ok' ? '↑' : '!'), h('span', null, ...it.parts));
    const done = items.filter((it) => !it.pending).slice(0, 10), waiting = items.filter((it) => it.pending).slice(0, 8);
    el.replaceChildren(...done.map(li), ...(waiting.length ? [h('li', 'mt-alert-sep', 'Chưa cập nhật số'), ...waiting.map(li)] : []));
  });
})();
