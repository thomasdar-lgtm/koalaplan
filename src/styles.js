// Styles de plan : simple, architecte noir et blanc, coloré, plan bleu. Tout est limité à .ps-<style> pour ne pas toucher au reste de l'interface.
(function () {
  const pat = (id, w, h, c, x = '') => `<pattern id="ps-${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse" ${x}>${c}</pattern>`;
  const joints = (id, s, bg, c, w) => pat(id, s, s, `<rect width="${s}" height="${s}" fill="${bg}"/><path d="M${s} 0H0V${s}" fill="none" stroke="${c}" stroke-width="${w}"/>`);
  const hatch = (id, s, bg, c, w) => pat(id, s, s, `<rect width="${s}" height="${s}" fill="${bg}"/><path d="M0 0V${s}" stroke="${c}" stroke-width="${w}"/>`, 'patternTransform="rotate(45)"');
  const lines = ['ln', 'lw', 'vn', 'th1', 'ar', 'fr', 'ds'];
  // meubles au trait : une seule couleur de trait, un seul fond
  const mono = (k, bg, c) => `.ps-${k} .it>g *{fill:${bg};stroke:${c};stroke-width:1.1;stroke-opacity:1}${lines.map(l => `.ps-${k} .it>g .${l}`).join(',')}{fill:none}`;
  const caps = k => `.ps-${k} .tn{letter-spacing:1.5px;text-transform:uppercase;font-size:21px}.ps-${k} .tn.fr{letter-spacing:0;text-transform:none}`;
  const BLEU = '#12407f';
  const all = {
    simple: { name: 'Simple', bg: '#eef1f6', paper: '#fff', ink: '#1b2636', g1: '#d3dae5', g2: '#b9c3d3', sel: '#2563eb', red: '#e5383b', floor: (r, t) => t, defs: '', css: '' },
    nb: { name: 'Architecte noir et blanc', bg: '#fff', paper: '#fff', ink: '#111', g1: '#f0f0f0', g2: '#dedede', sel: '#2563eb', red: '#e5383b', edge: '#111', caps: true,
      floor: r => (r === 'carrelage' ? 'url(#ps-nb-t)' : '#fff'),
      defs: hatch('nb-h', 9, '#fff', '#111', 2.2) + joints('nb-t', 30, '#fff', '#c9c9c9', 1),
      css: mono('nb', '#fff', '#444') + caps('nb') + `.ps-nb .w{fill:url(#ps-nb-h);stroke:none}.ps-nb .wlo{fill:#fff}.ps-nb .gw{fill:#111}.ps-nb .th,.ps-nb .op{stroke:#111}.ps-nb .dm{stroke:#333}.ps-nb .tn,.ps-nb .ta,.ps-nb .td,.ps-nb .tl{fill:#111}` },
    couleur: { name: 'Coloré', bg: '#eef1f6', paper: '#fff', ink: '#1b2636', g1: '#d3dae5', g2: '#b9c3d3', sel: '#2563eb', red: '#e5383b', shadow: true, tint: true,
      floor: r => `url(#ps-c-${r})`,
      defs: pat('c-parquet', 120, 48, '<rect width="120" height="48" fill="#ecd3ac"/><rect y="12" width="120" height="12" fill="#e6c99d"/><rect y="36" x="40" width="80" height="12" fill="#f0dab7"/><path d="M0 0H120M0 12H120M0 24H120M0 36H120M30 0V12M90 12V24M55 24V36M10 36V48" stroke="#cfae7d" stroke-width=".9"/>') +
        joints('c-carrelage', 30, '#d3e8ee', '#fff', 2) + joints('c-pierre', 45, '#e9e4da', '#cfc7b8', 1.3) + joints('c-beton', 100, '#dfe1e4', '#cdd0d5', 1.2),
      css: `.ps-couleur .w{fill:#2b3445;stroke:#2b3445}.ps-couleur .wlo{fill:#fff}.ps-couleur .halo{stroke-opacity:.92;stroke-width:6px}.ps-couleur .tint{mix-blend-mode:multiply}.ps-couleur .shd *{fill:#3a2c14;stroke:none}${lines.map(l => `.ps-couleur .shd .${l}`).join(',')}{display:none}` },
    bleu: { name: 'Plan bleu', bg: BLEU, paper: BLEU, ink: '#fff', g1: '#22508f', g2: '#3a66a5', sel: '#ffcb05', red: '#ff8b8d', edge: '#fff', caps: true, grid: true,
      floor: () => 'transparent',
      defs: hatch('bleu-h', 10, BLEU, '#cfe2ff', 1.6),
      css: mono('bleu', BLEU, '#a9c8f5') + caps('bleu') + `.ps-bleu .w{fill:url(#ps-bleu-h);stroke:none}.ps-bleu .wlo{fill:${BLEU}}.ps-bleu .gw{fill:#fff}.ps-bleu .th,.ps-bleu .op{stroke:#fff}.ps-bleu .op,.ps-bleu .ob{fill:${BLEU}}.ps-bleu .dm{stroke:#a9c8f5}.ps-bleu .tn,.ps-bleu .tl{fill:#fff}.ps-bleu .ta,.ps-bleu .td{fill:#cfe2ff}.ps-bleu .halo{stroke:${BLEU};stroke-opacity:.95}` }
  };
  // quadrillage de fond pour les exports du plan bleu (à l'écran, c'est la grille habituelle)
  const sheet = (k, x, y, w, h) => { const s = all[k], b = `x="${x}" y="${y}" width="${w}" height="${h}"`; let o = `<rect ${b} fill="${s.paper}"/>`;
    if (s.grid) o += `<defs>${pat('s1', 20, 20, `<path d="M20 0H0V20" fill="none" stroke="${s.g1}" stroke-width=".8"/>`)}${pat('s2', 100, 100, `<path d="M100 0H0V100" fill="none" stroke="${s.g2}" stroke-width="1"/>`)}</defs><rect ${b} fill="url(#ps-s1)"/><rect ${b} fill="url(#ps-s2)"/>`; return o; };
  window.Styles = { all, sheet, FLOORS: ['parquet', 'carrelage', 'pierre', 'beton'] };
})();
