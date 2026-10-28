/**
 * 深鲸侧栏收纳 · 宿主半边
 *
 * 这个插件没有任何宿主能力（不注册工具/技能/HTTP 出口），真正的活全在客户端：
 * 注入一条 CSS 给侧栏插件列表限高 + 内部滚动。
 * 因此不套 createPlugin（它要求 binFile），直接导出 name/inject/apply。
 */
export const name = 'sidebar-compact';
export const inject = [];

export function apply() {
  /* 无宿主副作用：样式由 lib/client.js 在浏览器侧注入 */
}
