# kubernetes/platform

Thành phần nền của cluster, mỗi thứ một thư mục. Application tương ứng nằm ở `../applications/`.

| Thư mục | Nội dung | Application |
|---|---|---|
| `metallb/` | IPAddressPool `10.10.50.200-220`, L2Advertisement chỉ trên `k3s-master` | `metallb` (chart), `metallb-config` (thư mục này) |
| `traefik/` | Values cho chart Traefik, IP cố định `10.10.50.200` | `traefik` |

Sắp tới: cert-manager, Sealed Secrets hoặc SOPS.
