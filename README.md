# Homelab

Toàn bộ homelab của mình trong một repo.

| Thư mục | Nội dung |
|---|---|
| [`docs/`](./docs) | Web tài liệu toàn bộ hệ thống (Docusaurus), deploy lên https://quocdinhit97.github.io/homelab/ |
| [`ops/`](./ops) | Hạ tầng dưới dạng code: OpenTofu, Ansible, Argo CD |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Tóm tắt kiến trúc: thiết bị, IP, service, luồng mạng, kế hoạch |
| [`CLAUDE.md`](./CLAUDE.md) | Luật kiến trúc và quy ước khi làm việc với repo |

## Chạy web tài liệu ở máy

```bash
cd docs
npm install
npm start
```

## Quy ước

- Không commit secret. Dùng placeholder như `<TUNNEL_TOKEN>`, `<PASSWORD>`.
- Khi hệ thống thay đổi, cập nhật `ARCHITECTURE.md` cùng lúc với tài liệu trong `docs/`.
