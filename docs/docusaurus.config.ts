import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import mermaidHomelab from './src/remark/mermaid-homelab.mjs';

// Local: http://localhost:3000/ (root).
// GitHub Pages (project site): CI set BASE_URL=/homelab/ (repo homelab, site nằm trong thư mục docs/).
// Nếu sau này gắn custom domain (vd. homelab.quocdinh.dev) thì bỏ BASE_URL trong workflow là xong.
const baseUrl = process.env.BASE_URL ?? '/';

const config: Config = {
  title: 'Homelab Journey',
  tagline: 'Từ con số 0 đến một homelab chạy 24/7 với Proxmox, MikroTik, Caddy, Cloudflare Tunnel, PostgreSQL, K3s',
  favicon: 'img/logo.svg',

  url: 'https://quocdinhit97.github.io',
  baseUrl,
  organizationName: 'quocdinhit97',
  projectName: 'homelab',
  trailingSlash: false,

  onBrokenLinks: 'throw',

  i18n: {
    defaultLocale: 'vi',
    locales: ['vi', 'en'],
    localeConfigs: {
      vi: {label: 'Tiếng Việt', htmlLang: 'vi-VN'},
      en: {label: 'English', htmlLang: 'en-US'},
    },
  },

  markdown: {
    mermaid: true,
    hooks: {onBrokenMarkdownLinks: 'warn'},
  },
  themes: ['@docusaurus/theme-mermaid'],
  clientModules: ['./src/clientModules/mermaidEnhance.ts'],

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          // Shorthand `device: "proxmox"` + bảng màu dùng chung cho sơ đồ Mermaid
          beforeDefaultRemarkPlugins: [[mermaidHomelab, {baseUrl}]],
          routeBasePath: 'docs',
          editUrl: 'https://github.com/quocdinhit97/homelab/tree/main/docs/',
          // Lấy ngày cập nhật từ git log, chỉ bật trên CI (repo local chưa có commit sẽ lỗi)
          showLastUpdateTime: !!process.env.CI,
        },
        blog: false,
        theme: {customCss: './src/css/custom.css'},
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    colorMode: {respectPrefersColorScheme: true},
    mermaid: {
      theme: {light: 'neutral', dark: 'dark'},
      options: {
        // 'loose' để dùng `click Node href "..."` trong sơ đồ (link sản phẩm).
        // Toàn bộ sơ đồ do tác giả viết, không nhận input từ người dùng.
        securityLevel: 'loose',
        flowchart: {curve: 'basis', nodeSpacing: 45, rankSpacing: 60, padding: 12},
      },
    },
    navbar: {
      title: 'Homelab Journey',
      logo: {alt: 'Homelab logo', src: 'img/logo.svg'},
      items: [
        {type: 'docSidebar', sidebarId: 'journeySidebar', position: 'left', label: 'Hành trình'},
        {type: 'docSidebar', sidebarId: 'referenceSidebar', position: 'left', label: 'Tham khảo'},
        {to: '/docs/reference/bill-of-materials', position: 'left', label: 'Thiết bị'},
        {type: 'localeDropdown', position: 'right'},
        {href: 'https://github.com/quocdinhit97/homelab', label: 'GitHub', position: 'right'},
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Nội dung',
          items: [
            {label: 'Bắt đầu', to: '/docs/intro'},
            {label: 'Sơ đồ tổng thể', to: '/docs/reference/architecture-overview'},
            {label: 'Thiết bị (BOM)', to: '/docs/reference/bill-of-materials'},
          ],
        },
        {
          title: 'Khác',
          items: [{label: 'GitHub', href: 'https://github.com/quocdinhit97/homelab'}],
        },
      ],
      copyright: `Một số link sản phẩm là link affiliate Shopee. Bạn không phải trả thêm, mình nhận một khoản hoa hồng nhỏ. © ${new Date().getFullYear()} Homelab Journey.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
      additionalLanguages: ['bash', 'yaml', 'ini', 'nginx', 'sql'],
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
