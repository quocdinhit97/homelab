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
| Ảnh, video gốc | `/mnt/photos/immich/library` (SSD qua USB) | Restic hoặc Kopia, chạy định kỳ |
| Database | Container PostgreSQL của Immich trên ổ trong máy | Dump ra file (`pg_dumpall` hoặc bản dump tự động của Immich trong `UPLOAD_LOCATION/backups`), rồi Restic/Kopia sao lưu cùng ảnh |

### Nguyên tắc 3-2-1

- **3** bản dữ liệu: bản gốc trên Dell và 2 bản sao.
- **2** loại thiết bị khác nhau: một bản ở NAS hoặc ổ ngoài trong nhà.
- **1** bản ở ngoài nhà: cloud, ví dụ Backblaze B2.

```mermaid
flowchart LR
  subgraph DELL["Dell 5559"]
    IMM@{ device: "immich", label: "<b>Immich</b><br/>ảnh + DB dump" }
    R@{ device: "backup", label: "<b>Restic / Kopia</b><br/>chạy theo lịch" }
  end
  NAS@{ device: "nas", label: "<b>NAS / ổ ngoài</b><br/>trong nhà" }
  B2@{ device: "cloudflare", label: "<b>Cloud</b><br/>vd. Backblaze B2" }
  IMM e1@--> R
  R e2@-->|bản 2| NAS
  R e3@-->|bản 3, mã hóa| B2
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  class e1 eMain
  class e2,e3 eBackup
  class DELL zMain
```

Restic và Kopia đều mã hóa, khử trùng lặp và chỉ gửi phần thay đổi, nên ảnh mới chụp chỉ tốn vài phút mỗi lần.

**Quyết định:** Immich tạm thời vẫn chạy trên Docker, chưa chuyển vào K3s. Backup làm trước, chuyển sau khi có storage dùng chung. Xem [chương 10](./k3s-roadmap.md#immich-tạm-thời-giữ-trên-docker).

:::caution TODO
Chọn Restic hay Kopia, mua NAS hoặc ổ ngoài, tạo bucket cloud, viết lịch chạy (systemd timer), retention, và **test restore** thử một album.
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
