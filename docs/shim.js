/* Thay cho bộ máy dashboard của Claude: tải số từ Apps Script (chỉ khi đăng nhập đúng email). */
(function () {
  const loaders = {}, calcs = {}, draws = {}, listeners = [];
  let raw = null, cache = {}, params = {shop: 'all'}, busy = false, token = null, queued = false, lastLoad = 0;
  const EVERY = 5 * 60 * 1000; // tự đọc lại Google Sheet mỗi 5 phút

  function data(id) {
    if (cache[id]) return cache[id];
    let res;
    try {
      if (loaders[id]) {
        if (!raw) res = {status: 'loading', data: null};
        else if (!raw[id] || raw[id].error) res = {status: 'error', data: null, error: (raw[id] || {}).error};
        else { const r = loaders[id].fn({answer: raw[id]}); res = {status: 'ok', data: r.rows, columns: r.columns}; }
      } else if (calcs[id]) {
        const ins = calcs[id].inputs.map(data);
        const bad = ins.find((x) => x.status !== 'ok');
        res = bad ? {status: bad.status, data: null} : {status: 'ok', data: calcs[id].fn(...ins.map((x) => x.data))};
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

  async function load() {
    if (busy || !token) return;
    busy = true; cache = {}; schedule();
    let msg = '';
    try {
      const res = await fetch(window.APP_CONFIG.API_URL, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify({idToken: token})});
      const out = await res.json();
      if (out.ok) {
        raw = out.data;
        sessionStorage.setItem('motic_token', token);
        document.getElementById('gate').hidden = true;
        document.getElementById('dash-root').hidden = false;
        document.getElementById('who').hidden = false;
        document.getElementById('who-mail').textContent = out.email;
        lastLoad = Date.now();
        document.getElementById('who-time').textContent = 'Số lấy lúc ' + new Date().toLocaleTimeString('vi-VN', {hour: '2-digit', minute: '2-digit'});
      } else {
        msg = out.error === 'forbidden' ? 'Email ' + (out.email || '') + ' chưa được cấp quyền xem.'
          : out.error === 'expired' ? 'Phiên đăng nhập đã hết hạn, bạn đăng nhập lại.'
          : 'Máy chủ báo lỗi: ' + out.error;
        signOut(msg);
      }
    } catch (e) {
      console.error(e);
      msg = 'Không tải được dữ liệu. Kiểm tra mạng và API_URL trong config.js.';
      if (!raw) document.getElementById('gate-msg').textContent = msg;
      else document.getElementById('who-time').textContent = 'Chưa cập nhật được, đang giữ số cũ';
    }
    busy = false; cache = {}; schedule();
  }
  function signOut(msg) {
    token = null; raw = null; cache = {};
    sessionStorage.removeItem('motic_token');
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
  // chỉ có chức năng tải file; không ghi ngược vào Google Sheets
  window.claude = {use: async (name) => name === 'downloads' ? {save: async ({filename, data}) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(data); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }} : null};

  window.addEventListener('load', () => {
    document.getElementById('logout').addEventListener('click', () => {
      if (window.google) google.accounts.id.disableAutoSelect();
      signOut('');
    });
    let t; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(renderAll, 200); });
    setInterval(() => { if (!document.hidden) load(); }, EVERY);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastLoad > EVERY) load(); });
    const saved = sessionStorage.getItem('motic_token');
    if (saved) { token = saved; load(); }
    if (!window.google) { document.getElementById('gate-msg').textContent = 'Không tải được nút đăng nhập Google. Tải lại trang.'; return; }
    google.accounts.id.initialize({client_id: window.APP_CONFIG.CLIENT_ID, callback: (r) => { token = r.credential; document.getElementById('gate-msg').textContent = 'Đang kiểm tra quyền và tải số…'; load(); }});
    google.accounts.id.renderButton(document.getElementById('gate-btn'), {theme: 'outline', size: 'large', text: 'signin_with', locale: 'vi'});
  });
})();
