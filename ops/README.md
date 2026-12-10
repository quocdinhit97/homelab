# ops: hạ tầng dưới dạng code

Mọi thứ để dựng lại homelab từ đầu. Chia 3 lớp, chạy **theo thứ tự từ trên xuống**. Lớp dưới không được làm việc của lớp trên.

| # | Lớp | Thư mục | Công cụ | Làm gì |
|---|---|---|---|---|
| 1 | Hạ tầng | `tofu/` | OpenTofu | Tạo VM/LXC trên Proxmox, cấu hình MikroTik, Cloudflare (tunnel, DNS, Access) |
| 2 | Cấu hình máy | `ansible/` | Ansible | Cài và cấu hình phần mềm bên trong máy: K3s, Caddy, PostgreSQL, Tailscale, cloudflared, Keycloak |
| 3 | Cluster | `kubernetes/` | Argo CD + Helm | Mọi thứ chạy trong K3s |

```
ops/
├── tofu/
│   ├── proxmox/        # VM, LXC (provider bpg/proxmox)
│   ├── mikrotik/       # VLAN, DHCP lease, DNS static, firewall (provider terraform-routeros/routeros)
│   ├── cloudflare/     # tunnel, DNS record, Access
│   └── modules/        # module dùng chung
├── ansible/
│   ├── inventory/      # Dell, VM K3s, các LXC
│   └── playbooks/      # mỗi service một playbook
└── kubernetes/
    ├── bootstrap/      # root-app.yaml (app-of-apps) + argocd/values.yaml, dùng lúc bootstrap
    ├── projects/       # AppProject, apply tay cùng bootstrap
    ├── applications/   # Argo CD Application, root-app tự sync thư mục này
    ├── platform/       # thành phần nền của cluster: metallb, traefik/gateway, cert-manager, sealed-secrets
    └── apps/           # Helm chart của từng ứng dụng (vd. nginx-demo)
```

## Dựng lại từ đầu

1. `tofu/`: tạo VM/LXC, cấu hình MikroTik, Cloudflare. Có `tofu/cloudflare` (tunnel cũ, DNS ngoài K3s, Access + Keycloak, xem README trong thư mục và chương 16 trong `docs/`). Proxmox, MikroTik 🚧.
2. `ansible/`: cài K3s và các service trong LXC. Hiện có role `caddy` (Caddyfile qua PR, workflow `.github/workflows/caddy.yml`, chương 14 trong `docs/`). Các role khác 🚧. Hiện K3s đã cài tay: master là VM `10.10.50.30`, worker là Dell (`dell-worker`). Xem chương 10 trong `docs/`.
3. **Bootstrap Argo CD** (chạy tay 1 lần, từ máy có kubeconfig, đứng ở gốc repo):
   ```bash
   helm repo add argo https://argoproj.github.io/argo-helm && helm repo update
   helm upgrade --install argocd argo/argo-cd -n argocd --create-namespace \
     --version 10.0.1 -f ops/kubernetes/bootstrap/argocd/values.yaml
   kubectl apply -f ops/kubernetes/projects/ -f ops/kubernetes/bootstrap/root-app.yaml
   ```
   - `--version` phải giống `targetRevision` trong `kubernetes/applications/argocd.yaml`.
   - Từ đây root app sync `kubernetes/applications/`, trong đó có Application `argocd`: Argo CD tự quản lý chính nó. Muốn đổi cấu hình Argo CD thì sửa `bootstrap/argocd/values.yaml` rồi push, không chạy `helm` tay nữa.
   - Mật khẩu admin lần đầu: `kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}"` (base64).
   - Nếu repo `homelab` để private, phải thêm credential cho repo trước (🚧 TODO).
   - **Trước** lệnh `helm` ở trên, tạo Secret chứa private key age để repo-server giải mã SOPS (KSOPS):
     ```bash
     kubectl create namespace argocd
     kubectl -n argocd create secret generic sops-age --from-file=keys.txt=<đường dẫn tới keys.txt>
     ```

### Thứ tự triển khai tiếp theo trong cluster

1. Argo CD (bước 3 ở trên). ✅
2. Tắt `servicelb`, `traefik` đi kèm K3s, rồi MetalLB (pool `.200-.220`) và Traefik (VIP `.200`) qua Argo CD. ✅ Xem chương 13 trong `docs/`.
3. SOPS + age, KSOPS trong Argo CD. Xem chương 15 trong `docs/`.
4. Public app: external-dns (Cloudflare) + tunnel `homelab-k3s` (cloudflared trong cluster → Traefik). `nginx-demo.quocdinh.dev` chạy trọn từ Internet tới Pod. Xem chương 15.

## Thêm một ứng dụng vào K3s

1. Tạo chart ở `kubernetes/apps/<ten-app>/`.
2. Tạo `kubernetes/applications/<ten-app>.yaml` với `project: homelab`, `path: ops/kubernetes/apps/<ten-app>`, `destination.namespace: <ten-app>` và `CreateNamespace=true`.
3. Commit, push. Argo CD tự deploy.
4. Muốn public: thêm host `<ten-app>.quocdinh.dev` (hoặc domain khác trong `domainFilters` của external-dns) vào Ingress. external-dns tự tạo CNAME về tunnel `homelab-k3s`. Xóa host thì record tự xóa.

## Secret

- Không commit secret dạng plain text, kể cả trong `values.yaml`, `*.tfvars`, inventory.
- Mã hóa bằng **SOPS + age** trước khi commit (file `*.sops.yaml`, quy tắc ở `.sops.yaml` gốc repo). Trong cluster, Argo CD giải mã bằng KSOPS: thư mục có `kustomization.yaml` + `secret-generator.yaml` trỏ tới file `*.sops.yaml`.
- Private key age (`keys.txt`) không commit, cất thêm một bản ngoài máy. Trong cluster nó nằm ở Secret `argocd/sops-age`.
- State của OpenTofu (`*.tfstate`) chứa secret, không commit, cất ngoài repo.
