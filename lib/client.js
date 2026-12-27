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
      /* 侧栏拆成上下两段各自滚动：外层不再滚，插件区固定 7 行（236px），
         会话区占满剩余高度并独立滚动。 */
      [data-sidebar-scrollport] {
        display: flex !important;
        flex-direction: column !important;
        overflow: hidden !important;
        align-content: normal !important;
      }
      [data-sidebar-scrollport] > nav[aria-label="全局面板"],
      [data-sidebar-scrollport] > nav[aria-label="Global panels"] {
        flex: 0 0 auto !important;
        max-height: 236px !important;
        overflow-y: auto !important;
        min-height: 0 !important;
        overscroll-behavior: contain !important;
        scrollbar-width: thin !important;
      }
      [data-sidebar-scrollport] > div {
        flex: 1 1 auto !important;
        min-height: 0 !important;
        overflow: hidden !important;
        display: flex !important;
        flex-direction: column !important;
      }
      [data-sidebar-scrollport] > div > * {
        flex: 1 1 auto !important;
        min-height: 0 !important;
        display: flex !important;
        flex-direction: column !important;
      }
      /* 关键：WorkspaceBrowser 的根（slot 包装层里面的那个 .root）也要跟着收在
         490px 里。它自带 flex:none + max-height:100cqh，会撑到 734px 溢出可视区，
         导致 listArea 高度虚高、底部会话被裁掉滚不到。 */
      [data-sidebar-scrollport] > div > * > * {
        flex: 1 1 auto !important;
        min-height: 0 !important;
        max-height: 100% !important;
        display: flex !important;
        flex-direction: column !important;
      }
      /* 会话区的真正滚动容器是 WorkspaceBrowser 绑定的 data-sidebar-list-area；
         DSH 自己把它设成 overflow-y:hidden，全靠 scrollHandoff 用 JS 滚。
         这里交还给浏览器原生滚动，展开/折叠分组后也就能正常回顶。 */
      [data-sidebar-list-area] {
        flex: 1 1 auto !important;
        min-height: 0 !important;
        overflow-y: auto !important;
        overscroll-behavior: contain !important;
        scrollbar-width: thin !important;
      }
      [data-sidebar-scrollport] > nav::-webkit-scrollbar,
      [data-sidebar-list-area]::-webkit-scrollbar { width: 8px; display: block; }
      [data-sidebar-scrollport] > nav::-webkit-scrollbar-thumb,
      [data-sidebar-list-area]::-webkit-scrollbar-thumb {
        background: var(--dsw-alias-border-l2, rgba(128,128,128,.35)); border-radius: 4px;
      }
    `;
    function getSp() { return document.querySelector('[data-sidebar-scrollport]'); }
    function installWheel() {
      if (window.__dwhSidebarWheel) return;
      window.__dwhSidebarWheel = true;
      // 捕获阶段拦下侧栏里的滚轮：只滚指针所在的那一段，阻止 DSH 自带的
      // scrollHandoff 再去滚整条侧栏（之前两段联动就是被它带跑的）。
      window.addEventListener('wheel', function (e) {
        var sp = getSp(); if (!sp) return;
        var root = sp.parentElement || sp;
        var r = root.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
        var nav = sp.querySelector(':scope > nav');
        var lower = sp.querySelector(':scope > div');
        var target = null;
        var listArea = sp.querySelector('[data-sidebar-list-area]');
        if (nav) {
          var nr = nav.getBoundingClientRect();
          target = (e.clientY >= nr.top && e.clientY <= nr.bottom) ? nav : (listArea || lower);
        } else target = listArea || lower;
        if (target) {
          var max = target.scrollHeight - target.clientHeight;
          if (max > 0) {
            var d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
            target.scrollTop = Math.max(0, Math.min(max, target.scrollTop + d));
          }
        }
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      }, { capture: true, passive: false });
      // DSH 的 scrollHandoff 还会程序化滚动外层 scrollport 和 regionArea；
      // 立刻拉回 0，避免下半截被裁掉/回不到顶部（overflow:hidden 也能被设 scrollTop）。
      window.addEventListener('scroll', function (e) {
        var sp = getSp(); if (!sp) return;
        var t = e.target;
        if (t === sp) { sp.scrollTop = 0; return; }
        var low = sp.querySelector(':scope > div');
        if (low && t === low) low.scrollTop = 0;
      }, { capture: true });
      setInterval(function () {
        var sp = getSp(); if (!sp) return;
        if (sp.scrollTop) sp.scrollTop = 0;
        var low = sp.querySelector(':scope > div');
        if (low && low.scrollTop) low.scrollTop = 0;
      }, 150);
    }
    function autoExpand() {
      if (window.__dwhUserCollapsed) return;
      // 不点「展开其余 N 个会话」也能看到全部：自动分批点开，把会话全部放进
      // 列表里，让它成为一条可自由滚动的长列表；用户点过「收起」后不再自动展开。
      var la = document.querySelector('[data-sidebar-list-area]');
      if (!la) return;
      var nodes = la.querySelectorAll('button, a, [role="button"]');
      for (var i = 0; i < nodes.length; i++) {
        var t = (nodes[i].textContent || '').trim();
        if (/^展开其余\s*\d+\s*个会话$/.test(t)) { try { nodes[i].click(); } catch (e) {} return; }
      }
    }
    function apply() {
      try {
        if (!document.getElementById(STYLE_ID)) {
          const el = document.createElement('style');
          el.id = STYLE_ID;
          el.textContent = CSS;
          document.head.appendChild(el);
        }
        installWheel();
        if (!window.__dwhAutoExpandTimer) {
          window.__dwhAutoExpandTimer = setInterval(autoExpand, 250);
        }
        autoExpand();
        if (!window.__dwhExpandClickListener) {
          window.__dwhExpandClickListener = true;
          document.addEventListener('click', function (e) {
            var el = e.target && e.target.closest ? e.target.closest('button, a, [role="button"]') : null;
            if (!el) return;
            var t = (el.textContent || '').trim();
            if (!el.closest('[data-sidebar-list-area]')) return;
            if (/^收起$/.test(t)) window.__dwhUserCollapsed = true;
            else if (/^展开其余\s*\d+\s*个会话$/.test(t)) window.__dwhUserCollapsed = false;
          }, true);
        }
      } catch (e) { try { console.warn('[sidebar-compact] 注入失败', e && e.message); } catch {} }
    }
    exports.apply = apply;
    return module.exports;
  },
});
