// Hiệu ứng: số đếm lên, thanh và vòng tiến độ chạy đầy.
// Chạy khi số xuất hiện lần đầu, khi số đổi, và khi bấm đổi tab / shop. Tắt nếu người xem chọn giảm chuyển động.
(function () {
  const root = document.getElementById('mt');
  if (!root || !window.matchMedia || !window.MutationObserver) return;
  const okMotion = matchMedia('(prefers-reduced-motion: no-preference)');
  const DUR = 900;
  const ease = (t) => 1 - Math.pow(1 - t, 3);

  // vùng có số và thanh cần chạy; bảng nhiều số để đứng yên cho dễ đọc
  const SPOTS = '.mt-hero, .mt-tiles, .mt-rr-tiles, .mt-board-tiles, .mt-list, .mt-pfm-top3, .mt-pfm-progress';
  const SKIP = '.mt-pfm-top3-rank, .mt-pfm-top3-name, .mt-row-name, .mt-ring-name, [data-f="top_koc_id"]';
  const BARS = '.mt-bar-fill, .mt-bar-ghost, .mt-pace-fill';
  // số kiểu Việt Nam: +1.255 · -75,1 Tr · 66,8%
  const NUM = /^([+\-−]?)(\d{1,3}(?:\.\d{3})+|\d+)(,\d+)?(\s?(?:Tỷ|Tr|N|%))?$/;

  const seen = new Map(); // vị trí trên trang -> giá trị đang / đã chạy tới
  const active = new Map(); // vị trí -> lượt đếm đang chạy
  const painted = new WeakMap(); // chữ do chính hiệu ứng viết ra
  const locked = new Set(); // ô được giữ bề rộng để chữ xung quanh không nhảy
  const nfs = {};
  const nf = (d) => (nfs[d] = nfs[d] || new Intl.NumberFormat('vi-VN', {minimumFractionDigits: d, maximumFractionDigits: d}));

  const keyOf = (node) => {
    const path = [];
    for (let n = node; n && n !== root; n = n.parentNode) path.push(Array.prototype.indexOf.call(n.parentNode.childNodes, n));
    return path.join('.');
  };
  const shown = (el) => el.getClientRects().length > 0;
  const animate = () => okMotion.matches && document.visibilityState === 'visible';

  // một vòng vẽ chung; luôn dừng ở số thật kể cả khi trình duyệt ngừng vẽ
  let raf = 0, timer = 0;
  const unlock = () => { locked.forEach((el) => { el.style.minWidth = ''; }); locked.clear(); };
  const finishAll = () => {
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    raf = 0;
    active.forEach((a) => a.paint(1));
    active.clear();
    unlock();
    if (root.getAnimations) root.querySelectorAll(BARS).forEach((el) => el.getAnimations().forEach((a) => a.finish()));
  };
  const tick = () => {
    const now = performance.now();
    active.forEach((a, key) => {
      const t = Math.min(1, (now - a.start) / DUR);
      a.paint(t);
      if (t >= 1) active.delete(key);
    });
    if (active.size) raf = requestAnimationFrame(tick);
    else { raf = 0; unlock(); }
  };
  const run = (key, a) => {
    active.set(key, a);
    a.paint((performance.now() - a.start) / DUR);
    if (!raf) raf = requestAnimationFrame(tick);
    clearTimeout(timer);
    timer = setTimeout(() => { if (active.size) finishAll(); }, DUR + 600);
  };
  // trang vẽ lại giữa chừng (đổi bề rộng, đọc lại sheet): chạy tiếp trên phần tử mới
  const resume = (key, field, el) => {
    const a = active.get(key);
    if (a && a[field] !== el) { a[field] = el; a.paint((performance.now() - a.start) / DUR); }
  };

  const hold = (node) => {
    let el = node.parentElement;
    if (!el || el.namespaceURI !== 'http://www.w3.org/1999/xhtml') return;
    while (el && el !== root && getComputedStyle(el).display === 'inline') el = el.parentElement;
    if (el && el !== root && !locked.has(el)) { el.style.minWidth = el.getBoundingClientRect().width + 'px'; locked.add(el); }
  };

  const number = (node) => {
    const text = node.nodeValue;
    if (painted.get(node) === text) return;
    const m = NUM.exec(text.trim());
    if (!m) return;
    const key = 'n' + keyOf(node), old = seen.get(key);
    if (old && old.text === text) { resume(key, 'node', node); return; }
    const sign = m[1], dec = m[3] ? m[3].length - 1 : 0, unit = m[4] || '';
    const to = Number(m[2].replace(/\./g, '') + (m[3] ? '.' + m[3].slice(1) : ''));
    seen.set(key, {to, sign, unit, text});
    active.delete(key);
    if (!animate()) return;
    const from = old && old.sign === sign && old.unit === unit ? old.to : 0;
    if (from === to) return;
    hold(node);
    run(key, {node, start: performance.now(), paint(t) {
      const v = t >= 1 ? text : sign + nf(dec).format(from + (to - from) * ease(t)) + unit;
      painted.set(this.node, v);
      this.node.nodeValue = v;
    }});
  };

  const grow = (el, from, to, at) => {
    el.style.transformOrigin = el.classList.contains('down') ? 'right center' : 'left center';
    const a = el.animate([{transform: 'scaleX(' + from / to + ')'}, {transform: 'scaleX(1)'}], {duration: DUR, easing: 'cubic-bezier(.33,1,.68,1)'});
    a.currentTime = at;
  };
  const bar = (el) => {
    const to = parseFloat(el.style.width) || 0, now = performance.now();
    const key = 'b' + keyOf(el), old = seen.get(key);
    if (old && old.to === to) {
      if (old.el !== el && to && now - old.start < DUR && animate() && el.animate) grow(el, old.from, to, now - old.start);
      old.el = el;
      return;
    }
    const from = old ? old.to : 0;
    seen.set(key, {to, from, start: now, el});
    if (to && animate() && el.animate) grow(el, from, to, 0);
  };

  // vòng tiến độ: app.js gắn sẵn hàm vẽ cung theo t vào phần tử (mtArc)
  const ring = (el) => {
    if (!el.mtArc) return;
    const full = el.mtArc(1), key = 'r' + keyOf(el);
    if (seen.get(key) === full) { resume(key, 'el', el); return; }
    seen.set(key, full);
    if (!animate()) return;
    run(key, {el, start: performance.now(), paint(t) { this.el.setAttribute('d', t >= 1 ? this.el.mtArc(1) : this.el.mtArc(ease(t))); }});
  };

  const scan = () => {
    root.querySelectorAll(SPOTS).forEach((spot) => {
      if (!shown(spot)) return;
      const walk = document.createTreeWalker(spot, NodeFilter.SHOW_TEXT);
      for (let node = walk.nextNode(); node; node = walk.nextNode()) {
        const el = node.parentElement;
        if (el && !el.closest(SKIP) && shown(el)) number(node);
      }
    });
    root.querySelectorAll(BARS).forEach((el) => { if (shown(el.parentElement)) bar(el); });
    root.querySelectorAll('.mt-ring-fill').forEach((el) => { if (shown(el.ownerSVGElement)) ring(el); });
  };

  new MutationObserver(scan).observe(root, {childList: true, subtree: true, attributes: true, attributeFilter: ['hidden']});

  // bấm đổi tab / shop / đợt video: chạy lại từ đầu
  const REPLAY = '.mt-tab, .mt-subtab, .mt-board-go, [data-rr-shop], [data-pfm-shop], [data-pfm-block]';
  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element) || !e.target.closest(REPLAY)) return;
    finishAll();
    seen.clear();
    setTimeout(scan, 60);
  }, true);
  window.addEventListener('beforeprint', finishAll);
  scan();
})();
