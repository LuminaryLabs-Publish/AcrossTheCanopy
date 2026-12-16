import { bands, groups } from './depth.js';
export function sliders(cfg, profile, band) {
  return Object.entries(groups)
    .map(
      ([name, names]) =>
        '<details><summary>' +
        name +
        '</summary>' +
        names
          .split(' ')
          .map((key) => {
            const address = profile + '/' + key + '/' + band;
            const value = cfg.curves[address] ?? 0.5;
            const title = key[0].toUpperCase() + key.slice(1).replace(/[A-Z]/g, (c) => ' ' + c.toLowerCase());
            return (
              '<label>' +
              title +
              '<input type="range" data-curve="' +
              address +
              '" min="0" max="1" step=".05" value="' +
              value +
              '"><output>' +
              value +
              '</output></label>'
            );
          })
          .join('') +
        '</details>',
    )
    .join('');
}
function depthTools(cfg) {
  const profile = siteAt(cfg, 0, 0, 0).profile;
  return (
    '<label>Forest edition<select id="edition"><option value="1" ' +
    (cfg.version === 1 ? 'selected' : '') +
    '>Original</option><option value="2" ' +
    (cfg.version === 2 ? 'selected' : '') +
    '>Living depths</option></select></label>' +
    (cfg.version === 2
      ? '<details id="curves"><summary>Shape by depth</summary><small>Choose a region and depth. Settings blend between depths. The midpoint keeps the regional default.</small><label>Region<select id="species">' +
        profiles
          .map(
            ([name], i) =>
              '<option value="' +
              (i + 1) +
              '" ' +
              (i + 1 === profile ? 'selected' : '') +
              '>' +
              name +
              '</option>',
          )
          .join('') +
        '</select></label><label>Below crowns<select id="band">' +
        bands.map((b) => '<option value="' + b + '">' + b + ' m</option>').join('') +
        '</select></label><div id="sliders">' +
        sliders(cfg, profile, 0) +
        '</div></details>'
      : '')
  );
}
import { makeConfig, profiles, layouts, controls, siteAt, neighbors } from './atlas.js';
import { airAt } from './soar-air.js';
import { growStand } from './growth.js';

export const safe = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
export const button = (key, label, css = '', disabled = false) =>
  '<button type="button" class="' +
  css +
  '" data-do="' +
  key +
  '" ' +
  (disabled ? 'disabled' : '') +
  '>' +
  safe(label) +
  '</button>';
const colors = ['#91dcd8', '#65956b', '#e4a767', '#d7ba82', '#cf807d', '#af886b', '#86ba91', '#ede190'];
export const directions = ['North', 'East', 'South', 'West', 'Below', 'Above'];
export function chart(s) {
  const { site, config } = s,
    stand = s.terrain.terrain(site, s.book.day).stand;
  const child = stand.trees.reduce((best, t) => (t.generation > best.generation ? t : best), stand.trees[0]);
  const path = [];
  for (let node = child; node && path.length < 8; node = stand.trees.find((t) => t.id === node.parentId))
    path.push(node.species + ' · ' + Math.round(node.age) + ' yr');
  const nearby = neighbors(config, site);
  const levels = [nearby[5], site, nearby[4]]
    .filter(Boolean)
    .map((level) => {
      const at = airAt(level, level.x, level.y, level.z - 26, s.book.clock);
      return (
        '<div><small>' +
        Math.round(level.y) +
        ' m · ↑ ' +
        at.y.toFixed(1) +
        ' m/s</small><b>' +
        (level === site ? '◆ ' : '') +
        level.name +
        '</b></div>'
      );
    })
    .join('');
  const counts = stand.trees.filter((t) => t.role === 'fallen').length;
  return (
    (site.r8
      ? '<small>' +
        Math.max(0, Math.round(96 - s.p.y)) +
        ' m below crowns · ' +
        (site.r8.dark >= 0.999 ? 'Deep forest' : site.r8.dark > 0.4 ? 'Understory' : 'Daylight') +
        ' · ' +
        (stand.supports?.length ?? 0) +
        ' supports</small>'
      : '') +
    '<p>Choose a heading to face its deck. Use the lift from a round platform for vertical travel.</p><div class="compass-grid">' +
    nearby
      .map(
        (a, i) =>
          '<button data-do="' +
          (i < 4 ? 'aim-' + i : i === 4 ? 'down' : 'up') +
          '"><small>' +
          directions[i] +
          ' · ' +
          Math.round(Math.hypot(a.x - s.p.x, a.y - s.p.y, a.z - s.p.z)) +
          ' m</small>' +
          a.name +
          '</button>',
      )
      .join('') +
    '</div><h3>North rim lift</h3><div class="levels">' +
    levels +
    '</div><h3>Growth record</h3><p>' +
    stand.trees.length +
    ' trees · ' +
    counts +
    ' caught falls · ' +
    stand.pockets.length +
    ' growing pockets</p><p>Lineage &nbsp; ' +
    safe(path.join(' ← ')) +
    '</p><p>' +
    stand.events
      .slice(-3)
      .map((e) => safe(e.type + ' · ' + e.cause))
      .join('<br>') +
    '</p><small>Seed ' +
    config.seed +
    ' &nbsp; / &nbsp; Cell ' +
    site.id +
    ' &nbsp; / &nbsp; Day ' +
    s.book.day +
    '</small>'
  );
}

// An oblique, three-layer slice of the same axes that supply play and collision.
export function preview(cfg) {
  const lines = [];
  for (let j = -2; j <= 0; j++)
    for (let k = -1; k <= 0; k++)
      for (let i = -1; i <= 1; i++) {
        const a = siteAt(cfg, i, j, k),
          color = colors[(a.profile - 1) % 8];
        const xy = (x, y, z) => [
          (205 + (a.x + x) * 0.98 + (a.z + z) * 0.43).toFixed(1),
          (61 + (96 - a.y - y) * 1.26 + (a.z + z) * 0.24 - (a.x + x) * 0.06).toFixed(1),
        ];
        const [u, v] = xy(0, 0, 0);
        for (const t of growStand(a, 1).trees) {
          for (const limb of [t, ...t.branches.filter((b) => b.role === 'runner'), ...t.branches.filter((b) => b.role === 'bough').slice(0, 3)]) {
            lines.push(
              '<polyline fill="none" stroke="' +
                colors[((t.habitat?.profile ?? a.profile) - 1) % 8] +
                '" opacity="' +
                (k ? '.49' : '.9') +
                '" stroke-width="' +
                Math.min(6, limb.path[0][3] * 1.3) +
                '" points="' +
                limb.path.map((p) => xy(...p).join(',')).join(' ') +
                '"/>',
            );
          }
        }
        lines.push(
          '<ellipse cx="' +
            u +
            '" cy="' +
            v +
            '" rx="' +
            (7 + 16 * a.gap) +
            '" ry="4" stroke="' +
            color +
            '" fill="#152e2f"/>',
        );
      }
  const a = siteAt(cfg, 0, 0, 0);
  const factors = a.distribution
    .map((n, i) => [n, profiles[i][0]])
    .sort((a, b) => b[0] - a[0])
    .slice(0, 3);
  return (
    '<svg viewBox="0 0 390 310" role="img" aria-label="Three layer grove cutaway">' +
    lines.join('') +
    '</svg><p>' +
    [a, ...neighbors(cfg, a).filter((_, i) => [0, 1, 4].includes(i))]
      .map((n, i) => ['Start', 'North', 'East', 'Below'][i] + ' · ' + n.name)
      .join('<br>') +
    '</p><small>Origin weights &nbsp; ' +
    factors
      .filter(([n]) => n > 0.004)
      .map(([n, label]) => label + ' ' + Math.round(n * 100) + '%')
      .join(' · ') +
    '</small><p>Open rim ' +
    Math.round(a.gap * 100) +
    '% · Exposure ' +
    Math.round(a.wind * 100) +
    '%</p>'
  );
}
export function editor(cfg, recent = []) {
  const options = recent.length
    ? '<label>Saved worlds<select id="recents"><option value="">Choose…</option>' +
      recent
        .map(
          (r, i) =>
            '<option value="' +
            i +
            '">' +
            (r.version === 2 ? 'Living · ' : 'Original · ') +
            r.seed +
            ' · ' +
            layouts[r.layout][0] +
            ' · ' +
            (i + 1) +
            '</option>',
        )
        .join('') +
      '</select></label>'
    : '';
  return (
    options +
    '<div class="studio"><aside id="preview">' +
    preview(cfg) +
    '</aside><div><p>Each recipe has its own save. Return to a previous recipe to resume there.</p>' +
    depthTools(cfg) +
    '<label>Seed <input name="seed" type="number" min="0" max="4294967295" value="' +
    cfg.seed +
    '"></label>' +
    '<label>Arrangement<select name="layout">' +
    layouts
      .map(
        ([name], i) =>
          '<option value="' + i + '" ' + (cfg.layout === i ? 'selected' : '') + '>' + name + '</option>',
      )
      .join('') +
    '</select></label>' +
    Object.entries(controls)
      .map(
        ([key, [name, min, max]]) =>
          '<label>' +
          name +
          '<input name="' +
          key +
          '" type="range" min="' +
          min +
          '" max="' +
          max +
          '" step="' +
          (max > 1 ? 1 : 0.05) +
          '" value="' +
          cfg[key] +
          '"><output>' +
          cfg[key] +
          '</output></label>',
      )
      .join('') +
    '<details><summary>Profile weights · 0 to 4</summary>' +
    profiles
      .map(
        ([name], i) =>
          '<label>' +
          name +
          (i >= 8 ? ' *' : '') +
          '<input type="number" min="0" max="4" step=".25" name="weight-' +
          i +
          '" value="' +
          cfg.weights[i] +
          '"></label>',
      )
      .join('') +
    '<small>* Experimental profiles</small></details></div></div><div class="apply">' +
    button('apply', 'Play recipe', 'gold') +
    button('undo', 'Undo') +
    button('reset', 'Revert') +
    button('export', 'Export') +
    '</div>'
  );
}
export function edit(recipe, el) {
  const key = el.name,
    value = Number(el.value);
  if (!el.value.trim()) throw Error('Enter a value.');
  if (key.startsWith('weight-')) {
    const weights = [...recipe.weights];
    weights[+key.slice(7)] = value;
    return makeConfig(recipe.seed, { ...recipe, weights });
  }
  return makeConfig(key === 'seed' ? value : recipe.seed, { ...recipe, [key]: value });
}
