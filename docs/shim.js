// Chạy dashboard ngoài claude.ai: thay cho phần "dash" của claude.ai bằng dữ liệu lấy từ Apps Script.
(function () {
  const CFG = window.MOTIC_CONFIG || {};
  const API = String(CFG.apiUrl || '').trim();
  const ALL_IDS = ['kpi', 'sessions', 'nu', 'nam', 'shp', 'live_plan', 'months', 'history'];

  const loaders = {}, calcs = {}, draws = {}, dataHandlers = [];
  const state = {}; // id -> {status, data, columns, message, refreshing}
  ALL_IDS.forEach((id) => { state[id] = {status: 'loading', data: [], columns: [], message: '', refreshing: false}; });
  let params = {};
  let inflight = null;

  const blank = (status, message) => ({status, data: [], columns: [], message: message || '', refreshing: false, truncated: false, meta: null});

  function applyAnswer(id, answer) {
    const prev = state[id];
    if (!answer || answer.error) {
      state[id] = blank('error', (answer && answer.error && answer.error.message) || 'Không có dữ liệu');
      return;
    }
    try {
      const L = loaders[id];
      const out = L ? L({answer}) : answer;
      const rows = out && Array.isArray(out.rows) ? out.rows : Array.isArray(out) ? out : [];
      state[id] = {status: 'ok', data: rows, columns: (out && out.columns) || [], message: '', refreshing: false, truncated: false, meta: null};
    } catch (e) {
      console.error('[' + id + ']', e);
      state[id] = Object.assign(blank('error', String(e && e.message || e)), prev && prev.status === 'ok' ? {} : {});
    }
  }

  function fetchAll() {
    if (inflight) return inflight;
    if (!API) {
      ALL_IDS.forEach((id) => { state[id] = blank('error', 'Chưa điền apiUrl trong config.js'); });
      render();
      return Promise.resolve();
    }
    ALL_IDS.forEach((id) => { if (state[id].status === 'ok') state[id].refreshing = true; });
    render();
    inflight = fetch(API + (API.includes('?') ? '&' : '?') + 'action=data&t=' + Date.now(), {redirect: 'follow'})
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then((json) => {
        if (json && json.error && !json.kpi) throw new Error(json.error.message || 'Lỗi Apps Script');
        ALL_IDS.forEach((id) => applyAnswer(id, json[id]));
      })
      .catch((e) => {
        console.error(e);
        ALL_IDS.forEach((id) => { if (state[id].status !== 'ok') state[id] = blank('error', String(e.message || e)); else state[id].refreshing = false; });
      })
      .finally(() => { inflight = null; render(); });
    return inflight;
  }

  // ---- calc cache (recomputed on each render pass) ----
  let calcCache = {};
  function calcData(id) {
    if (calcCache[id]) return calcCache[id];
    const c = calcs[id];
    const ins = c.inputs.map((i) => dash.data(i));
    let res;
    const bad = ins.find((d) => d.status !== 'ok');
    if (bad) res = {status: bad.status, data: null, columns: [], message: bad.message, refreshing: ins.some((d) => d.refreshing)};
    else {
      try {
        const v = c.fn(...ins.map((d) => d.data));
        res = {status: 'ok', data: v, columns: Array.isArray(v) && v[0] && typeof v[0] === 'object' ? Object.keys(v[0]) : [], message: '', refreshing: ins.some((d) => d.refreshing)};
      } catch (e) {
        console.error('[calc ' + id + ']', e);
        res = {status: 'error', data: null, columns: [], message: String(e.message || e), refreshing: false};
      }
    }
    return (calcCache[id] = res);
  }

  function runDraw(name) {
    const fn = draws[name];
    if (!fn) return;
    document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => {
      try { fn(el); } catch (e) { console.error('[draw ' + name + ']', e); }
    });
  }

  let scheduled = false;
  function render() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      calcCache = {};
      dataHandlers.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
      Object.keys(draws).forEach(runDraw);
    });
  }

  const dash = {
    loader(id, o) { loaders[id] = o.fn; },
    calc(id, o) { calcs[id] = o; },
    data(id) {
      if (calcs[id]) return calcData(id);
      return state[id] || blank('missing');
    },
    onData(fn) { dataHandlers.push(fn); render(); },
    draw(name, fn) {
      if (fn) { draws[name] = fn; render(); } else runDraw(name);
    },
    refresh() { fetchAll(); },
    params() { return params; },
    setParams(p) { params = Object.assign({}, params, p); render(); },
    resetParams() { params = {}; render(); },
    setLink(id) { try { history.replaceState(null, '', '#' + id); } catch (e) {} },
    colors: ['#8FD3AE', '#7FB2EE', '#F6B07A', '#F28DB2'],
  };
  window.dash = dash;

  // ---- thay cho claude.use(): đổi tháng qua Apps Script, tải file bằng trình duyệt ----
  window.claude = {
    async use(name) {
      if (name === 'mcp') {
        return {
          async callTool(_connector, tool, args) {
            if (tool !== 'update_values') throw {code: 'tool_error', message: 'Không hỗ trợ'};
            const serial = Number(args && args.values && args.values[0] && args.values[0][0]);
            const d = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
            const label = String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + d.getUTCFullYear();
            const r = await fetch(API + (API.includes('?') ? '&' : '?') + 'action=setMonth&month=' + encodeURIComponent(label), {redirect: 'follow'});
            const j = await r.json().catch(() => ({error: {message: 'Phản hồi không hợp lệ'}}));
            if (!r.ok || j.error) throw {code: 'tool_error', message: (j.error && j.error.message) || ('HTTP ' + r.status)};
            return j;
          },
        };
      }
      if (name === 'downloads') {
        return {
          async save({filename, data}) {
            const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
            const a = document.createElement('a');
            a.href = url; a.download = filename || 'download';
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
          },
        };
      }
      return null;
    },
  };

  let rw = window.innerWidth;
  window.addEventListener('resize', () => { if (Math.abs(window.innerWidth - rw) > 4) { rw = window.innerWidth; render(); } });

  // Tự làm mới định kỳ (phút), 0 = tắt
  const every = Number(CFG.autoRefreshMinutes || 0);
  if (every > 0) setInterval(() => { if (!document.hidden) fetchAll(); }, every * 60000);

  document.addEventListener('DOMContentLoaded', fetchAll);
})();
