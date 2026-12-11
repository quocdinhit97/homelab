import type {SidebarsConfig} from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  journeySidebar: [
    'intro',
    {
      type: 'category',
      label: 'Hành trình',
      collapsed: false,
      items: [
        'journey/starting-point',
        'journey/network-segmentation',
        'journey/old-laptop',
        'journey/cloudflare-tunnel',
        'journey/mini-pc-proxmox',
        'journey/internal-dns',
        'journey/caddy-reverse-proxy',
        'journey/postgresql',
        'journey/backup-resilience',
        'journey/k3s-roadmap',
        'journey/tailscale',
        'journey/infrastructure-as-code',
        'journey/metallb-traefik',
        'journey/caddy-gitops',
        'journey/public-apps-gitops',
        'journey/cloudflare-opentofu',
        'journey/argocd-sso',
      ],
    },
  ],
  referenceSidebar: [
    'reference/architecture-overview',
    'reference/ip-plan',
    'reference/firewall-policy',
    'reference/dns-records',
    'reference/bill-of-materials',
    'reference/hardware-review',
  ],
};

export default sidebars;
