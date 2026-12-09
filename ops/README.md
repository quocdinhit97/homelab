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
    ├── bootstrap/      # root-app.yaml (app-of-apps), apply tay 1 lần sau khi cài Argo CD
    ├── projects/       # AppProject, apply tay cùng bootstrap
    ├── applications/   # Argo CD Application, root-app tự sync thư mục này
    ├── platform/       # thành phần nền của cluster: metallb, traefik/gateway, cert-manager, sealed-secrets
    └── apps/           # Helm chart của từng ứng dụng (vd. nginx-demo)
```

## Dựng lại từ đầu

1. `tofu/`: tạo VM/LXC, cấu hình MikroTik, Cloudflare. 🚧 chưa có code.
2. `ansible/`: cài K3s (VM `10.10.50.30` làm master, Dell `10.10.12.50` làm worker) và các service trong LXC. 🚧 chưa có code.
3. Cài Argo CD vào K3s, rồi:
   ```bash
   kubectl apply -f ops/kubernetes/projects/
   kubectl apply -f ops/kubernetes/bootstrap/root-app.yaml
   ```
   Từ đây Argo CD tự sync `ops/kubernetes/applications/`.

## Thêm một ứng dụng vào K3s

1. Tạo chart ở `kubernetes/apps/<ten-app>/`.
2. Tạo `kubernetes/applications/<ten-app>.yaml` với `project: homelab`, `path: ops/kubernetes/apps/<ten-app>`.
3. Commit, push. Argo CD tự deploy.

## Secret

- Không commit secret dạng plain text, kể cả trong `values.yaml`, `*.tfvars`, inventory.
- Mã hóa bằng **SOPS + age** trước khi commit (file `*.sops.yaml`). Trong cluster dùng sealed-secrets hoặc SOPS. 🚧 chưa cấu hình.
- State của OpenTofu (`*.tfstate`) chứa secret, không commit, cất ngoài repo.
