# Ghi nhớ khi làm việc với repo homelab

Đọc file này trước mỗi lần làm việc. Mục tiêu: giữ đúng kiến trúc, không làm hỏng những gì đang chạy.

## Đọc gì trước

1. `ARCHITECTURE.md`: thiết bị, IP, service, luồng mạng, kế hoạch. **Nguồn sự thật** về trạng thái hiện tại.
2. `ops/README.md`: cách tổ chức hạ tầng dưới dạng code.
3. `docs/docs/reference/`: IP plan, DNS, firewall chi tiết.

## Cấu trúc repo

| Thư mục | Vai trò |
|---|---|
| `docs/` | Web tài liệu (Docusaurus, vi + en). Nội dung ở `docs/docs/`, bản tiếng Anh ở `docs/i18n/en/`. |
| `ops/` | Hạ tầng dưới dạng code: `tofu/` → `ansible/` → `kubernetes/`. |
| `.github/workflows/deploy.yml` | Build `docs/` và deploy lên `quocdinhit97.github.io/homelab/`. |

## Luật kiến trúc (không được phá)

- **3 lớp trong `ops/`, đúng việc của mình**: OpenTofu tạo máy và cấu hình thiết bị mạng (Proxmox, MikroTik, Cloudflare). Ansible cài phần mềm trong máy. Argo CD lo mọi thứ trong K3s. Không dùng Ansible để tạo VM, không `kubectl apply` tay thứ gì Argo CD đang quản lý (trừ `bootstrap/` và `projects/` lúc dựng lại).
- **Argo CD**: Application nằm ở `ops/kubernetes/applications/`, chart ở `ops/kubernetes/apps/` hoặc `ops/kubernetes/platform/`. Mọi `repoURL` là `https://github.com/quocdinhit97/homelab.git`, `path` bắt đầu bằng `ops/kubernetes/`. App dùng `project: homelab`.
- **Mạng**: 4 mạng cố định (Gia đình `192.168.4.0/24`, Work `10.10.12.0/24`, IoT `192.168.10.0/24` VLAN 10, Homelab `10.10.50.0/24`). IP tĩnh dùng dải `.2` đến `.99`. Thêm máy mới thì cập nhật IP plan trước khi tạo.
- **Truy cập**: mọi HTTP(S) đi qua Caddy `10.10.50.20`. Nội bộ dùng `*.home.lab` (MikroTik DNS → Caddy, `tls internal`). Public dùng `*.quocdinh.dev` qua Cloudflare Tunnel → Caddy. App trong K3s dùng `*.apps.home.lab` (nội bộ) và `*.apps.quocdinh.dev` (public), Caddy chỉ trỏ vào VIP Traefik `10.10.50.200`, không trỏ vào Pod. Thêm app mới chỉ cần Ingress với IngressClass `traefik`, không sửa Caddy.
- **Không port-forward từ WAN.** Không public PostgreSQL `5432`. Giao diện quản trị public phải có Cloudflare Access. Quản trị từ xa dùng Tailscale.
- **K3s**: master là VM `10.10.50.30` (node `k3s-master`), worker là Dell. `servicelb` và `traefik` đi kèm K3s đã tắt; MetalLB (L2, pool `10.10.50.200-220`, chỉ quảng bá trên `k3s-master`) và Traefik do Argo CD cài từ `ops/kubernetes/platform/`. CRD-dependent config dùng sync-wave và `SkipDryRunOnMissingResource`. Argo CD tự quản lý chính nó qua Application `argocd`; đổi cấu hình Argo CD bằng cách sửa `ops/kubernetes/bootstrap/argocd/values.yaml` và push, không `helm upgrade` tay. Phiên bản chart trong lệnh bootstrap và trong `applications/argocd.yaml` phải giống nhau.
- **Immich** ở lại Docker trên Dell cho tới khi có storage dùng chung. Không chuyển vào K3s trước khi có backup.
- **Caddy**: chỉ sửa `ops/ansible/roles/caddy/files/Caddyfile` qua PR. Workflow `caddy.yml` validate khi mở PR và triển khai khi merge. Không sửa tay trên LXC (sẽ bị ghi đè). Workflow chạy trên self-hosted runner chỉ được nhận PR từ chính repo, không từ fork.
- **PostgreSQL** `10.10.50.25` chạy ngoài K3s. Mỗi app một database và một role, không dùng superuser.
- **Firewall tách mạng chưa bật.** Khi bật phải mở kèm các ngoại lệ ghi trong `docs/docs/reference/firewall-policy.md`.

## Secret

- Không bao giờ commit secret dạng plain text: token tunnel, mật khẩu, key, kubeconfig, `*.tfvars`, `*.tfstate`.
- Trong tài liệu dùng placeholder: `<TUNNEL_TOKEN>`, `<PASSWORD>`.
- Secret cần lưu trong repo thì mã hóa bằng SOPS + age (`*.sops.yaml`).

## Quy ước tài liệu (`docs/`)

- **Giọng văn**: dẫn dắt người đọc từng bước, như một câu chuyện cùng nhau build homelab và học công nghệ mới. Mỗi phần trả lời: nó hoạt động thế nào, vì sao làm vậy, có những cách nào và cách nào tốt hơn, sau này sẽ đi tiếp ra sao.
- **Không** viết kiểu nhật ký quyết định hay biên bản: tránh "như đã thống nhất", "quyết định:", "giai đoạn 1, giai đoạn 2", "hiện tại đã làm X". Kể như đang khám phá và làm cùng người đọc.
- Lệnh và cấu hình luôn kèm giải thích từng tham số quan trọng.
- Viết tiếng Việt. Không dùng `--` hay dấu `—` để ngăn ý, dùng dấu chấm, phẩy, hai chấm.
- Phần chưa có ghi `:::caution TODO`. Phần chưa triển khai đánh dấu 🚧.
- Sơ đồ Mermaid dùng cú pháp `device: "..."`, icon ở `docs/static/img/devices/`, thêm icon mới bằng `docs/scripts/gen-icons.js` rồi `npm run icons`.
- Thêm chương mới thì thêm vào `docs/sidebars.ts`.
- Sửa xong chạy `npm run build` trong `docs/` để chắc không có link hỏng.

## Khi hướng dẫn chủ repo làm

Chỉ từng bước. Mỗi bước giải thích nguyên lý hoạt động, vì sao làm như vậy, cách nào tốt hơn, và tương lai sẽ đi tới đâu.

## Khi thay đổi hệ thống

Cập nhật **cùng lúc**: `ARCHITECTURE.md`, trang liên quan trong `docs/docs/` (IP plan, DNS, sơ đồ), và code trong `ops/`. Không commit hay push khi chủ repo chưa đồng ý.
