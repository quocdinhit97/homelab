---
sidebar_position: 8
title: 8. PostgreSQL
---

# 8. PostgreSQL chạy riêng trong LXC

## Vì sao chạy riêng trong LXC

- Chạy **native trong LXC**, độc lập với K3s, để ổn định và dễ backup.
- **Không** đặt data directory trên NFS. Dùng SSD/NVMe local, còn backup thì đẩy ra NAS.
- **Không** public cổng `5432`.

| Thuộc tính | Giá trị |
|---|---|
| IP | `10.10.50.25` |
| Port | `5432` |
| DNS | `postgres.home.lab` (cần record riêng trỏ `10.10.50.25`, xem [chương 6](./internal-dns.md)) |
| Tài nguyên ban đầu | 1-2 vCPU · 1-2 GB RAM · 20-40 GB SSD |
| Start at boot | Yes |
| Trạng thái | Đã chạy, **chưa có database của app nào** |

:::note Immich chưa dùng PostgreSQL này
Immich trên laptop đang dùng PostgreSQL riêng chạy trong Docker (bản có extension vector của Immich). Chưa có kế hoạch chuyển sang LXC này.
:::

## Mỗi app một database + role

```mermaid
flowchart LR
  PG@{ device: "postgresql:64", label: "<b>PostgreSQL</b><br/>10.10.50.25" }
  UDB@{ device: "postgresql:44", label: "<b>user_db</b>" }
  ODB@{ device: "postgresql:44", label: "<b>order_db</b>" }
  PDB@{ device: "postgresql:44", label: "<b>payment_db</b>" }
  UA@{ device: "user:44", label: "role <b>user_app</b>" }
  OA@{ device: "user:44", label: "role <b>order_app</b>" }
  PA@{ device: "user:44", label: "role <b>payment_app</b>" }
  PG e1@--> UDB
  PG e2@--> ODB
  PG e3@--> PDB
  UDB e4@---|owner| UA
  ODB e5@---|owner| OA
  PDB e6@---|owner| PA
  class e1,e2,e3 eDb
  class e4,e5,e6 eLab
```

Application **không bao giờ** dùng superuser. Schema/table do app tự migrate bằng Flyway/Liquibase.

```sql
-- TODO: script provision mẫu
CREATE ROLE user_app LOGIN PASSWORD '<PASSWORD>';
CREATE DATABASE user_db OWNER user_app;
```

## `pg_hba.conf`

```ini title="pg_hba.conf"
host    all    all    10.10.12.0/24    scram-sha-256
host    all    all    10.10.50.0/24    scram-sha-256
```

Vì policy theo subnet, tạo app mới chỉ cần provision DB và role, không phải sửa `pg_hba.conf`.

## Truy cập từ bên ngoài

```mermaid
flowchart LR
  subgraph OUT["Bên ngoài"]
    DG@{ device: "dbclient", label: "<b>DataGrip / DBeaver</b><br/>localhost:5433" }
  end
  subgraph LAB["HOMELAB · 10.10.50.0/24"]
    SSH@{ device: "ssh", label: "<b>SSH host</b>" }
    PG@{ device: "postgresql", label: "<b>PostgreSQL</b><br/>10.10.50.25:5432" }
  end
  DG e1@-->|SSH tunnel| SSH
  SSH e2@-->|5432| PG
  e1@{ animate: true }
  e2@{ animate: true }
  class e1 eWan
  class e2 eDb
  class OUT zWan
  class LAB zLab
```

| Cách | Khi nào dùng |
|---|---|
| SSH local port forward | Nhanh, khi đã có SSH vào homelab |
| Tailscale subnet router | **Đang dùng**: kết nối thẳng `10.10.50.25:5432`, xem [chương 11](./tailscale.md) |
| Cloudflare WARP / private network | Muốn đi tiếp theo hướng Cloudflare Zero Trust |

```bash
ssh -L 5433:10.10.50.25:5432 <user>@<ssh-host>
```
