/**
 * Remark plugin: tiền xử lý các code block ```mermaid trước khi Docusaurus render.
 *
 * 1. Shorthand icon thiết bị:
 *      PVE@{ device: "proxmox", label: "Proxmox" }
 *      PVE@{ device: "proxmox:72", label: "Proxmox" }   // kích thước tuỳ chọn (px)
 *    → PVE@{ img: "<baseUrl>img/devices/proxmox.svg", pos: "b", w: 56, h: 56, constraint: "on", label: "Proxmox" }
 *
 * 2. Tự thêm bảng màu dùng chung (classDef) vào cuối mọi flowchart:
 *    - Vùng mạng (subgraph):  class MAIN zMain
 *    - Luồng (edge id):        class e1,e2 ePublic
 */

const DEFAULT_SIZE = 56;

// Một màu cho mỗi vùng / loại luồng, giữ đồng bộ với bảng chú giải trong docs.
const PALETTE = {
  Wan: '#546E7A', // Internet / ISP
  Main: '#1E88E5', // WORK / MAIN
  Family: '#00ACC1', // Wi-Fi gia đình
  Iot: '#E53935', // IoT (không tin cậy)
  Lab: '#43A047', // HOMELAB
  Public: '#F38020', // Cloudflare / public traffic
  K8s: '#7E57C2', // Kubernetes
  Db: '#336791', // PostgreSQL
  Backup: '#6D4C41', // Backup / NAS
};

function sharedClassDefs() {
  const lines = ['', '%% ---- homelab palette (auto) ----'];
  for (const [name, color] of Object.entries(PALETTE)) {
    // Subgraph / zone: nền nhạt + viền + tiêu đề cùng màu
    lines.push(`classDef z${name} fill:${color}14,stroke:${color},stroke-width:2px,color:${color}`);
    // Edge: màu + nét dày
    lines.push(`classDef e${name} stroke:${color},stroke-width:3px`);
    // Node thường (không icon): nền màu nhạt
    lines.push(`classDef n${name} fill:${color}22,stroke:${color},stroke-width:1.5px`);
  }
  // Vùng "dự kiến" (viền đứt)
  lines.push('classDef zPlanned stroke-dasharray:6 4');
  // Luồng bị chặn
  lines.push('classDef eDeny stroke:#E53935,stroke-width:2px,stroke-dasharray:4 4');
  return lines.join('\n');
}

function transform(source, baseUrl) {
  let out = source.replace(
    /@\{\s*device:\s*"([\w-]+)(?::(\d+))?"\s*,?/g,
    (_m, name, size) => {
      const s = Number(size ?? DEFAULT_SIZE);
      return `@{ img: "${baseUrl}img/devices/${name}.svg", pos: "b", w: ${s}, h: ${s}, constraint: "on", `;
    },
  );

  // Chỉ thêm classDef cho flowchart (bỏ qua frontmatter và comment ở đầu)
  const body = out.replace(/^---[\s\S]*?---\s*/, '').replace(/^(\s*%%.*\n)*/, '');
  if (/^\s*(flowchart|graph)\b/.test(body)) {
    out = out.replace(/\s*$/, '') + '\n' + sharedClassDefs() + '\n';
  }
  return out;
}

function walk(node, fn) {
  fn(node);
  if (node.children) node.children.forEach((c) => walk(c, fn));
}

export default function mermaidHomelab(options = {}) {
  const baseUrl = options.baseUrl ?? '/';
  return (tree) => {
    walk(tree, (node) => {
      if (node.type === 'code' && node.lang === 'mermaid' && typeof node.value === 'string') {
        node.value = transform(node.value, baseUrl);
      }
    });
  };
}
