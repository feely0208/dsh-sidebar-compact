/**
 * 深鲸侧栏收纳 —— 让整条侧栏（全局面板 + 会话）可滚动，并显示细滚动条。
 *
 * 为什么需要：每个带面板的插件都会在侧栏加一行，插件多了会把「工作区 / 会话列表」挤下去。
 * 官方的 sidebar.panellist 槽只支持 {id, order, label}，没有分组/折叠能力，
 * 所以这里用一条稳定的选择器 `nav[aria-label="全局面板"]`（英文 `Global panels`）做纯 CSS 收纳：
 *   · 最多占 38vh（有上限 340px），超出内部滚动，会话区始终可见；
 *   · 不加图标、不加面板、不改任何插件行为，可随时删掉回车位。
 *
 * 不注册任何 slot —— 装上也看不见"多了一个插件图标"，只生效样式。
 */
window.__ModuleLoader__.load({
  id: '@deepwhale-cn/dsh-sidebar-compact',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    const STYLE_ID = 'dwh-sidebar-compact';
    const CSS = `
      /* 2026-12-20 两段式滚动：侧栏滚动区本身不再滚，拆成
         上半段「全局面板」+ 下半段「工作区/会话」各自滚动。 */
      [data-sidebar-scrollport] {
        overflow: hidden !important;
        grid-template-rows: 8px minmax(0, max-content) 2px minmax(0, 1fr) !important;
        align-content: stretch !important;
      }
      [data-sidebar-scrollport] > nav[aria-label="全局面板"],
      [data-sidebar-scrollport] > nav[aria-label="Global panels"] {
        max-height: 236px !important; /* 7 行：每行 32px + 6 个 2px 间距 */
        overflow-y: auto !important;
        min-height: 0 !important;
        overscroll-behavior: contain !important;
        scrollbar-width: thin !important;
        scrollbar-color: var(--dsw-alias-border-l2, rgba(128,128,128,.35)) transparent;
      }
      [data-sidebar-scrollport] > nav[aria-label="全局面板"]::-webkit-scrollbar,
      [data-sidebar-scrollport] > nav[aria-label="Global panels"]::-webkit-scrollbar,
      [data-sidebar-scrollport] > div::-webkit-scrollbar { width: 8px; display: block; }
      [data-sidebar-scrollport] > nav[aria-label="全局面板"]::-webkit-scrollbar-thumb,
      [data-sidebar-scrollport] > nav[aria-label="Global panels"]::-webkit-scrollbar-thumb,
      [data-sidebar-scrollport] > div::-webkit-scrollbar-thumb {
        background: var(--dsw-alias-border-l2, rgba(128,128,128,.35)); border-radius: 4px;
      }
      /* 下半段：工作区 / 会话
         2026-12-21 修复「展开会话后滚不到顶」：会话列表自己就有滚动
         （WorkspaceBrowser 的 listArea + scroll-state 容器查询），这里不能再
         给 regionArea 加一层滚动，否则长列表时两层滚动嵌套、顶部被卡住。
         只把外层锁成固定高度，并把工作区根节点从 100cqh（整条侧栏高度，
         比 regionArea 高一个插件区）压到 regionArea 的实际高度，让内层
         列表在自己的高度内正常滚动。 */
      [data-sidebar-scrollport] > div {
        min-height: 0 !important;
        overflow: hidden !important;
        display: flex !important;
        flex-direction: column !important;
      }
      [data-sidebar-scrollport] > div > * {
        max-height: 100% !important;
        min-height: 0 !important;
      }
    `;
    function wireNav(nav) {
      if (!nav || nav.__dwhWheel) return;
      nav.__dwhWheel = true;
      nav.addEventListener('wheel', function (e) {
        var max = nav.scrollHeight - nav.clientHeight;
        if (max <= 0) return; // 内容不够滚，交还给外层
        var d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        var before = nav.scrollTop;
        var next = Math.max(0, Math.min(max, before + d));
        if (next === before) return; // 已到顶/底，放行
        nav.scrollTop = next;
        e.preventDefault();
      }, { passive: false });
    }
    function findNav() {
      return document.querySelector('nav[aria-label="全局面板"], nav[aria-label="Global panels"]');
    }
    function scrollableAt(x, y, sp) {
      var el = document.elementFromPoint(x, y);
      if (!el || !sp.contains(el)) return null;
      while (el && el !== sp) {
        if (el.scrollHeight > el.clientHeight + 2) {
          var st = getComputedStyle(el);
          if (st.overflowY === 'auto' || st.overflowY === 'scroll') return el;
        }
        el = el.parentElement;
      }
      return null;
    }
    function wire() {
      var sp = document.querySelector('[data-sidebar-scrollport]');
      if (!sp || sp.__dwhWheel) return;
      sp.__dwhWheel = true;
      sp.addEventListener('wheel', function (e) {
        // 鼠标在任意位置：找指针下真正可滚的那个区域（插件区/会话区），
        // 只滚它；不再要求把鼠标精确放到某条细滚动条上。
        var target = scrollableAt(e.clientX, e.clientY, sp);
        if (!target) {
          var nav = sp.querySelector(':scope > nav');
          var low = sp.querySelector(':scope > div');
          var y = e.clientY;
          if (nav && y >= nav.getBoundingClientRect().top && y <= nav.getBoundingClientRect().bottom) target = nav;
          else target = low;
        }
        if (!target) return;
        var max = target.scrollHeight - target.clientHeight;
        if (max <= 0) return;
        var d = e.deltaMode === 1 ? e.deltaY * 16 : (e.deltaMode === 2 ? e.deltaY * target.clientHeight : e.deltaY);
        var before = target.scrollTop;
        var next = Math.max(0, Math.min(max, before + d));
        if (next !== before) { target.scrollTop = next; e.preventDefault(); }
      }, { passive: false });
    }
    function apply() {
      try {
        if (!document.getElementById(STYLE_ID)) {
          const el = document.createElement('style');
          el.id = STYLE_ID;
          el.textContent = CSS;
          document.head.appendChild(el);
        }
        wire();
        if (!window.__dwhSidebarCompactObs) {
          window.__dwhSidebarCompactObs = new MutationObserver(function () { wire(); });
          window.__dwhSidebarCompactObs.observe(document.body || document.documentElement, { childList: true, subtree: true });
        }
      } catch (e) { try { console.warn('[sidebar-compact] 注入失败', e && e.message); } catch {} }
    }
    exports.apply = apply;
    return module.exports;
  },
});
