const fs = require('fs');
const path = require('path');
const mdi = require('@iconify-json/mdi/icons.json');
const out = process.argv[2];
fs.mkdirSync(out, {recursive: true});
const si = (n) => fs.readFileSync(require.resolve(`simple-icons/icons/${n}.svg`), 'utf8').replace(/^.*?<\/title>/s, '').replace(/<\/svg>\s*$/, '');
const md = (n) => { const i = mdi.icons[n]; if (!i) throw new Error(n); return i.body; };
// name: [source, glyph, background, glyphColor]
const icons = {
  internet:    [md, 'web', '#546E7A'],
  user:        [md, 'account', '#546E7A'],
  modem:       [md, 'router-wireless', '#78909C'],
  mikrotik:    [si, 'mikrotik', '#293239'],
  cloudflare:  [si, 'cloudflare', '#F38020'],
  cloudflared: [md, 'tunnel', '#F38020'],
  thinkcentre: [md, 'desktop-tower', '#E2231A'],
  proxmox:     [si, 'proxmox', '#E57000'],
  caddy:       [si, 'caddy', '#1F88C0'],
  postgresql:  [si, 'postgresql', '#336791'],
  k3s:         [si, 'k3s', '#FFC61C', '#1b1b1b'],
  kubernetes:  [si, 'kubernetes', '#326CE5'],
  traefik:     [si, 'traefikproxy', '#24A1C1'],
  metallb:     [md, 'lan', '#7E57C2'],
  laptop:      [md, 'laptop', '#1E88E5'],
  phone:       [md, 'cellphone', '#1E88E5'],
  camera:      [md, 'cctv', '#E53935'],
  smartplug:   [md, 'power-plug', '#E53935'],
  lightbulb:   [md, 'lightbulb-on', '#E53935'],
  tv:          [md, 'television', '#00ACC1'],
  ssh:         [md, 'console', '#455A64'],
  dbclient:    [md, 'database-search', '#5C6BC0'],
  nas:         [md, 'nas', '#6D4C41'],
  backup:      [md, 'harddisk', '#6D4C41'],
  ups:         [md, 'battery-charging-high', '#43A047'],
  dns:         [md, 'dns', '#00897B'],
  firewall:    [md, 'shield-lock', '#C62828'],
  tailscale:   [si, 'tailscale', '#242424'],
  keycloak:    [si, 'keycloak', '#4D4D4D'],
  lxc:         [si, 'linuxcontainers', '#333333'],
  autostart:   [md, 'restart', '#43A047'],
  systemd:     [md, 'cog-play', '#455A64'],
  vnpt:        [md, 'router-network', '#0066B3'],
  'ap-zte':    [md, 'access-point', '#00ACC1'],
  'ap-aruba':  [md, 'access-point-network', '#FF8300'],
  lightswitch: [md, 'light-switch', '#E53935'],
  ubuntu:      [si, 'ubuntu', '#E95420'],
  docker:      [si, 'docker', '#2496ED'],
  vm:          [md, 'monitor', '#5E35B1'],
  disk:        [md, 'harddisk', '#607D8B'],
  opentofu:    [si, 'opentofu', '#FFDA18', '#0D1A2B'],
  argocd:      [si, 'argo', '#EF7B4D'],
  git:         [si, 'git', '#F05032'],
  immich:      [si, 'immich', '#FFFFFF', '#4250AF'],
  redis:       [si, 'redis', '#FF4438'],
  ml:          [md, 'brain', '#7E57C2'],
  timer:       [md, 'clock-time-nine-outline', '#455A64'],
  usb:         [md, 'usb', '#607D8B'],
  'usb-disk':  [md, 'harddisk-plus', '#6D4C41'],
};
for (const [name, [src, glyph, bg, fg = '#ffffff']] of Object.entries(icons)) {
  const body = src(glyph);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient></defs>
<rect x="2" y="2" width="92" height="92" rx="22" fill="${bg}"/><rect x="2" y="2" width="92" height="92" rx="22" fill="url(#g)"/>
<g transform="translate(22 22) scale(2.1667)" fill="${fg}">${body.replace(/fill="currentColor"/g, '')}</g>
</svg>\n`;
  fs.writeFileSync(path.join(out, `${name}.svg`), svg);
}
console.log(Object.keys(icons).length, 'icons');
