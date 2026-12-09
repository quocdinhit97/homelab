# Homelab Journey

Tài liệu từng bước xây homelab (Proxmox · MikroTik · Caddy · Cloudflare Tunnel · PostgreSQL · K3s), viết bằng [Docusaurus](https://docusaurus.io) + Mermaid.

🌐 https://quocdinhit97.github.io/homelab/

## Chạy local

```bash
npm install
npm start            # tiếng Việt (mặc định), http://localhost:3000/
npm run start:en     # tiếng Anh
npm run build        # build cả 2 ngôn ngữ
```

> `npm start` chỉ chạy một locale mỗi lần. Để thử chuyển ngôn ngữ hãy dùng `npm run build && npm run serve`.

## Cấu trúc

```
docs/journey/      # Hành trình, kể chuyện theo thứ tự
docs/reference/    # Tham khảo: IP plan, firewall, DNS, BOM
i18n/en/...        # Bản dịch tiếng Anh (trang chưa dịch sẽ fallback tiếng Việt)
src/components/    # ProductCard (link affiliate Shopee), AffiliateDisclosure
```

## Quy ước

- **Không dùng `--` hay dấu gạch ngang (—) để ngăn cách đoạn hoặc ý.** Dùng dấu chấm, dấu phẩy, dấu hai chấm hoặc tách câu.

- **Sơ đồ** (Mermaid, xem `src/remark/mermaid-homelab.mjs`):
  ```
  flowchart LR
    PVE@{ device: "proxmox", label: "<b>Proxmox</b><br/>10.10.50.10" }   %% icon = static/img/devices/proxmox.svg
    CADDY@{ device: "caddy:64", label: "<b>Caddy</b>" }                   %% :64 = kích thước px
    subgraph LAB["HOMELAB · 10.10.50.0/24"]
      ...
    end
    CADDY e1@--> PVE
    e1@{ animate: true }   %% luồng chuyển động
    class e1 eLab          %% màu đường: eWan eMain eIot eLab ePublic eK8s eDb eBackup eDeny
    class LAB zLab         %% màu vùng:  zWan zMain zIot zLab zPublic zK8s zDb zBackup (+ zPlanned = viền đứt)
  ```
  Thêm icon mới: sửa `scripts/gen-icons.js` (simple-icons + Material Design Icons) rồi chạy `npm run icons`.
- **Node bấm được** (link sản phẩm): `click NodeId href "https://s.shopee.vn/..." _blank`, thêm 🛒 vào label.
- **Link sản phẩm** trong MDX: `<ProductCard ... href="https://s.shopee.vn/..." />`. Mọi trang có link affiliate phải có `<AffiliateDisclosure />`.
- **Không commit secret**: dùng placeholder `<TUNNEL_TOKEN>`, `<PASSWORD>`.
- Phần chưa viết đánh dấu bằng admonition `:::caution TODO`.

## Deploy

Push lên `main` → GitHub Actions build và deploy lên GitHub Pages.
Lần đầu: **Settings → Pages → Source: GitHub Actions**.

Local chạy ở root `/`. Trên GitHub Pages, workflow set `BASE_URL=/homelab/`. Nếu gắn custom domain thì bỏ biến này trong `.github/workflows/deploy.yml` (ở gốc repo `homelab`).
