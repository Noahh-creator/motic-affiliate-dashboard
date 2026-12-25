// PFM KOC/KOL Actual tab: Top sản phẩm & Top KOC theo GMV PFM, đọc từ tab "PFM KOC/KOL" của file Aff Target Planing.
dash.loader('pfm_koc_kol', {description: 'Đọc 2 khối Old Video / New Video của tab PFM KOC/KOL: bảng "PFM GMV PRODUCT" (ID sản phẩm, Name Product, Model, Quality Video, Video PFM, GMV) và bảng "PFM GMV KOC" (STT, ID KOC, Quality Video, GMV) nằm cạnh nhau, sheet đã xếp sẵn Top 20 theo GMV giảm dần. Mỗi dòng sản phẩm hoặc KOC thành 1 dòng dữ liệu (kind = product / koc).', fn: ({answer}) => {
  const V = (answer && answer.values) || [];
  if (!V.length) throw new Error((answer && answer.error && (answer.error.message || answer.error)) || 'Google Sheets không trả về ô nào trong tab PFM KOC/KOL');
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
  const columns = ['kind', 'block', 'rank', 'id', 'name', 'model', 'quality_video', 'video_pfm', 'gmv', 'month', 'warn'];
  const rows = [];
  const add = (o) => rows.push(Object.fromEntries(columns.map((k) => [k, o[k] ?? null])));
  const warn = /^⚠/.test(txt(0, 1)) ? txt(0, 1) : '';
  let block = null, month = '', prank = 0;
  for (let r = 0; r < V.length; r++) {
    const a = txt(r, 0);
    if (a === 'Old Video' || a === 'New Video') { block = a === 'Old Video' ? 'old' : 'new'; prank = 0; continue; }
    if (!block) continue;
    if (/^Tháng\s/i.test(txt(r, 1))) { month = txt(r, 1); continue; }
    const pid = txt(r, 2), pname = txt(r, 3);
    if (pid || pname) {
      prank++;
      add({kind: 'product', block, rank: prank, id: pid || null, name: pname || null, model: txt(r, 4) || null,
        quality_video: num(txt(r, 5)), video_pfm: num(txt(r, 6)), gmv: num(txt(r, 7)), month, warn});
    }
    const kocId = txt(r, 10);
    if (kocId) {
      add({kind: 'koc', block, rank: num(txt(r, 9)), id: kocId, name: null, model: null,
        quality_video: num(txt(r, 11)), video_pfm: null, gmv: num(txt(r, 12)), month, warn});
    }
  }
  if (!rows.length) throw new Error('Không đọc được dòng nào trong tab PFM KOC/KOL — có thể cấu trúc sheet đã đổi (tên khối, tên cột).');
  return {columns, rows};
}});

dash.calc('pfm_summary', {inputs: ['pfm_koc_kol'], title: 'Tổng hợp PFM KOC/KOL theo khối', description: 'Mỗi khối (Old Video / New Video): tổng GMV sản phẩm, tổng Video chất lượng / Video PFM và tỷ lệ PFM, số KOC Top 20 và tổng GMV của họ, % GMV KOC Top 20 so với GMV sản phẩm, và KOC dẫn đầu cùng % đóng góp của KOC đó trong GMV Top 20 KOC.', fn: (rows) => {
  const out = ['old', 'new'].map((block) => {
    const products = rows.filter((r) => r.kind === 'product' && r.block === block);
    const kocs = rows.filter((r) => r.kind === 'koc' && r.block === block).slice().sort((a, b) => (b.gmv || 0) - (a.gmv || 0));
    const sum = (arr, k) => arr.reduce((s, r) => s + (r[k] || 0), 0);
    const product_gmv = sum(products, 'gmv'), quality_video_total = sum(products, 'quality_video'), video_pfm_total = sum(products, 'video_pfm');
    const koc_gmv = sum(kocs, 'gmv'), top = kocs[0];
    const base = products[0] || kocs[0] || {};
    return {block, month: base.month || '', warn: base.warn || '',
      product_count: products.length, product_gmv,
      quality_video_total, video_pfm_total, pfm_rate: quality_video_total ? video_pfm_total / quality_video_total : null,
      koc_count: kocs.length, koc_gmv, koc_share_of_product: product_gmv ? koc_gmv / product_gmv : null,
      top_koc_id: top ? top.id : null, top_koc_gmv: top ? top.gmv : null, top_koc_share: top && koc_gmv ? top.gmv / koc_gmv : null};
  });
  return out;
}});

dash.loader('pfm_koc_kol_nam', {description: 'Đọc 2 khối Old Video / New Video của tab PFM KOC/KOL Nam: bảng "PFM GMV PRODUCT" (ID sản phẩm, Name Product, Model, Quality Video, Video PFM, GMV) và bảng "PFM GMV KOC" (STT, ID KOC, Quality Video, GMV) nằm cạnh nhau, sheet đã xếp sẵn Top 20 theo GMV giảm dần. Mỗi dòng sản phẩm hoặc KOC thành 1 dòng dữ liệu (kind = product / koc).', fn: ({answer}) => {
  const V = (answer && answer.values) || [];
  if (!V.length) throw new Error((answer && answer.error && (answer.error.message || answer.error)) || 'Google Sheets không trả về ô nào trong tab PFM KOC/KOL Nam');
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
  const columns = ['kind', 'block', 'rank', 'id', 'name', 'model', 'quality_video', 'video_pfm', 'gmv', 'month', 'warn'];
  const rows = [];
  const add = (o) => rows.push(Object.fromEntries(columns.map((k) => [k, o[k] ?? null])));
  const warn = /^⚠/.test(txt(0, 1)) ? txt(0, 1) : '';
  let block = null, month = '', prank = 0;
  for (let r = 0; r < V.length; r++) {
    const a = txt(r, 0);
    if (a === 'Old Video' || a === 'New Video') { block = a === 'Old Video' ? 'old' : 'new'; prank = 0; continue; }
    if (!block) continue;
    if (/^Tháng\s/i.test(txt(r, 1))) { month = txt(r, 1); continue; }
    const pid = txt(r, 2), pname = txt(r, 3);
    if (pid || pname) {
      prank++;
      add({kind: 'product', block, rank: prank, id: pid || null, name: pname || null, model: txt(r, 4) || null,
        quality_video: num(txt(r, 5)), video_pfm: num(txt(r, 6)), gmv: num(txt(r, 7)), month, warn});
    }
    const kocId = txt(r, 10);
    if (kocId) {
      add({kind: 'koc', block, rank: num(txt(r, 9)), id: kocId, name: null, model: null,
        quality_video: num(txt(r, 11)), video_pfm: null, gmv: num(txt(r, 12)), month, warn});
    }
  }
  if (!rows.length) throw new Error('Không đọc được dòng nào trong tab PFM KOC/KOL Nam — có thể cấu trúc sheet đã đổi (tên khối, tên cột).');
  return {columns, rows};
}});

dash.calc('pfm_summary_nam', {inputs: ['pfm_koc_kol_nam'], title: 'Tổng hợp PFM KOC/KOL theo khối · Shop Nam', description: 'Mỗi khối (Old Video / New Video): tổng GMV sản phẩm, tổng Video chất lượng / Video PFM và tỷ lệ PFM, số KOC Top 20 và tổng GMV của họ, % GMV KOC Top 20 so với GMV sản phẩm, và KOC dẫn đầu cùng % đóng góp của KOC đó trong GMV Top 20 KOC.', fn: (rows) => {
  const out = ['old', 'new'].map((block) => {
    const products = rows.filter((r) => r.kind === 'product' && r.block === block);
    const kocs = rows.filter((r) => r.kind === 'koc' && r.block === block).slice().sort((a, b) => (b.gmv || 0) - (a.gmv || 0));
    const sum = (arr, k) => arr.reduce((s, r) => s + (r[k] || 0), 0);
    const product_gmv = sum(products, 'gmv'), quality_video_total = sum(products, 'quality_video'), video_pfm_total = sum(products, 'video_pfm');
    const koc_gmv = sum(kocs, 'gmv'), top = kocs[0];
    const base = products[0] || kocs[0] || {};
    return {block, month: base.month || '', warn: base.warn || '',
      product_count: products.length, product_gmv,
      quality_video_total, video_pfm_total, pfm_rate: quality_video_total ? video_pfm_total / quality_video_total : null,
      koc_count: kocs.length, koc_gmv, koc_share_of_product: product_gmv ? koc_gmv / product_gmv : null,
      top_koc_id: top ? top.id : null, top_koc_gmv: top ? top.gmv : null, top_koc_share: top && koc_gmv ? top.gmv / koc_gmv : null};
  });
  return out;
}});

(function () {
  const PFM = (window.PFM = window.PFM || {});
  PFM.block = PFM.block || 'old';
  PFM.shop = PFM.shop || 'nu';
  const SRC = () => (PFM.shop === 'nam' ? 'pfm_koc_kol_nam' : 'pfm_koc_kol');
  const SUM = () => (PFM.shop === 'nam' ? 'pfm_summary_nam' : 'pfm_summary');
  const h = MT.h, td = (cls, ...k) => h('td', cls, ...k);

  const summaryRow = () => {
    const d = dash.data(SUM());
    if (d.status !== 'ok') return {status: d.status, r: null, i: -1};
    const i = d.data.findIndex((r) => r.block === PFM.block);
    return {status: 'ok', r: i >= 0 ? d.data[i] : null, i};
  };

  dash.draw('pfm_month', (el) => {
    const {r, i} = summaryRow();
    el.replaceChildren(r && r.month ? MT.mark(r.month, SUM(), 'month', i) : '');
  });
  dash.draw('pfm_block_label', (el) => { el.textContent = PFM.block === 'old' ? 'Old Video' : 'New Video'; });
  // Not wired through dash.draw: this element starts hidden in the HTML, and the framework skips
  // drawing elements that are already hidden — same reason Runrate's own warning banner (data-rr-when)
  // is toggled by direct DOM writes from RR.flags() instead of a data-draw id.
  const applyWarn = () => {
    const {r} = summaryRow();
    document.querySelectorAll('[data-pfm-warn]').forEach((el) => {
      el.hidden = !(r && r.warn);
      el.textContent = (r && r.warn) || '';
    });
  };
  dash.draw('pfm_v', (el) => {
    const {status, r, i} = summaryRow();
    const f = el.dataset.f;
    if (status !== 'ok' || !r) { el.replaceChildren('—'); return; }
    el.replaceChildren(MT.mark(MT.fmt(r[f], el.dataset.fmt), SUM(), f, i));
  });

  function leaderRows(kind) {
    const d = dash.data(SRC());
    if (d.status !== 'ok') return {status: d.status, rows: []};
    const rows = d.data.filter((r) => r.kind === kind && r.block === PFM.block).slice().sort((a, b) => (b.gmv || 0) - (a.gmv || 0));
    return {status: 'ok', rows};
  }
  dash.draw('pfm_top3', (el) => {
    const {status, rows} = leaderRows('product');
    if (status === 'loading') { el.replaceChildren(); return; }
    if (status !== 'ok') { el.replaceChildren(h('div', 'mt-empty', 'Không tải được phần này từ Google Sheet.')); return; }
    const top3 = rows.slice(0, 3);
    if (!top3.length) { el.replaceChildren(h('div', 'mt-empty', 'Chưa có sản phẩm PFM cho khối này.')); return; }
    el.replaceChildren(...top3.map((r, i) => h('div', 'mt-pfm-top3-item',
      h('span', 'mt-pfm-top3-rank', String(i + 1)),
      h('div', 'mt-pfm-top3-body',
        h('div', 'mt-pfm-top3-name', r.name || '—'),
        h('div', 'mt-pfm-top3-gmv', MT.fmt(r.gmv, 'vnd'))))));
  });
  function gmvCell(gmv) { return MT.fmt(gmv, 'vnd'); }
  function progressCell(gmv, total) {
    const pct = total ? (gmv || 0) / total : 0;
    const fill = h('div', 'mt-bar-fill');
    fill.style.width = Math.max(0, Math.min(pct, 1)) * 100 + '%';
    return h('div', 'mt-pfm-progress', h('span', null, MT.fmt(pct, 'pct0')), h('div', 'mt-bar', fill));
  }

  dash.draw('pfm_products_rows', (el) => {
    const {status, rows} = leaderRows('product');
    const msg = (text) => { const c = td('mt-empty', text); c.colSpan = 6; return h('tr', null, c); };
    if (status === 'loading') { el.replaceChildren(); return; }
    if (status !== 'ok') { el.replaceChildren(msg('Không tải được phần này từ Google Sheet.')); return; }
    if (!rows.length) { el.replaceChildren(msg('Chưa có sản phẩm PFM cho khối này.')); return; }
    const {r: sum} = summaryRow();
    const total = (sum && sum.product_gmv) || 0;
    el.replaceChildren(...rows.map((r, i) => {
      const tr = h('tr', null,
        td(null, String(r.rank)),
        td('mt-pfm-name', h('div', null, r.name || '—'), r.model ? h('div', 'mt-col-sm', 'Model ' + r.model) : ''),
        td(null, MT.fmt(r.quality_video, 'int')),
        td(null, MT.fmt(r.video_pfm, 'int')),
        td(null, gmvCell(r.gmv)),
        td(null, progressCell(r.gmv, total)));
      tr.cells[1].title = r.name || '';
      tr.setAttribute('data-key', SRC() + ',' + PFM.block + '-product-' + i);
      return tr;
    }));
  });

  dash.draw('pfm_koc_rows', (el) => {
    const {status, rows} = leaderRows('koc');
    const msg = (text) => { const c = td('mt-empty', text); c.colSpan = 5; return h('tr', null, c); };
    if (status === 'loading') { el.replaceChildren(); return; }
    if (status !== 'ok') { el.replaceChildren(msg('Không tải được phần này từ Google Sheet.')); return; }
    if (!rows.length) { el.replaceChildren(msg('Chưa có KOC PFM cho khối này.')); return; }
    const {r: sum} = summaryRow();
    const total = (sum && sum.koc_gmv) || 0;
    el.replaceChildren(...rows.map((r, i) => {
      const tr = h('tr', null,
        td(null, String(r.rank)),
        td('mt-pfm-name', r.id || '—'),
        td(null, MT.fmt(r.quality_video, 'int')),
        td(null, gmvCell(r.gmv)),
        td(null, progressCell(r.gmv, total)));
      tr.setAttribute('data-key', SRC() + ',' + PFM.block + '-koc-' + i);
      return tr;
    }));
  });

  dash.draw('pfm_shop', (el) => { el.textContent = PFM.shop === 'nam' ? 'Shop Nam, tab PFM KOC/KOL Nam' : 'Shop Nữ, tab PFM KOC/KOL Nữ'; });
  const redraw = () => {
    document.querySelectorAll('.mt-pfm-five').forEach((w) => { w.scrollTop = 0; });
    dash.draw('pfm_shop');
    ['pfm_month', 'pfm_block_label', 'pfm_v', 'pfm_top3', 'pfm_products_rows', 'pfm_koc_rows'].forEach((id) => dash.draw(id));
    applyWarn();
  };
  document.querySelectorAll('[data-pfm-block]').forEach((b) => b.addEventListener('click', () => {
    PFM.block = b.dataset.pfmBlock;
    document.querySelectorAll('[data-pfm-block]').forEach((x) => {
      const sel = x.dataset.pfmBlock === PFM.block;
      x.classList.toggle('is-on', sel);
      x.setAttribute('aria-pressed', sel ? 'true' : 'false');
    });
    redraw();
  }));
  document.querySelectorAll('[data-pfm-shop]').forEach((b) => b.addEventListener('click', () => {
    PFM.shop = b.dataset.pfmShop;
    document.querySelectorAll('[data-pfm-shop]').forEach((x) => {
      const sel = x.dataset.pfmShop === PFM.shop;
      x.classList.toggle('is-on', sel);
      x.setAttribute('aria-pressed', sel ? 'true' : 'false');
    });
    redraw();
  }));
  dash.onData(redraw);
})();
