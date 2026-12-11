/**
 * Hậu xử lý SVG Mermaid sau khi render:
 * - Đưa tiêu đề vùng mạng (subgraph) lên góc trên-trái, để mũi tên đi vào
 *   từ phía trên không đè lên chữ.
 */
import ExecutionEnvironment from '@docusaurus/ExecutionEnvironment';
// Mermaid gọi `selection.transition()` khi rê chuột ra khỏi node (tooltip).
// Mermaid import `select` từ gói "d3", webpack tree-shake mất phần d3-transition
// gắn `.transition()` vào selection, nên hover báo "tooltipElem.transition is not a function".
// Import trực tiếp để chắc chắn d3-transition được nạp.
import 'd3-transition';

const DONE = 'data-homelab-enhanced';

function enhance(svg: SVGSVGElement): void {
  if (svg.getAttribute(DONE)) return;
  svg.querySelectorAll<SVGGElement>('g.cluster').forEach((cluster) => {
    const rect = cluster.querySelector<SVGRectElement>(':scope > rect');
    const label = cluster.querySelector<SVGGElement>(':scope > g.cluster-label');
    if (!rect || !label) return;
    const x = parseFloat(rect.getAttribute('x') ?? '0');
    const y = parseFloat(rect.getAttribute('y') ?? '0');
    label.setAttribute('transform', `translate(${x + 12}, ${y + 6})`);
  });
  svg.setAttribute(DONE, '1');
}

function scan(): void {
  document
    .querySelectorAll<SVGSVGElement>('.docusaurus-mermaid-container svg')
    .forEach(enhance);
}

if (ExecutionEnvironment.canUseDOM) {
  const observer = new MutationObserver(() => scan());
  const start = () => {
    observer.observe(document.body, {childList: true, subtree: true});
    scan();
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
}

export function onRouteDidUpdate(): void {
  // Mermaid render bất đồng bộ, quét lại sau khi chuyển trang
  window.setTimeout(scan, 50);
}
