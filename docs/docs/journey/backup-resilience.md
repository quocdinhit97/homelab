---
sidebar_position: 9
title: 9. Backup & độ ổn định
---

import {Products} from '@site/src/components/ProductCard';

# 9. Backup & độ ổn định

:::danger Hiện trạng: chưa có backup nào
- **Immich** (laptop): ảnh gốc trên SSD qua USB và database PostgreSQL trong Docker đều chưa được sao lưu.
- **Proxmox**: chưa có backup job cho các LXC, VM.
- **NAS**: chưa có, vẫn nằm trong danh sách dự kiến.

Ảnh là dữ liệu không thể tạo lại, nên Immich là thứ cần backup đầu tiên.
:::

## Backup Immich

Immich cần sao lưu **cả hai** phần, thiếu một phần là không khôi phục được đầy đủ:

| Phần | Nằm ở | Cách sao lưu |
|---|---|---|
| Ảnh, video gốc | `/mnt/photos/immich/library` (SSD qua USB) | Sao chép sang ổ hoặc máy khác (rsync, restic) |
| Database | Container `immich_postgres` trên ổ trong máy | Immich tự dump định kỳ vào `UPLOAD_LOCATION/backups`, hoặc `pg_dumpall` |

:::caution TODO
Chọn đích backup (NAS, ổ ngoài, cloud), lịch chạy, retention và **test restore**.
:::

## Hai lớp backup cho PostgreSQL

```mermaid
flowchart LR
  subgraph LAB["HOMELAB"]
    PG@{ device: "postgresql:64", label: "<b>PostgreSQL</b> LXC" }
    PVE@{ device: "proxmox", label: "<b>Proxmox</b><br/>vzdump" }
  end
  subgraph STORE["Backup storage"]
    NAS@{ device: "nas:64", label: "<b>NAS</b>" }
  end
  PG e1@-->|pg_dump| NAS
  PG e2@-->|snapshot| PVE
  PVE e3@-->|LXC backup| NAS
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  class e1 eDb
  class e2,e3 eBackup
  class LAB zLab
  class STORE zBackup
```

:::caution TODO
Lịch backup, retention, script `pg_dump`, cấu hình backup job trong Proxmox, và **test restore**.
:::

## Tự phục hồi sau mất điện

```mermaid
flowchart LR
  P@{ device: "ups", label: "<b>Có điện lại</b>" }
  B@{ device: "thinkcentre", label: "<b>BIOS</b><br/>auto power-on" }
  V@{ device: "proxmox", label: "<b>Proxmox</b> boot" }
  S@{ device: "autostart", label: "<b>Start at boot</b><br/>theo thứ tự" }
  D@{ device: "systemd", label: "<b>systemd</b><br/>services" }
  P e1@--> B
  B e2@--> V
  V e3@--> S
  S e4@--> D
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  class e1,e2,e3,e4 eLab
```

## Nâng cấp tiếp theo: UPS

Mất điện đột ngột khi database hoặc VM đang ghi disk có thể làm hỏng dữ liệu. UPS là nâng cấp quan trọng nhất ở giai đoạn này.

:::caution TODO
Model UPS (link Shopee), NUT để shutdown an toàn.
:::

## Thiết bị trong chương này

<Products ids={['ups']} hideChapterLink />
