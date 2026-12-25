// Shopee: vẽ view theo bố cục tab "Shopee" và khối Shopee của tab Aff Target Planing. Biểu đồ tròn và vòng % dùng chung cho Shop Nam.
(function () {
  const MT = window.MT;
  const h = MT.h;
  const enc = (v) => String(v).replace(/%/g, '%25').replace(/&/g, '%26').replace(/=/g, '%3D').replace(/,/g, '%2C');
  const td = (cls, ...kids) => h('td', cls, ...kids);
  const full = new Intl.NumberFormat('vi-VN', {maximumFractionDigits: 0});
  const vnd = (v) => MT.fmt(v, 'vnd');
  const isTotal = (name) => /^Tổng/i.test(name);
  const weekName = (name) => String(name).replace(/^Week\s*/i, 'Tuần ');

  // ô tiền: hiện số gọn, rê chuột thấy số đầy đủ
  const money = (v, cls) => {
    const c = td(cls, v == null ? '—' : vnd(v));
    if (v != null) c.title = full.format(v) + ' ₫';
    return c;
  };
  const gap = (v) => {
    const c = money(v, v < 0 ? 'mt-shp-neg' : null);
    if (v > 0) c.textContent = '+' + vnd(v);
    return c;
  };
  const pctDot = (pct) => (pct == null ? td('mt-col-pct', '—')
    : td('mt-col-pct', h('span', 'mt-lv-dot ' + MT.level(pct), ''), MT.fmt(pct, 'pct')));
  const chip = (status, src, i) => td(null, status ? MT.chip(status, src, i) : '—');

  const pick = (id, table) => dash.data(id).data.map((r, i) => ({r, i})).filter((x) => x.r.table === table);
  const message = (el, cols, text) => {
    const c = td('mt-empty', text);
    c.colSpan = cols;
    el.replaceChildren(h('tr', null, c));
  };
  // thân bảng: một dòng cho mỗi dòng dữ liệu của `table`
  const body = (name, id, table, cols, empty, cells, order) => dash.draw(name, (el) => {
    const d = dash.data(id);
    if (d.status === 'loading') { el.replaceChildren(); return; }
    if (d.status !== 'ok') { message(el, cols, d.status === 'error' ? 'Không tải được phần này từ Google Sheet.' : '—'); return; }
    const rows = pick(id, table);
    if (!rows.length) { message(el, cols, empty); return; }
    if (order) rows.sort(order);
    el.replaceChildren(...rows.map(({r, i}) => {
      const tr = h('tr', isTotal(r.name) ? 'is-total' : null);
      tr.setAttribute('data-key', enc(r.table) + ',' + enc(r.name));
      tr.append(...cells(r, i));
      return tr;
    }));
  });

  // ---------- đầu trang ----------
  dash.draw('shp_info', (el) => {
    const d = dash.data('shp');
    if (!MT.ready(el, d.status)) return;
    const i = d.data.findIndex((r) => r.table === 'sp_info');
    const r = i >= 0 ? d.data[i] : null;
    const k = el.dataset.k;
    if (!r || r[k] == null) { el.replaceChildren('—'); return; }
    el.replaceChildren(MT.mark(k === 'pct' ? MT.fmt(r.pct, 'pct') : r[k], 'shp', k, i));
  });

  dash.draw('shp_roas_tile', (el) => {
    const d = dash.data('shp');
    if (!MT.ready(el, d.status)) return;
    const k = el.dataset.k;
    const x = pick('shp', 'sp_roas').find(({r}) => isTotal(r.name));
    if (!x || x.r[k] == null) { el.replaceChildren(k === 'status' ? '' : '—'); return; }
    if (k === 'status') { el.replaceChildren(MT.chip(x.r.status, 'shp', x.i)); return; }
    el.replaceChildren(MT.mark(MT.fmt(x.r[k], k === 'cost' ? 'vnd' : 'roas'), 'shp', k, x.i));
  });

  // ---------- tổng theo kênh: biểu đồ tròn ----------
  const CHANNEL_CLASS = {Video: 'mt-shp-c-video', Live: 'mt-shp-c-live', Social: 'mt-shp-c-social'};
  const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // ấn ra ngoài thì thu mọi phần đang phóng to và đóng ghi chú
  const closers = new Map();
  const closeAll = () => closers.forEach((list) => list.forEach((close) => close()));
  document.addEventListener('click', closeAll);
  const clickable = (box, label) => {
    box.tabIndex = 0;
    box.setAttribute('role', 'button');
    box.setAttribute('aria-label', label);
    box.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); box.click(); } else if (ev.key === 'Escape') closeAll();
    });
  };

  // tỷ trọng GMV thực đạt giữa các kênh: ấn miếng nào miếng đó phóng to
  const drawShare = (el, src, rows, title) => {
    const parts = rows.filter(({r}) => !isTotal(r.name) && r.actual > 0);
    const sum = d3.sum(parts, ({r}) => r.actual);
    if (!sum) { el.replaceChildren(MT.empty('Chưa có GMV thực đạt theo kênh.')); return; }
    const size = 200, R = size / 2 - 7;
    const arcs = d3.pie().sort(null).value(({r}) => r.actual)(parts);
    const slice = d3.arc().innerRadius(R * 0.56).outerRadius(R).cornerRadius(3);
    const svg = d3.create('svg').attr('viewBox', `0 0 ${size} ${size}`).attr('class', 'mt-shp-pie-svg').attr('role', 'img')
      .attr('aria-label', 'Tỷ trọng GMV ' + title + ': ' + parts.map(({r}) => r.name + ' ' + MT.fmt(r.actual / sum, 'pct')).join(', '));
    const g = svg.append('g').attr('transform', `translate(${size / 2},${size / 2})`);
    const tip = h('div', 'mt-tip');
    tip.hidden = true;
    let current = null, pinned = false;
    const paths = [];
    const show = (k) => {
      current = k;
      paths.forEach((path, j) => path.classed('is-popped', j === k).classed('is-dim', k != null && j !== k));
      if (k == null) { tip.hidden = true; return; }
      const {r} = arcs[k].data;
      const line = (x, y) => h('div', null, h('span', null, x), h('span', null, y));
      tip.replaceChildren(h('b', null, r.name + ': ' + vnd(r.actual)), line('Tỷ trọng', MT.fmt(r.actual / sum, 'pct')), line('NMV', vnd(r.nmv)));
      tip.hidden = false;
    };
    closers.set(el, [() => { pinned = false; show(null); }]);
    const labels = [];
    arcs.forEach((a, k) => {
      const {r, i} = a.data;
      const path = g.append('path').attr('class', 'mt-shp-slice ' + (CHANNEL_CLASS[r.name] || '')).attr('d', slice(a))
        .attr('data-source', src).attr('data-field', 'actual').attr('data-row', i);
      paths.push(path);
      path.on('pointerenter', (ev) => { if (ev.pointerType === 'mouse' && !pinned) show(k); })
        .on('click', (ev) => {
          ev.stopPropagation();
          const same = pinned && current === k;
          closeAll();
          if (!same) { pinned = true; show(k); }
        });
      const node = path.node();
      node.tabIndex = 0;
      node.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); node.dispatchEvent(new MouseEvent('click', {bubbles: true})); } else if (ev.key === 'Escape') closeAll();
      });
      if (a.endAngle - a.startAngle > 0.45) labels.push({c: slice.centroid(a), text: MT.fmt(r.actual / sum, 'pct0')});
    });
    labels.forEach((l) => g.append('text').attr('class', 'mt-shp-slice-pct').attr('text-anchor', 'middle').attr('dy', '0.35em').attr('x', l.c[0]).attr('y', l.c[1]).text(l.text));
    const total = rows.find(({r}) => isTotal(r.name));
    g.append('text').attr('class', 'mt-shp-pie-total').attr('text-anchor', 'middle').attr('dy', '-0.1em').text(vnd(total ? total.r.actual : sum));
    g.append('text').attr('class', 'mt-shp-pie-sub').attr('text-anchor', 'middle').attr('dy', '1.5em').text('tổng GMV');
    svg.on('pointerleave', (ev) => { if (ev.pointerType === 'mouse' && !pinned) show(null); });
    const legend = h('div', 'mt-shp-pie-legend', ...parts.map(({r, i}) => h('div', null,
      h('i', CHANNEL_CLASS[r.name] || ''), h('span', null, r.name), h('b', null, MT.mark(vnd(r.actual), src, 'actual', i)), h('small', null, MT.fmt(r.actual / sum, 'pct')))));
    el.replaceChildren(h('div', 'mt-shp-pie-box', svg.node(), tip), legend);
  };
  dash.draw('shp_share', (el) => {
    const d = dash.data('shp');
    if (!MT.ready(el, d.status, true)) return;
    drawShare(el, 'shp', pick('shp', 'sp_channel'), 'Shopee');
  });
  dash.draw('pfm_share', (el) => {
    const shop = MT.shop();
    if (shop !== 'nu' && shop !== 'nam') return;
    const d = dash.data('pfm_channel');
    if (!MT.ready(el, d.status, true)) return;
    drawShare(el, 'pfm_channel', pick('pfm_channel', shop).filter(({r}) => r.unit === 'VND'), shop === 'nam' ? 'Shop Nam' : 'Shop Nữ');
  });

  // vòng % đạt target từng kênh: ấn vào màu nào thì phần đó phóng to kèm ghi chú, ấn vào số % ở giữa để xem đủ
  const drawRings = (el, src, rows, time, empty) => {
    const size = 132, R = size / 2 - 4, W = 12;
    const ring = d3.arc().innerRadius(R - W).outerRadius(R).cornerRadius(W / 2);
    const turn = (v) => 2 * Math.PI * Math.max(0, Math.min(v, 1));
    if (!rows.length) { el.replaceChildren(MT.empty(empty)); return; }
    const list = [];
    closers.set(el, list);
    el.replaceChildren(...rows.map(({r, i}) => {
      // dòng số lượng (video, KOC, phiên) không có NMV và hiện số nguyên
      const count = r.unit === 'int', f = count ? 'int' : 'vnd';
      const val = (v) => MT.fmt(v, f);
      const svg = d3.create('svg').attr('viewBox', `0 0 ${size} ${size}`).attr('class', 'mt-ring-chart').attr('role', 'img')
        .attr('aria-label', r.name + ': đạt ' + MT.fmt(r.pct, 'pct') + ' target' + (count ? '' : ', NMV ' + MT.fmt(r.nmv_pct, 'pct')) + ', run rate ' + MT.fmt(r.run_rate_pct, 'pct0'));
      const g = svg.append('g').attr('transform', `translate(${size / 2},${size / 2})`);
      const mark = (sel, field) => sel.attr('data-source', src).attr('data-field', field).attr('data-row', i);
      g.append('path').attr('class', 'mt-ring-track').attr('d', ring({startAngle: 0, endAngle: 2 * Math.PI}));
      if (r.run_rate_pct > 0) mark(g.append('path').attr('class', 'mt-shp-ring-run').attr('d', ring({startAngle: 0, endAngle: turn(r.run_rate_pct)})), 'run_rate_pct');
      if (r.pct > 0) {
        const fill = mark(g.append('path').attr('class', 'mt-ring-fill ' + MT.level(r.pct)).attr('d', ring({startAngle: 0, endAngle: turn(r.pct)})), 'pct');
        fill.node().mtArc = (t) => ring({startAngle: 0, endAngle: turn(r.pct) * t});
      }
      if (r.nmv_pct > 0) {
        const nmv = mark(g.append('path').attr('class', 'mt-ring-fill mt-shp-ring-nmv').attr('d', ring({startAngle: 0, endAngle: turn(r.nmv_pct)})), 'nmv_pct');
        nmv.node().mtArc = (t) => ring({startAngle: 0, endAngle: turn(r.nmv_pct) * t});
      }
      if (time != null) {
        const a = turn(time);
        g.append('line').attr('class', 'mt-ring-mark')
          .attr('x1', Math.sin(a) * (R - W - 3)).attr('y1', -Math.cos(a) * (R - W - 3)).attr('x2', Math.sin(a) * (R + 3)).attr('y2', -Math.cos(a) * (R + 3));
      }
      mark(g.append('text').attr('class', 'mt-ring-pct').attr('text-anchor', 'middle').attr('dy', '0.35em').text(MT.fmt(r.pct, 'pct0')), 'pct');
      const pop = g.append('path').attr('class', 'mt-shp-pop').style('display', 'none');

      const num = (field, fmt) => MT.mark(MT.fmt(r[field], fmt), src, field, i);
      // mỗi màu trên vòng là một phần: từ đâu đến đâu và ghi chú riêng
      const parts = {
        gmv: {from: 0, to: r.pct, cls: MT.level(r.pct), title: () => [count ? 'Thực đạt: ' : 'GMV: ', num('actual', f)], sub: () => [num('pct', 'pct0'), ' target ', num('target', f)]},
        nmv: {from: 0, to: r.nmv_pct, cls: 'is-nmv', title: () => ['NMV: ', num('nmv', 'vnd')], sub: () => [num('nmv_pct', 'pct0'), ' target · chưa thành NMV ', num('nmv_gap', 'vnd')]},
        run: {from: 0, to: r.run_rate_pct, cls: 'is-run', title: () => ['Run rate: ', num('run_rate', f)], sub: () => ['Dự báo cuối tháng ', num('run_rate_pct', 'pct0'), ' target']},
        gap: {from: r.pct, to: 1, cls: 'is-gap', title: () => ['Còn thiếu: ', MT.mark(val(Math.max(0, -(r.gap || 0))), src, 'gap', i)], sub: () => [count ? 'Target ' : 'GMV target ', num('target', f)]},
      };
      const line = (swatch, label, ...value) => h('div', null, h('span', null, swatch ? h('i', 'mt-shp-sw ' + swatch) : null, label), h('span', null, ...value));
      const full = () => [h('b', null, r.name),
        line(MT.level(r.pct), count ? 'Thực đạt' : 'GMV thực đạt', num('actual', f), ' (', num('pct', 'pct0'), ')'),
        ...(count ? [] : [line('is-nmv', 'NMV', num('nmv', 'vnd'), ' (', num('nmv_pct', 'pct0'), ')'),
          line(null, 'GMV chưa thành NMV', num('nmv_gap', 'vnd'), ' (', num('nmv_gap_pct', 'pct0'), ')')]),
        line(null, count ? 'Target' : 'GMV target', num('target', f)),
        line('is-run', 'Run rate', num('run_rate', f), ' (', num('run_rate_pct', 'pct0'), ')'),
        line('is-time', 'Thời gian đã qua', time == null ? '—' : MT.fmt(time, 'pct'))];

      const tip = h('div', 'mt-tip mt-shp-ringtip');
      tip.hidden = true;
      let current = null, pinned = false, frame = 0;
      const grow = (p) => {
        const start = performance.now();
        const step = (now) => {
          const t = still() ? 1 : Math.min(1, Math.max(0, (now - start) / 240));
          const e = 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
          pop.attr('d', d3.arc().innerRadius(R - W - 3 * e).outerRadius(R + 8 * e).cornerRadius(5)({startAngle: turn(p.from), endAngle: turn(p.to)}));
          if (t < 1) frame = requestAnimationFrame(step);
        };
        step(start);
      };
      const show = (key) => {
        if (key === current) return;
        current = key;
        cancelAnimationFrame(frame);
        const p = parts[key];
        pop.style('display', p ? null : 'none').attr('class', 'mt-shp-pop' + (p ? ' ' + p.cls : ''));
        svg.classed('is-popped', !!p);
        if (!key) { tip.hidden = true; return; }
        if (p) {
          tip.replaceChildren(h('b', null, h('i', 'mt-shp-sw ' + p.cls), ...p.title()), h('small', null, ...p.sub()));
          grow(p);
        } else tip.replaceChildren(...full());
        tip.hidden = false;
      };
      // phần nào đang nằm dưới con trỏ: tính theo góc và khoảng cách tới tâm
      const partAt = (ev) => {
        const b = svg.node().getBoundingClientRect();
        const k = size / b.width;
        const x = (ev.clientX - b.left) * k - size / 2, y = (ev.clientY - b.top) * k - size / 2;
        const far = Math.hypot(x, y);
        if (far < R - W - 5) return 'all';
        if (far > R + 10) return null;
        let f = Math.atan2(x, -y) / (2 * Math.PI);
        if (f < 0) f += 1;
        const nmv = Math.min(r.nmv_pct || 0, 1), gmv = Math.min(r.pct || 0, 1), run = Math.min(r.run_rate_pct || 0, 1);
        // đoạn vàng nhạt có khi rất hẹp: nới vùng bấm cho dễ trúng
        const room = Math.max(0, 0.09 - (gmv - nmv)) / 2;
        if (gmv > 0 && f >= nmv - room && f <= gmv + room) return 'gmv';
        if (f < nmv) return 'nmv';
        if (f <= gmv) return 'gmv';
        if (f <= run) return 'run';
        return gmv < 1 ? 'gap' : 'gmv';
      };
      list.push(() => { pinned = false; show(null); });
      const box = h('div', 'mt-ring-svg mt-shp-ringbtn', svg.node());
      clickable(box, r.name + ': xem ghi chú');
      box.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse' && !pinned) show(partAt(ev)); });
      box.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse' && !pinned) show(null); });
      box.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const key = ev.detail === 0 ? 'all' : partAt(ev); // ấn bằng bàn phím: hiện đủ
        const same = pinned && current === key;
        closeAll();
        if (!same && key) { pinned = true; show(key); tip.scrollIntoView({block: 'nearest', behavior: still() ? 'auto' : 'smooth'}); }
      });
      const stat = (label, ...value) => h('div', null, h('span', null, label), h('b', null, ...value));
      return h('div', 'mt-ring mt-shp-ring' + (isTotal(r.name) ? ' is-total' : ''),
        h('div', 'mt-ring-name', r.name),
        h('div', 'mt-shp-ringwrap', box, tip),
        h('div', 'mt-ring-val', MT.mark(val(r.actual), src, 'actual', i), ' / ', MT.mark(val(r.target), src, 'target', i)),
        h('div', 'mt-ring-chip', MT.chip(r.status, src, i)),
        h('div', 'mt-shp-stats',
          stat('GAP', MT.mark((r.gap > 0 ? '+' : '') + val(r.gap), src, 'gap', i)),
          stat('Run rate', MT.mark(val(r.run_rate), src, 'run_rate', i), ' (', MT.mark(MT.fmt(r.run_rate_pct, 'pct0'), src, 'run_rate_pct', i), ')')));
    }));
  };
  dash.draw('shp_rings', (el) => {
    const d = dash.data('shp');
    if (!MT.ready(el, d.status, true)) return;
    const info = d.data.find((x) => x.table === 'sp_info');
    drawRings(el, 'shp', pick('shp', 'sp_channel'), info ? info.pct : null, 'Tab Shopee chưa có bảng tổng theo kênh.');
  });
  // vòng nào được hiện trên thẻ, theo đúng thứ tự từ trái sang (biểu đồ tròn vẫn lấy tổng GMV)
  const PFM_NAMES = ['Video', 'Live', 'Số video', 'Số KOC'];
  dash.draw('pfm_rings', (el) => {
    const shop = MT.shop();
    if (shop !== 'nu' && shop !== 'nam') return;
    const d = dash.data('pfm_channel');
    if (!MT.ready(el, d.status, true)) return;
    const found = pick('pfm_channel', shop);
    const rows = PFM_NAMES.map((n) => found.find(({r}) => r.name === n)).filter(Boolean);
    drawRings(el, 'pfm_channel', rows, rows.length ? rows[0].r.time : null, 'Chưa có target cho phần này.');
    const none = PFM_NAMES.filter((n) => !rows.some(({r}) => r.name === n));
    if (rows.length && none.length) el.append(h('p', 'mt-note', 'Chưa có target: ' + none.join(', ') + '.'));
  });

  // ---------- theo tuần ----------
  dash.draw('shp_week_chart', (el) => {
    const d = dash.data('shp');
    if (!MT.ready(el, d.status, true)) return;
    const items = pick('shp', 'sp_week').filter(({r}) => !isTotal(r.name));
    if (!items.length) { el.replaceChildren(MT.empty('Tab Shopee chưa có bảng theo tuần.')); return; }
    const W = Math.max(260, el.clientWidth || 320), H = 240, top = 40, bottom = 40;
    const x = d3.scaleBand().domain(items.map((_, k) => k)).range([0, W]).paddingInner(0.28).paddingOuter(0.06);
    const max = d3.max(items, ({r}) => Math.max(r.target || 0, r.actual || 0, r.nmv || 0)) || 1;
    const y = d3.scaleLinear().domain([0, max]).range([H - bottom, top]);
    const bw = x.bandwidth(), w = Math.max(6, Math.min(44, bw * 0.4));
    const column = (left, width, value, r) => {
      const hh = y(0) - y(value || 0);
      if (!(hh > 0)) return '';
      const rr = Math.min(r, width / 2, hh), t = y(0) - hh;
      return `M${left},${y(0)}V${t + rr}Q${left},${t} ${left + rr},${t}H${left + width - rr}Q${left + width},${t} ${left + width},${t + rr}V${y(0)}Z`;
    };
    const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('width', W).attr('height', H)
      .attr('role', 'img').attr('aria-label', 'Shopee theo tuần: GMV thực đạt và NMV so với target tuần');
    const tip = h('div', 'mt-tip');
    tip.hidden = true;
    items.forEach(({r, i}, k) => {
      const left = x(k), mid = left + bw / 2, peak = y(Math.max(r.target || 0, r.actual || 0, r.nmv || 0));
      const g = svg.append('g');
      const mark = (sel, field) => sel.attr('data-source', 'shp').attr('data-field', field).attr('data-row', i);
      mark(g.append('path').attr('class', 'mt-c-track').attr('d', column(left, bw, r.target, 6)), 'target');
      mark(g.append('path').attr('class', 'mt-shp-gmv').attr('d', column(mid - w - 1, w, r.actual, 4)), 'actual');
      mark(g.append('path').attr('class', 'mt-shp-nmv').attr('d', column(mid + 1, w, r.nmv, 4)), 'nmv');
      mark(g.append('text').attr('class', 'mt-c-val').attr('text-anchor', 'middle').attr('x', mid).attr('y', peak - 18).text(vnd(r.actual)), 'actual');
      mark(g.append('text').attr('class', 'mt-c-pct').attr('text-anchor', 'middle').attr('x', mid).attr('y', peak - 6).text(MT.fmt(r.pct, 'pct0')), 'pct');
      const parts = weekName(r.name).match(/^(.*?)\s*\((.*)\)$/);
      g.append('text').attr('class', 'mt-c-x').attr('text-anchor', 'middle').attr('x', mid).attr('y', H - bottom + 15).text(parts ? parts[1] : weekName(r.name));
      if (parts) g.append('text').attr('class', 'mt-c-sub').attr('text-anchor', 'middle').attr('x', mid).attr('y', H - bottom + 29).text(parts[2]);
      const show = (ev) => {
        ev.stopPropagation();
        const line = (a, b) => h('div', null, h('span', null, a), h('span', null, b));
        tip.replaceChildren(h('b', null, weekName(r.name)), line('Target', vnd(r.target)), line('GMV thực đạt', vnd(r.actual)),
          line('NMV', vnd(r.nmv)), line('% GMV', MT.fmt(r.pct, 'pct')), line('Status', r.status || '—'));
        tip.hidden = false;
        const tw = tip.offsetWidth || 170, th = tip.offsetHeight || 100;
        tip.style.left = Math.max(0, Math.min(W - tw, mid - tw / 2)) + 'px';
        tip.style.top = Math.max(0, peak - th - 30) + 'px';
      };
      g.append('rect').attr('class', 'mt-c-hit').attr('x', left - 4).attr('width', bw + 8).attr('y', 0).attr('height', H)
        .on('pointerenter', show).on('click', show);
    });
    svg.append('line').attr('class', 'mt-c-base').attr('x1', 0).attr('x2', W).attr('y1', y(0) + 0.5).attr('y2', y(0) + 0.5);
    svg.on('pointerleave', () => { tip.hidden = true; }).on('click', () => { tip.hidden = true; });
    el.replaceChildren(svg.node(), tip);
  });

  body('shp_week_rows', 'shp', 'sp_week', 7, 'Tab Shopee chưa có bảng theo tuần.', (r, i) => [
    td(null, weekName(r.name)), money(r.target), money(r.actual), pctDot(r.pct), gap(r.gap), money(r.nmv), chip(r.status, 'shp', i)]);

  // ---------- 2. chi phí & ngân sách ----------
  body('shp_roas_rows', 'shp', 'sp_roas', 8, 'Tab Shopee chưa có bảng chi phí theo kênh.', (r, i) => [
    td(null, r.name), money(r.booking), money(r.commission), money(r.cost), td('mt-shp-strong', MT.fmt(r.roas, 'roas')),
    td(null, MT.fmt(r.roas_target, 'roas')), td(null, MT.fmt(r.cost_pct, 'pct')), chip(r.status, 'shp', i)]);

  body('shp_budget_rows', 'shp', 'sp_budget', 8, 'Tab Shopee chưa có bảng ngân sách.', (r, i) => {
    if (r.unit === '%') {
      return [td(null, r.name), td(null, MT.fmt(r.budget, 'pct')), td(null, MT.fmt(r.used, 'pct')), td(null, '—'), td(null, '—'), td(null, '—'), td(null, '—'), chip(r.status, 'shp', i)];
    }
    return [td(null, r.name), money(r.budget), money(r.used), td(null, MT.fmt(r.used_pct, 'pct')), money(r.run_rate),
      td(null, MT.fmt(r.run_rate_pct, 'pct')), money(r.remaining), chip(r.status, 'shp', i)];
  });

  // ---------- kết quả từng KOL ----------
  dash.draw('shp_kol_bars', (el) => {
    const d = dash.data('shp_kol');
    if (!MT.ready(el, d.status, true)) return;
    if (!d.data.length) { el.replaceChildren(MT.empty('Chưa có kết quả KOL Live trong tháng.')); return; }
    const max = d3.max(d.data, (r) => Math.max(r.gmv || 0, r.target || 0)) || 1;
    const width = (v) => Math.max(0, Math.min((v || 0) / max, 1)) * 100 + '%';
    el.replaceChildren(...d.data.map((r, i) => {
      const bar = (cls, field, v) => {
        const b = h('div', cls);
        b.style.width = width(v);
        b.setAttribute('data-source', 'shp_kol'); b.setAttribute('data-field', field); b.setAttribute('data-row', String(i));
        return b;
      };
      const track = h('div', 'mt-shp-track', bar('mt-bar-fill mt-shp-fill-gmv', 'gmv', r.gmv), bar('mt-bar-ghost mt-shp-fill-nmv', 'nmv', r.nmv));
      if (r.target) {
        const m = h('div', 'mt-bar-mark');
        m.style.left = width(r.target);
        m.title = 'GMV target ' + vnd(r.target);
        track.append(m);
      }
      const tags = [];
      if (r.cancel_rate != null && r.cancel_rate >= 0.5) {
        const c = h('span', 'mt-chip t-bad', 'Hủy ', MT.mark(MT.fmt(r.cancel_rate, 'pct0'), 'shp_kol', 'cancel_rate', i));
        tags.push(c);
      }
      const row = h('div', 'mt-shp-kol',
        h('div', 'mt-shp-kol-name', h('b', null, r.name), h('div', 'mt-shp-kol-sub', h('small', null, r.kol_id || ''), ...tags)),
        track,
        h('div', 'mt-shp-kol-val', h('b', null, MT.mark(vnd(r.gmv), 'shp_kol', 'gmv', i)),
          h('small', null, MT.mark(MT.fmt(r.pct, 'pct0'), 'shp_kol', 'pct', i), ' target ', MT.mark(vnd(r.target), 'shp_kol', 'target', i))));
      row.title = r.name + ' · GMV ' + full.format(r.gmv || 0) + ' ₫ · NMV ' + full.format(r.nmv || 0) + ' ₫';
      return row;
    }));
  });

  body('shp_tk_rows', 'shp_tk', 'kol', 9, 'Chưa có kết quả KOL Live trong tháng.', (r) => [
    td(null, r.name), td(null, r.kol_id || ''), money(r.gmv), money(r.nmv), td(r.cancel_rate >= 0.5 ? 'is-over' : null, MT.fmt(r.cancel_rate, 'pct')),
    money(r.booking), money(r.commission), money(r.cost), td(null, MT.fmt(r.roas, 'roas'))],
    (a, b) => isTotal(a.r.name) - isTotal(b.r.name) || (b.r.gmv || 0) - (a.r.gmv || 0));

  // bảng Target KOL Live, xếp theo GMV Real từ cao xuống; GMV Real ghép từ bảng kết quả theo ID KOL
  const kolResult = (r) => (dash.data('shp_tk').status === 'ok'
    ? pick('shp_tk', 'kol').find((k) => (isTotal(r.name) ? isTotal(k.r.name) : !!r.kol_id && k.r.kol_id === r.kol_id)) : null) || null;
  const gmvOf = (r) => kolResult(r)?.r.gmv ?? -1;
  body('shp_plan_rows', 'shp', 'sp_plan', 9, 'Tab Shopee chưa có target KOL Live.', (r) => {
    const total = isTotal(r.name);
    const x = kolResult(r);
    const gmv = x && x.r.gmv != null ? x.r.gmv : null;
    const real = td(null, gmv == null ? '' : MT.mark(vnd(gmv), 'shp_tk', 'gmv', x.i));
    if (gmv != null) real.title = full.format(gmv) + ' ₫';
    const pct = gmv != null && r.target ? gmv / r.target : null;
    const status = gmv == null ? 'Chưa có số' : pct == null ? null : pct >= 1 ? 'Hoàn thành' : 'Chưa đạt';
    const booking = total ? pick('shp', 'sp_plan').filter((p) => !isTotal(p.r.name)).reduce((n, p) => n + (p.r.booking || 0), 0) : r.booking;
    let deal = total ? '' : r.text || '—';
    if (!total && r.deallist_url) {
      deal = h('a', 'mt-link', 'Mở deal list ↗');
      deal.href = r.deallist_url; deal.target = '_blank'; deal.rel = 'noopener noreferrer';
    }
    return [td(null, r.name), td(null, total ? '' : r.kol_id || '—'), td(null, total ? '' : r.tier || '—'), money(r.target), td(null, deal),
      td(null, booking == null ? '' : vnd(booking)), real, td('mt-col-pct', pct == null ? '' : MT.fmt(pct, 'pct')), chip(status, null, -1)];
  }, (a, b) => isTotal(a.r.name) - isTotal(b.r.name) || gmvOf(b.r) - gmvOf(a.r));

  // ---------- đánh giá & nhận xét ----------
  body('shp_eval_rows', 'shp_tk', 'eval', 7, 'Chưa có bảng đánh giá chung.', (r, i) => [
    td(null, r.name), td(null, r.group || ''), td(null, r.goal || '—'), td(null, r.actual || '—'), pctDot(r.pct),
    chip(r.status, 'shp_tk', i), td('mt-shp-wrap', r.action || '')]);

  dash.draw('shp_conclusion', (el) => {
    const d = dash.data('shp_tk');
    if (!MT.ready(el, d.status)) return;
    const x = pick('shp_tk', 'conclusion')[0];
    el.replaceChildren(x ? MT.mark(x.r.name, 'shp_tk', 'name', x.i) : '—');
  });

  // mức độ của một câu nhận xét, đọc từ chính chữ trong sheet: đỏ = đang hụt / huỷ, vàng = cần để ý, xanh = ổn
  const noteTone = (text) => {
    const pct = /\((\d+(?:,\d+)?)%\)/.exec(text), time = /thời gian đã qua (\d+(?:,\d+)?)%/i.exec(text);
    const n = (m) => Number(m[1].replace(',', '.'));
    if (pct && time) return n(pct) < n(time) ? 'bad' : 'ok';
    if (/huỷ|hủy|còn thiếu|vượt (ngân sách|budget)/i.test(text)) return 'bad';
    if (/phụ thuộc|chưa |dưới mục tiêu|thấp hơn/i.test(text)) return 'warn';
    if (/tất cả .*trên mục tiêu|đạt mục tiêu|vượt (target|mục tiêu)/i.test(text)) return 'ok';
    if (/chi phí/i.test(text) && pct) return n(pct) <= 100 ? 'ok' : 'bad';
    return 'warn';
  };
  // tiền viết đủ (57.590.053) được rút gọn, rê chuột thấy số đủ; tiền, % và ROAS in đậm
  const noteParts = (text) => text.split(/(\d{1,3}(?:\.\d{3}){2,}|[+-]?\d+(?:,\d+)?%|\d+,\d+)/).map((part, k) => {
    if (k % 2 === 0) return part;
    if (!/^\d{1,3}(\.\d{3}){2,}$/.test(part)) return h('b', null, part);
    const v = Number(part.replace(/\./g, ''));
    const b = h('b', null, vnd(v));
    b.title = full.format(v) + ' ₫';
    return b;
  });

  dash.draw('shp_notes', (el) => {
    const d = dash.data('shp_tk');
    if (d.status === 'loading') { el.replaceChildren(); return; }
    if (d.status !== 'ok') { el.replaceChildren(h('li', 'mt-empty', 'Không tải được phần này từ Google Sheet.')); return; }
    const rows = pick('shp_tk', 'note');
    if (!rows.length) { el.replaceChildren(h('li', 'mt-empty', 'Sheet chưa có nhận xét.')); return; }
    const order = {bad: 0, warn: 1, ok: 2};
    el.replaceChildren(...rows.map(({r, i}) => ({r, i, tone: noteTone(r.name)})).sort((a, b) => order[a.tone] - order[b.tone]).map(({r, i, tone}) => {
      const text = h('span', null, ...noteParts(r.name));
      text.setAttribute('data-source', 'shp_tk'); text.setAttribute('data-field', 'name'); text.setAttribute('data-row', String(i));
      return h('li', 't-' + tone, h('span', 'mt-dot', tone === 'ok' ? '↑' : '!'), text);
    }));
  });
})();
