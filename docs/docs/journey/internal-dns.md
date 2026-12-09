---
sidebar_position: 6
title: 6. DNS nội bộ
---

# 6. DNS nội bộ bằng MikroTik

## Vấn đề

Nhớ `https://10.10.50.10:8006` cho từng service thì rất mệt. Cần gõ được `pve.home.lab`.

## Quyết định: không dùng AdGuard chỉ để làm local DNS

MikroTik vốn đã làm DNS resolver/cache, chỉ cần thêm **static DNS**. Không cần chạy thêm một service chỉ để cấp domain nội bộ.

:::caution TODO
Nếu trước đó đã thử AdGuard/Pi-hole thì kể lại ở đây.
:::

## Luồng phân giải

```mermaid
sequenceDiagram
  autonumber
  box rgba(30,136,229,0.10) MAIN
    participant L as 💻 Laptop
  end
  box rgba(84,110,122,0.10) Router
    participant M as 🧭 MikroTik 10.10.12.1
  end
  box rgba(243,128,32,0.10) Internet
    participant U as 🌐 Upstream DNS
  end
  L->>M: pve.home.lab?
  M-->>L: 10.10.50.20 (static → Caddy)
  L->>M: github.com?
  M->>U: forward
  U-->>M: 140.82.x.x
  M-->>L: 140.82.x.x (cache)
```

:::warning Vì sao `*.home.lab` trỏ về Caddy chứ không phải từng máy?
DNS chỉ trả về IP, không xử lý được port. Muốn bỏ `:8006` khỏi URL thì request phải đi vào **Caddy** trước (`10.10.50.20:443`), rồi Caddy mới proxy sang `10.10.50.10:8006`. Vì vậy mọi tên `*.home.lab` đều trỏ về Caddy. Xem [chương 7](./caddy-reverse-proxy.md).
:::

## Thực hiện

Mọi tên `*.home.lab` trỏ về Caddy `10.10.50.20`. Ví dụ với từng record:

```bash
/ip dns set allow-remote-requests=yes servers=TODO
/ip dns static add name=pve.home.lab   address=10.10.50.20
/ip dns static add name=aruba.home.lab address=10.10.50.20
/ip dns static add name=zte.home.lab   address=10.10.50.20
```

Hoặc gom lại bằng một record regexp:

```bash
/ip dns static add regexp="^.*\\.home\\.lab\$" address=10.10.50.20
```

:::warning PostgreSQL không đi qua Caddy được
Caddy chỉ proxy HTTP/HTTPS. Nếu `postgres.home.lab` cũng trỏ về Caddy thì client database không kết nối được `5432`. Thêm một record riêng `postgres.home.lab → 10.10.50.25` (record cụ thể được ưu tiên hơn regexp).
:::

:::caution TODO
Ghi lại cấu hình thật đang dùng (từng record hay regexp) và upstream DNS (`servers=`).
:::

## Phân giải từ xa qua Tailscale

Khi ở ngoài, máy cá nhân vẫn gõ được `pve.home.lab`: Tailscale **Split DNS** gửi riêng các truy vấn `home.lab` về MikroTik (`10.10.12.1`, `10.10.50.1`) qua subnet router. Chi tiết ở [chương 11](./tailscale.md).

:::note `home.lab` hay `home.arpa`?
`home.arpa` là suffix chuẩn (RFC 8375) cho mạng gia đình. Hệ thống của mình đã dùng `home.lab` nên giữ nguyên; nếu làm lại từ đầu thì nên dùng `home.arpa`.
:::
