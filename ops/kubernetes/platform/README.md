# kubernetes/platform

Thành phần nền của cluster, mỗi thứ một thư mục. Application tương ứng nằm ở `../applications/`.

| Thư mục | Nội dung | Application |
|---|---|---|
| `metallb/` | IPAddressPool `10.10.50.200-220`, L2Advertisement chỉ trên `k3s-master` | `metallb` (chart), `metallb-config` (thư mục này) |
| `traefik/` | Values cho chart Traefik, IP cố định `10.10.50.200` | `traefik` |
| `external-dns/` | Values cho chart external-dns (Cloudflare, `quocdinh.dev`, `vivu.dev`), `secret/` chứa API token mã hóa SOPS | `external-dns` |
| `argocd-sso/` | Client secret Keycloak cho Argo CD SSO (Secret `argocd-oidc-keycloak`, mã hóa SOPS). Cấu hình OIDC và RBAC nằm ở `bootstrap/argocd/values.yaml` | `argocd-sso` |
| `cloudflared/` | Connector của tunnel `homelab-k3s` (2 Pod), chuyển mọi hostname vào Traefik, credentials mã hóa SOPS | `cloudflared` |

Secret trong thư mục này là file `*.sops.yaml`, Argo CD giải mã bằng KSOPS (cấu hình trong `bootstrap/argocd/values.yaml`). File `*.example.yaml` là mẫu chưa mã hóa, không chứa secret thật.
