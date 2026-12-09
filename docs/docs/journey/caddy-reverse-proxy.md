---
sidebar_position: 7
title: 7. Caddy reverse proxy
---

# 7. Caddy: edge reverse proxy

## Vai trò

- Reverse proxy, routing theo hostname.
- Bỏ port backend khỏi URL.
- HTTPS nội bộ cho `*.home.lab` bằng CA riêng của Caddy (`tls internal`).
- Là cửa vào chung cho mọi service nằm ngoài K3s, cả nội bộ lẫn public.

Caddy chạy trong một LXC riêng: **`10.10.50.20`**.

## Hai loại site block

```mermaid
flowchart LR
  subgraph MAIN["WORK / Tailscale"]
    LAP@{ device: "laptop", label: "<b>Trình duyệt</b><br/>https://pve.home.lab" }
  end
  CF@{ device: "cloudflared", label: "<b>cloudflared</b><br/>pve.quocdinh.dev" }
  subgraph LAB["HOMELAB · 10.10.50.0/24"]
    CADDY@{ device: "caddy:64", label: "<b>Caddy</b><br/>10.10.50.20" }
    PVE@{ device: "proxmox:64", label: "<b>Proxmox</b><br/>10.10.50.10:8006" }
  end
  LAP e1@-->|https · tls internal| CADDY
  CF e3@-->|http| CADDY
  CADDY e2@-->|https| PVE
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  class e1 eMain
  class e3 ePublic
  class e2 eLab
  class MAIN zMain
  class LAB zLab
```

| Loại | Dạng địa chỉ | TLS | Ví dụ |
|---|---|---|---|
| **Nội bộ** | `xxx.home.lab` | Caddy tự cấp bằng `tls internal` | `pve.home.lab`, `aruba.home.lab`, `zte.home.lab` |
| **Public** | `http://xxx.quocdinh.dev` | Cloudflare terminate ở edge, cloudflared gửi HTTP vào Caddy | `pve.quocdinh.dev`, `auth.quocdinh.dev` |

## Caddyfile

File thật nằm trong repo ở `ops/ansible/roles/caddy/files/Caddyfile` và được đẩy lên máy qua Git, xem [chương 14](./caddy-gitops.md). Nội dung:

```text title="/etc/caddy/Caddyfile"
# Public, đi vào từ cloudflared
http://pve.quocdinh.dev {
    reverse_proxy https://10.10.50.10:8006 {
        transport http {
            tls_insecure_skip_verify  # Proxmox dùng self-signed cert
        }
    }
}

http://auth.quocdinh.dev {
    reverse_proxy 10.10.50.50:8080 {
        header_up X-Forwarded-Proto https
        header_up X-Forwarded-Host {host}
        header_up X-Forwarded-Port 443
    }
}

# Nội bộ, đi vào từ mạng Work hoặc Tailscale
pve.home.lab {
    tls internal
    reverse_proxy https://10.10.50.10:8006 {
        transport http {
            tls_insecure_skip_verify
        }
    }
}

aruba.home.lab {
    tls internal
    reverse_proxy https://10.10.12.3:4343 {
        transport http {
            tls_insecure_skip_verify
        }
    }
}

zte.home.lab {
    tls internal
    reverse_proxy https://192.168.4.3 {
        transport http {
            tls_insecure_skip_verify
        }
    }
}

# Ứng dụng trong K3s, đi qua Traefik (xem chương 13)
*.apps.home.lab, argocd.home.lab {
    tls internal
    reverse_proxy 10.10.50.200:80
}
```

:::info Vì sao Keycloak cần `header_up`
Request tới Keycloak đi HTTP từ Caddy, nhưng người dùng thật đang dùng HTTPS ở Cloudflare. Các header `X-Forwarded-*` báo cho Keycloak biết điều đó để nó sinh đúng URL `https://auth.quocdinh.dev` khi redirect. Phía Keycloak cũng cần bật proxy headers (`KC_PROXY_HEADERS=xforwarded`).
:::

:::note Khi bật firewall tách mạng
`aruba.home.lab` và `zte.home.lab` khiến Caddy (HOMELAB) gọi sang `10.10.12.3` và `192.168.4.3`. Hiện các mạng còn thông nhau nên chạy được. Khi bật [firewall policy](../reference/firewall-policy.md) (chặn HOMELAB đi vào WORK và Gia đình), cần rule ngoại lệ cho riêng Caddy `10.10.50.20` tới hai IP này.
:::

:::caution TODO
- Tạo LXC (template, vCPU/RAM), cài Caddy, systemd.
- Cài root CA của Caddy (`/var/lib/caddy/.local/share/caddy/pki/authorities/local/root.crt`) vào máy cá nhân để trình duyệt tin `*.home.lab`.
- Site block cho Immich nếu chuyển Immich qua Caddy.
:::
