/* Thay cho bộ máy dashboard của Claude: tải số từ Apps Script (chỉ khi đăng nhập đúng email). */
(function () {
  const loaders = {}, calcs = {}, draws = {}, listeners = [];
  let raw = null, cache = {}, params = {shop: 'all'}, busy = false, token = null, queued = false, lastLoad = 0, isAdmin = false, again = false;
  const EVERY = 5 * 60 * 1000; // tự đọc lại Google Sheet mỗi 5 phút
  // Mã phiên do máy chủ cấp sau lần đăng nhập Google đầu tiên, giữ trên máy để lần sau khỏi đăng nhập lại
  const KEY = 'motic_session';
  let session = null;
  try { session = localStorage.getItem(KEY); } catch (e) { /* trình duyệt chặn lưu: đăng nhập mỗi lần mở */ }
  function keep(value) {
    session = value;
    try { if (value) localStorage.setItem(KEY, value); else localStorage.removeItem(KEY); } catch (e) { /* như trên */ }
  }
  const auth = (more) => Object.assign(session ? {session} : {idToken: token}, more);
  const gateBusy = (on) => document.getElementById('gate').classList.toggle('busy', on);

  // ---- Không lấy số của tháng khác ----
  // Khi sheet báo "File LIVE (TTS) đang chọn tháng khác", số Live của TikTok là của tháng đó: bỏ đi.
  // Tab PFM KOC/KOL không lọc theo tháng: shop chưa có video trong tháng đang chọn thì để trống.
  const TTS = {nu: true, nam: true};
  const PFM_SHOP = {pfm_koc_kol: 'nu', pfm_koc_kol_nam: 'nam', pfm_summary: 'nu', pfm_summary_nam: 'nam'};
  function monthInfo(kpi) {
    const row = (key) => kpi.find((r) => r.key === key) || {};
    const m = String(row('meta:month').label || '').match(/^(\d{1,2})\/(\d{4})$/);
    if (!m) return null;
    return {
      period: m[2] + '-' + m[1].padStart(2, '0'),
      label: 'Tháng ' + Number(m[1]) + '/' + m[2],
      liveStale: /File LIVE \(TTS\) đang chọn tháng khác/.test(row('meta:warning').label || ''),
      noVideo: (shop) => !(row(shop + ':gmv_video').actual > 0) && !(row(shop + ':videos').actual > 0)
    };
  }
  const zero = (row, keys) => keys.forEach((k) => { if (row[k] != null) row[k] = 0; });
  function dropLive(kpi) {
    const cut = (row, minus) => {
      if (!row || row.actual == null) return;
      const actual = minus == null ? 0 : Math.max(0, row.actual - minus);
      if (actual === row.actual) return;
      const has = row.target > 0;
      Object.assign(row, {actual, pct: has ? actual / row.target : null, gap: row.target == null ? null : row.target - actual,
        deviation: row.expected == null ? null : actual - row.expected, status: has ? 'Chưa có số' : 'Chưa có target'});
    };
    Object.keys(TTS).forEach((shop) => {
      const get = (metric) => kpi.find((r) => r.key === shop + ':' + metric);
      const live = get('gmv_live'), nmv = get('nmv_live'), roas = get('roas');
      cut(get('gmv_total'), (live && live.actual) || 0);
      cut(get('nmv_total'), (nmv && nmv.actual) || 0);
      cut(live); cut(nmv); cut(get('sessions'));
      if (roas) roas.actual = null;
    });
    const warn = kpi.find((r) => r.key === 'meta:warning');
    if (warn) warn.label = warn.label.replace('đang chọn tháng khác', 'đang chọn tháng khác (web đã ẩn số Live của tháng đó)');
  }
  function guard(id, rows) {
    let info;
    if (id === 'kpi') info = monthInfo(rows);
    else { const k = data('kpi'); info = k.status === 'ok' ? monthInfo(k.data) : null; }
    if (!info) return rows;
    const shop = PFM_SHOP[id];
    if (shop) {
      if (!info.noVideo(shop)) return rows;
      if (!/^pfm_summary/.test(id)) return [];
      return ['old', 'new'].map((block) => ({block, month: info.label, warn: '⚠ ' + info.label + ' chưa có dữ liệu video nên bảng PFM để trống.',
        product_count: null, product_gmv: null, quality_video_total: null, video_pfm_total: null, pfm_rate: null,
        koc_count: null, koc_gmv: null, koc_share_of_product: null, top_koc_id: null, top_koc_gmv: null, top_koc_share: null}));
    }
    if (!info.liveStale) return rows;
    const inMonth = (r) => !!r.date_iso && r.date_iso.indexOf(info.period) === 0;
    if (id === 'kpi') dropLive(rows);
    else if (id === 'sessions') return rows.filter((r) => !TTS[r.shop_id] || inMonth(r));
    else if (id === 'live_plan') {
      const kept = rows.filter((r) => !TTS[r.shop_id] || r.is_total || inMonth(r));
      kept.filter((t) => t.is_total && TTS[t.shop_id]).forEach((t) => {
        const mine = kept.filter((r) => r.shop_id === t.shop_id && !r.is_total);
        ['gmv_target', 'booking', 'gmv_actual'].forEach((k) => { t[k] = mine.reduce((sum, r) => sum + (r[k] || 0), 0); });
        t.gmv_pct = t.gmv_target > 0 ? t.gmv_actual / t.gmv_target : null;
      });
      return kept;
    } else if (id === 'nu' || id === 'nam') {
      rows.forEach((r) => {
        if (r.table === 'cost' && r.group === 'Live') { zero(r, ['used', 'used_pct', 'run_rate', 'run_rate_pct']); r.remaining = r.budget; }
        if (/^week_live/.test(r.table)) zero(r, ['gmv_actual', 'gmv_pct', 'qty_actual', 'qty_pct']);
      });
    }
    return rows;
  }

  function data(id) {
    if (cache[id]) return cache[id];
    let res;
    try {
      if (loaders[id]) {
        if (!raw) res = {status: 'loading', data: null};
        else if (!raw[id] || raw[id].error) res = {status: 'error', data: null, error: (raw[id] || {}).error};
        else { const r = loaders[id].fn({answer: raw[id]}); res = {status: 'ok', data: guard(id, r.rows), columns: r.columns}; }
      } else if (calcs[id]) {
        const ins = calcs[id].inputs.map(data);
        const bad = ins.find((x) => x.status !== 'ok');
        res = bad ? {status: bad.status, data: null} : {status: 'ok', data: guard(id, calcs[id].fn(...ins.map((x) => x.data)))};
      } else res = {status: 'loading', data: null};
    } catch (e) { console.error(id, e); res = {status: 'error', data: null, error: e.message}; }
    res.refreshing = busy;
    cache[id] = res;
    return res;
  }
  function draw(name, fn) {
    if (fn) { draws[name] = fn; return; }
    const f = draws[name];
    if (!f) return;
    document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => {
      if (el.closest('[hidden]')) return;
      try { f(el); el.classList.remove('dash-skeleton'); } catch (e) { console.error(name, e); }
    });
  }
  function renderAll() {
    listeners.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
    Object.keys(draws).forEach((n) => draw(n));
  }
  const schedule = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; renderAll(); }, 0); };
  // tab vừa mở ra thì vẽ lại (bản dashboard của Claude tự làm việc này)
  document.querySelectorAll('#runrate-view, #pfm-view, #shp-view').forEach((s) => new MutationObserver(() => { if (!s.hidden) schedule(); }).observe(s, {attributes: true, attributeFilter: ['hidden']}));

  async function load() {
    if (busy) { again = true; return; } // đang đọc dở: đọc thêm một lượt sau đó
    if (!token && !session) return;
    again = false; busy = true; cache = {}; schedule();
    let msg = '';
    try {
      const res = await fetch(window.APP_CONFIG.API_URL, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify(auth())});
      const out = await res.json();
      if (out.ok) {
        if (out.session) keep(out.session);
        raw = out.data;
        isAdmin = !!out.isAdmin;
        document.body.classList.toggle('is-admin', isAdmin);
        document.getElementById('gate').hidden = true;
        document.getElementById('dash-root').hidden = false;
        document.getElementById('who').hidden = false;
        document.getElementById('who-mail').textContent = out.email;
        document.getElementById('share-open').hidden = !out.isAdmin;
        lastLoad = Date.now();
        document.getElementById('who-time').textContent = 'Số lấy lúc ' + new Date().toLocaleTimeString('vi-VN', {hour: '2-digit', minute: '2-digit'});
      } else if (out.error === 'forbidden' || out.error === 'expired') {
        signOut(out.error === 'forbidden' ? 'Email ' + (out.email || '') + ' chưa được cấp quyền xem.' : 'Bạn đăng nhập lại để tiếp tục.');
      } else { // lỗi tạm thời của máy chủ: giữ đăng nhập
        gateBusy(false);
        if (!raw) document.getElementById('gate-msg').textContent = 'Máy chủ đang lỗi, tải lại trang sau ít phút.';
        else document.getElementById('who-time').textContent = 'Chưa cập nhật được, đang giữ số cũ';
      }
    } catch (e) {
      console.error(e);
      msg = 'Không tải được dữ liệu. Kiểm tra mạng và API_URL trong config.js.';
      gateBusy(false);
      if (!raw) document.getElementById('gate-msg').textContent = msg;
      else document.getElementById('who-time').textContent = 'Chưa cập nhật được, đang giữ số cũ';
    }
    busy = false; cache = {}; schedule();
    if (again && (token || session)) load();
  }
  // ---- Chia sẻ quyền xem (nút chỉ hiện với chủ dashboard; máy chủ kiểm tra lại) ----
  const SHARE_ERR = {bad_email: 'Email không hợp lệ.', not_admin: 'Chỉ chủ dashboard mới chia sẻ được.',
    is_admin: 'Không gỡ được chủ dashboard.', full: 'Danh sách đã đủ 100 email.'};
  let dlg = null;
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }
  function say(text, bad) {
    const m = dlg.querySelector('.share-msg');
    m.textContent = text;
    m.classList.toggle('bad', !!bad);
  }
  function showViewers(out) {
    const ul = dlg.querySelector('ul');
    ul.textContent = '';
    out.admins.forEach((mail) => {
      const li = el('li');
      li.append(el('span', '', mail), el('em', '', 'Chủ dashboard'));
      ul.append(li);
    });
    out.viewers.forEach((mail) => {
      const li = el('li'), b = el('button', 'share-remove', 'Gỡ');
      b.type = 'button';
      b.addEventListener('click', () => {
        if (b.dataset.sure) share('remove', mail, 'Đã gỡ ' + mail);
        else { b.dataset.sure = '1'; b.textContent = 'Bấm lần nữa để gỡ'; }
      });
      li.append(el('span', '', mail), b);
      ul.append(li);
    });
  }
  async function share(action, email, done) {
    const lockable = () => dlg.querySelectorAll('input, button:not(.share-x)');
    say('Đang xử lý…');
    lockable().forEach((n) => { n.disabled = true; });
    let ok = false;
    try {
      const res = await fetch(window.APP_CONFIG.API_URL, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify(auth({action: action, email: email}))});
      const out = await res.json();
      if (out.ok && out.viewers) { showViewers(out); say(done || ''); ok = true; }
      else if (out.error === 'expired' || out.error === 'forbidden') { signOut('Bạn đăng nhập lại để tiếp tục.'); }
      else say(SHARE_ERR[out.error] || 'Không thực hiện được, thử lại sau.', true);
    } catch (e) { console.error(e); say('Không kết nối được máy chủ.', true); }
    lockable().forEach((n) => { n.disabled = false; });
    return ok;
  }
  function buildShare() {
    const open = el('button', '', 'Chia sẻ');
    open.type = 'button'; open.id = 'share-open'; open.hidden = true;
    document.getElementById('logout').before(open);

    dlg = el('dialog'); dlg.id = 'share';
    const head = el('div', 'share-head'), x = el('button', 'share-x', '✕');
    x.type = 'button'; x.setAttribute('aria-label', 'Đóng');
    x.addEventListener('click', () => dlg.close());
    head.append(el('h2', '', 'Chia sẻ quyền xem'), x);
    const form = el('form'), input = el('input'), add = el('button', 'share-add', 'Thêm');
    input.type = 'email'; input.required = true; input.placeholder = 'Nhập email Google của người xem'; input.setAttribute('aria-label', 'Email người xem');
    add.type = 'submit';
    form.append(input, add);
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const mail = input.value.trim().toLowerCase();
      if (await share('add', mail, 'Đã thêm ' + mail + '. Gửi link dashboard cho họ.')) input.value = '';
    });
    const msg = el('p', 'share-msg'); msg.setAttribute('role', 'status');
    const copy = el('button', 'share-copy', 'Sao chép link dashboard');
    copy.type = 'button';
    copy.addEventListener('click', () => {
      const url = location.origin + location.pathname;
      navigator.clipboard.writeText(url).then(() => say('Đã sao chép link.'), () => say(url));
    });
    dlg.append(head, form, msg, el('ul'), el('p', 'share-note', 'Chỉ cấp quyền xem dashboard này, không chia sẻ Google Sheet.'), copy);
    document.body.append(dlg);
    open.addEventListener('click', () => { say(''); dlg.querySelector('ul').textContent = ''; dlg.showModal(); share('list'); });
  }

  function signOut(msg) {
    if (dlg && dlg.open) dlg.close();
    token = null; raw = null; cache = {}; isAdmin = false;
    keep(null);
    gateBusy(false);
    document.body.classList.remove('is-admin');
    document.getElementById('dash-root').hidden = true;
    document.getElementById('who').hidden = true;
    document.getElementById('gate').hidden = false;
    document.getElementById('gate-msg').textContent = msg || '';
  }

  window.dash = {
    loader: (id, o) => { loaders[id] = o; },
    calc: (id, o) => { calcs[id] = o; },
    draw, data,
    onData: (f) => { listeners.push(f); },
    params: () => params,
    setParams: (p) => { Object.assign(params, p); schedule(); },
    resetParams: () => {},
    setLink: (id) => { if (id) history.replaceState(null, '', '#' + id); },
    refresh: () => { load(); },
    colors: []
  };
  // ---- Đổi tháng: thứ duy nhất web ghi vào Google Sheet (ô F3), qua máy chủ, chỉ chủ dashboard ----
  const sheetWriter = {callTool: async (server, tool, args) => {
    const d = new Date(Date.UTC(1899, 11, 30) + args.values[0][0] * 86400000);
    const month = String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + d.getUTCFullYear();
    let out;
    try {
      const res = await fetch(window.APP_CONFIG.API_URL, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify(auth({action: 'month', month: month}))});
      out = await res.json();
    } catch (e) { throw {code: 'server_unavailable'}; }
    if (out.ok && out.month) return out;
    if (out.error === 'expired' || out.error === 'forbidden') signOut('Bạn đăng nhập lại để tiếp tục.');
    throw {code: 'tool_error', message: out.error === 'not_admin' ? 'chỉ chủ dashboard mới đổi được tháng'
      : out.error === 'bad_month' ? 'tháng này không có trong danh sách' : 'máy chủ báo lỗi'};
  }};
  // tải file, và đổi tháng cho chủ dashboard
  window.claude = {use: async (name) => name === 'mcp' ? (isAdmin ? sheetWriter : null) : name === 'downloads' ? {save: async ({filename, data}) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(data); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }} : null};

  window.addEventListener('load', () => {
    buildShare();
    document.getElementById('logout').addEventListener('click', () => {
      if (window.google) google.accounts.id.disableAutoSelect();
      // bấm Đăng xuất: huỷ luôn mã phiên của máy này ở máy chủ
      if (session) fetch(window.APP_CONFIG.API_URL, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify(auth({action: 'logout'}))}).catch(() => {});
      signOut('');
    });
    let t; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(renderAll, 200); });
    setInterval(() => { if (!document.hidden) load(); }, EVERY);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastLoad > EVERY) load(); });
    if (session) { gateBusy(true); document.getElementById('gate-msg').textContent = 'Đang mở dashboard…'; load(); }
    if (!window.google) { if (!session) document.getElementById('gate-msg').textContent = 'Không tải được nút đăng nhập Google. Tải lại trang.'; return; }
    google.accounts.id.initialize({client_id: window.APP_CONFIG.CLIENT_ID, callback: (r) => { keep(null); token = r.credential; document.getElementById('gate-msg').textContent = 'Đang kiểm tra quyền và tải số…'; load(); }});
    google.accounts.id.renderButton(document.getElementById('gate-btn'), {theme: 'outline', size: 'large', text: 'signin_with', locale: 'vi'});
  });
})();
