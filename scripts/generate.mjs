// Generates the self-hosted SVGs used by the profile README.
// Run: GH_TOKEN=$(gh auth token) node scripts/generate.mjs
// No dependencies. Everything is written to assets/generated/.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets', 'generated');
const USER = process.env.PROFILE_USER || 'shin-embiggen';
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;

const C = {
  bg: '#1a1b27',
  panel: '#1f2335',
  line: '#2a2f4a',
  text: '#c0caf5',
  muted: '#8089b3',
  blue: '#70a5fd',
  purple: '#bf91f3',
  teal: '#38bdae',
  pink: '#f7768e',
};
const FONT = `'Segoe UI', -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif`;
const MONO = `ui-monospace, 'Cascadia Code', 'SF Mono', Consolas, 'Liberation Mono', monospace`;
const n1 = (v) => Math.round(v * 10) / 10;
const fmt = (v) => v.toLocaleString('en-US');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shade(hex, f) {
  const v = parseInt(hex.slice(1), 16);
  const ch = (s) => Math.round(((v >> s) & 255) * f).toString(16).padStart(2, '0');
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

async function fetchCalendar() {
  if (!TOKEN) throw new Error('Set GH_TOKEN or GITHUB_TOKEN');
  const query = `query($login:String!){ user(login:$login){ contributionsCollection{ contributionCalendar{
    totalContributions weeks{ contributionDays{ date contributionCount weekday } } } } } }`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-assets' },
    body: JSON.stringify({ query, variables: { login: USER } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(`GitHub API: ${JSON.stringify(json.errors || json)}`);
  return json.data.user.contributionsCollection.contributionCalendar;
}

function summarize(cal) {
  const days = cal.weeks.flatMap((w) => w.contributionDays);
  let longest = 0;
  let run = 0;
  for (const d of days) {
    run = d.contributionCount > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let i = days.length - 1;
  if (days[i].contributionCount === 0) i--; // today may not have started yet
  let current = 0;
  while (i >= 0 && days[i].contributionCount > 0) { current++; i--; }
  const best = days.reduce((a, b) => (b.contributionCount > a.contributionCount ? b : a));
  return {
    days,
    total: cal.totalContributions,
    active: days.filter((d) => d.contributionCount > 0).length,
    longest,
    current,
    best,
  };
}

// ---------------------------------------------------------------- skyline
function skyline(cal, s) {
  const W = 1200;
  const firstActive = cal.weeks.findIndex((wk) => wk.contributionDays.some((d) => d.contributionCount > 0));
  const weeks = cal.weeks.slice(Math.max(0, firstActive - 1));
  const K = Math.min(1.55, 53 / weeks.length);
  const A = [18.6 * K, 3.2 * K];  // one week step
  const B = [-8.5 * K, 6.6 * K];  // one day step
  const HK = Math.pow(K, 0.75);
  const spanX = weeks.length * A[0] - 7 * B[0];
  const X0 = (W - spanX) / 2 - 7 * B[0];
  const Y0 = 106 + 100 * HK, GAP = 0.09;
  const H2 = Math.round(Y0 + weeks.length * A[1] + 7 * B[1] + 50);
  const P = (w, d, h = 0) => [n1(X0 + w * A[0] + d * B[0]), n1(Y0 + w * A[1] + d * B[1] - h)];
  const pts = (...p) => p.map((q) => q.join(',')).join(' ');

  const max = s.best.contributionCount || 1;
  const nonzero = s.days.map((d) => d.contributionCount).filter(Boolean).sort((a, b) => a - b);
  const q = (f) => nonzero[Math.min(nonzero.length - 1, Math.floor(nonzero.length * f))] || 1;
  const cuts = [q(0.25), q(0.5), q(0.8)];
  const level = (c) => (c === 0 ? 0 : c <= cuts[0] ? 1 : c <= cuts[1] ? 2 : c <= cuts[2] ? 3 : 4);
  const TOP = ['#262b44', '#34548a', '#4a7fd6', '#7aa2f7', '#bb9af7'];

  let bars = '';
  weeks.forEach((week, w) => {
    let g = '';
    for (const day of week.contributionDays) {
      const d = day.weekday;
      const c = day.contributionCount;
      const h = c === 0 ? 2 : (8 + 92 * Math.sqrt(c / max)) * HK;
      const isBest = day.date === s.best.date;
      const top = isBest ? C.pink : TOP[level(c)];
      const a = [w + GAP, d + GAP], b = [w + 1 - GAP, d + GAP], cc = [w + 1 - GAP, d + 1 - GAP], e = [w + GAP, d + 1 - GAP];
      // front-left face (along the week axis) and front-right face (along the day axis)
      g += `<polygon points="${pts(P(...e), P(...cc), P(...cc, h), P(...e, h))}" fill="${shade(top, 0.62)}"/>`;
      g += `<polygon points="${pts(P(...b), P(...cc), P(...cc, h), P(...b, h))}" fill="${shade(top, 0.42)}"/>`;
      g += `<polygon points="${pts(P(...a, h), P(...b, h), P(...cc, h), P(...e, h))}" fill="${top}"><title>${day.date}: ${c}</title></polygon>`;
    }
    bars += `<g class="wk" style="animation-delay:${(w * 0.03).toFixed(3)}s">${g}</g>`;
  });

  let labels = '';
  let last = -1;
  weeks.forEach((week, w) => {
    const m = new Date(week.contributionDays[0].date + 'T00:00:00Z').getUTCMonth();
    const next = weeks[w + 1] && new Date(weeks[w + 1].contributionDays[0].date + 'T00:00:00Z').getUTCMonth();
    if (m !== last && next === m) {
      const [x, y] = P(w, 8.4);
      labels += `<text x="${x}" y="${y}" class="mo">${MONTHS[m]}</text>`;
      last = m;
    }
  });

  const sinceDate = new Date(weeks[0].contributionDays[0].date + 'T00:00:00Z');
  const since = `${MONTHS[sinceDate.getUTCMonth()]} ${sinceDate.getUTCFullYear()}`;
  const bestDate = new Date(s.best.date + 'T00:00:00Z');
  const stats = [
    [fmt(s.total), 'contributions'],
    [fmt(s.active), 'active days'],
    [fmt(s.best.contributionCount), `best day · ${MONTHS[bestDate.getUTCMonth()]} ${bestDate.getUTCDate()}`],
    [`${fmt(s.longest)}d`, 'longest streak'],
  ];
  const statSvg = stats
    .map(([v, l], i) => {
      const x = 600 + i * 150;
      return `<text x="${x}" y="62" class="sv">${v}</text><text x="${x}" y="84" class="sl">${l}</text>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H2}" width="${W}" height="${H2}" role="img" aria-label="3D skyline of ${fmt(s.total)} contributions in the last year">
<style>
.t{font:700 26px ${FONT};fill:${C.text}}
.st{font:400 15px ${FONT};fill:${C.muted}}
.sv{font:700 30px ${FONT};fill:${C.blue}}
.sl{font:400 13px ${FONT};fill:${C.muted}}
.mo{font:400 12px ${FONT};fill:${C.muted};text-anchor:middle}
.wk{animation:rise .7s cubic-bezier(.2,.8,.2,1) both}
@keyframes rise{from{opacity:0;transform:translateY(26px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){.wk{animation:none}}
</style>
<rect width="${W}" height="${H2}" rx="14" fill="${C.bg}"/>
<text x="44" y="58" class="t">Contribution skyline</text>
<text x="44" y="84" class="st">one tower per day, ${since} to today</text>
${statSvg}
${bars}
${labels}
</svg>`;
}

// ---------------------------------------------------------------- activity graph
function activity(s) {
  const W = 1200, H = 300;
  const L = 64, R = 1160, T = 78, Bm = 236;
  const days = s.days.slice(-31);
  const peak = Math.max(...days.map((d) => d.contributionCount), 1);
  const step = peak <= 10 ? 2 : peak <= 25 ? 5 : peak <= 60 ? 10 : peak <= 120 ? 20 : 50;
  const top = Math.ceil(peak / step) * step;
  const x = (i) => L + (i * (R - L)) / (days.length - 1);
  const y = (v) => Bm - (v / top) * (Bm - T);
  const p = days.map((d, i) => [x(i), y(d.contributionCount)]);

  let line = `M${n1(p[0][0])},${n1(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
    const clamp = (v) => Math.min(Bm, Math.max(T, v));
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, clamp(p1[1] + (p2[1] - p0[1]) / 6)];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, clamp(p2[1] - (p3[1] - p1[1]) / 6)];
    line += ` C${n1(c1[0])},${n1(c1[1])} ${n1(c2[0])},${n1(c2[1])} ${n1(p2[0])},${n1(p2[1])}`;
  }
  const area = `${line} L${R},${Bm} L${L},${Bm} Z`;

  let grid = '';
  for (let v = 0; v <= top; v += step) {
    grid += `<line x1="${L}" x2="${R}" y1="${n1(y(v))}" y2="${n1(y(v))}" stroke="${C.line}" stroke-width="1"/>`;
    grid += `<text x="${L - 12}" y="${n1(y(v) + 4)}" class="ax" text-anchor="end">${v}</text>`;
  }
  let xl = '';
  let dots = '';
  days.forEach((d, i) => {
    const dt = new Date(d.date + 'T00:00:00Z');
    if (i % 5 === 0) xl += `<text x="${n1(x(i))}" y="${Bm + 26}" class="ax" text-anchor="middle">${MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}</text>`;
    if (d.contributionCount > 0) {
      dots += `<circle cx="${n1(p[i][0])}" cy="${n1(p[i][1])}" r="4" fill="${C.bg}" stroke="${C.teal}" stroke-width="2.2"><title>${d.date}: ${d.contributionCount}</title></circle>`;
    }
  });
  const sum = days.reduce((a, d) => a + d.contributionCount, 0);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Contributions per day over the last 31 days">
<style>
.t{font:700 22px ${FONT};fill:${C.text}}
.st{font:400 14px ${FONT};fill:${C.muted}}
.ax{font:400 12px ${FONT};fill:${C.muted}}
.ln{fill:none;stroke:${C.purple};stroke-width:3;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:0;animation:draw 2.2s ease-out both}
.ar{animation:fade 1.6s ease-out .5s both}
@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes fade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){.ln,.ar{animation:none}}
</style>
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.purple}" stop-opacity=".42"/><stop offset="1" stop-color="${C.purple}" stop-opacity="0"/></linearGradient></defs>
<rect width="${W}" height="${H}" rx="14" fill="${C.bg}"/>
<text x="44" y="44" class="t">Last 31 days</text>
<text x="${R}" y="44" class="st" text-anchor="end">${fmt(sum)} contributions · current streak ${fmt(s.current)} ${s.current === 1 ? 'day' : 'days'}</text>
${grid}
<path d="${area}" fill="url(#g)" class="ar"/>
<path d="${line}" pathLength="1" class="ln"/>
${dots}
${xl}
</svg>`;
}

// ---------------------------------------------------------------- hero
function wireframe(cx, cy, radius, frames) {
  const phi = (1 + Math.sqrt(5)) / 2;
  const V = [];
  for (const a of [-1, 1]) for (const b of [-phi, phi]) V.push([0, a, b], [a, b, 0], [b, 0, a]);
  const E = [];
  for (let i = 0; i < V.length; i++)
    for (let j = i + 1; j < V.length; j++)
      if (Math.abs(Math.hypot(V[i][0] - V[j][0], V[i][1] - V[j][1], V[i][2] - V[j][2]) - 2) < 1e-6) E.push([i, j]);
  const norm = Math.hypot(1, phi);
  const tilt = 0.45;
  const out = [];
  for (let f = 0; f <= frames; f++) {
    const t = (f / frames) * Math.PI * 2;
    const proj = V.map(([x, y, z]) => {
      const x1 = x * Math.cos(t) + z * Math.sin(t);
      const z1 = -x * Math.sin(t) + z * Math.cos(t);
      const y2 = y * Math.cos(tilt) - z1 * Math.sin(tilt);
      const z2 = y * Math.sin(tilt) + z1 * Math.cos(tilt);
      const k = 4.2 / (4.2 + z2 / norm);
      return [n1(cx + (x1 / norm) * radius * k), n1(cy + (y2 / norm) * radius * k)];
    });
    out.push(E.map(([i, j]) => `M${proj[i][0]} ${proj[i][1]}L${proj[j][0]} ${proj[j][1]}`).join(''));
  }
  return out;
}

function hero() {
  const W = 1200, H = 430;
  const img = readFileSync(join(ROOT, 'banner.jpg')).toString('base64');
  const frames = wireframe(1082, 142, 92, 48);
  const roles = ['AI Solutions Engineer @ Embiggen X', 'Agents, computer vision, full-stack', 'Piano keys and anime in between'];
  const DUR = 10.5;
  const typed = roles
    .map((r, i) => {
      const w = Math.ceil(r.length * 14.2) + 12;
      const a = i / roles.length, b = (i + 1) / roles.length;
      const kt = [0, a, a + 0.11, b - 0.05, b - 0.005, 1].map((v) => Math.min(1, Math.max(0, v)).toFixed(4));
      return `<clipPath id="r${i}"><rect x="52" y="356" height="40" width="0"><animate attributeName="width" dur="${DUR}s" repeatCount="indefinite" keyTimes="${kt.join(';')}" values="0;0;${w};${w};0;0"/></rect></clipPath>
<text x="54" y="384" class="role" clip-path="url(#r${i})">${r}</text>`;
    })
    .join('\n');
  const speed = [
    [820, 300, 1010], [870, 318, 1090], [760, 336, 900], [905, 402, 1150], [700, 414, 860],
  ]
    .map(([x1, y, x2], i) => `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y - (x2 - x1) * 0.05}" class="sp" style="animation-delay:${(i * 0.37).toFixed(2)}s"/>`)
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Xhinvier, Jansen Moral, AI Solutions Engineer at Embiggen X">
<style>
.name{font:italic 900 92px Impact, 'Arial Black', 'Helvetica Neue', sans-serif;letter-spacing:3px;text-anchor:end}
.real{font:600 22px ${FONT};fill:${C.text};letter-spacing:.5px}
.role{font:500 22px ${MONO};fill:${C.teal}}
.sp{stroke:${C.purple};stroke-width:3;stroke-linecap:round;stroke-dasharray:70 400;animation:dash 2.6s linear infinite}
.wf{fill:none;stroke-linecap:round;stroke-linejoin:round}
.cur{fill:${C.teal};animation:blink 1s steps(1) infinite}
@keyframes dash{from{stroke-dashoffset:470}to{stroke-dashoffset:0}}
@keyframes blink{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){.sp,.cur{animation:none}}
</style>
<defs>
<path id="ico" d="${frames[0]}"><animate attributeName="d" dur="20s" repeatCount="indefinite" values="${frames.join(';')}"/></path>
<clipPath id="card"><rect width="${W}" height="${H}" rx="14"/></clipPath>
<clipPath id="panel"><polygon points="0,0 ${W},0 ${W},262 0,322"/></clipPath>
<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stop-color="${C.bg}" stop-opacity="0"/><stop offset="1" stop-color="${C.bg}" stop-opacity=".6"/></linearGradient>
<pattern id="tone" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><circle cx="2" cy="2" r="1.3" fill="${C.purple}" opacity=".2"/></pattern>
</defs>
<g clip-path="url(#card)">
<rect width="${W}" height="${H}" fill="${C.bg}"/>
<rect width="${W}" height="${H}" fill="url(#tone)"/>
<g clip-path="url(#panel)">
<image href="data:image/jpeg;base64,${img}" x="0" y="-34" width="${W}" height="376" preserveAspectRatio="xMidYMid slice"/>
<rect width="${W}" height="330" fill="${C.blue}" opacity=".1"/>
<rect width="${W}" height="330" fill="url(#fade)"/>
<use href="#ico" class="wf" stroke="#ffffff" stroke-width="7" opacity=".85"/>
<use href="#ico" class="wf" stroke="#5b43e0" stroke-width="2.6"/>
</g>
<line x1="0" y1="322" x2="${W}" y2="262" stroke="#ffffff" stroke-width="7"/>
<line x1="0" y1="329" x2="${W}" y2="269" stroke="${C.purple}" stroke-width="2"/>
${speed}
<text x="1158" y="382" class="name" fill="${C.purple}" transform="translate(5 5)">XHINVIER</text>
<text x="1158" y="382" class="name" fill="#ffffff">XHINVIER</text>
<text x="54" y="350" class="real">Jansen Moral</text>
${typed}
</g>
</svg>`;
}

// ---------------------------------------------------------------- footer
function footer() {
  const W = 1200, H = 110;
  const wave = (amp, phase, base) => {
    let d = `M0,${H} L0,${base}`;
    for (let x = 0; x <= W * 2; x += 40) d += ` L${x},${n1(base + Math.sin((x / W) * Math.PI * 4 + phase) * amp)}`;
    return `${d} L${W * 2},${H} Z`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="">
<style>
.w{animation:slide 14s linear infinite}
.w2{animation-duration:9s}
@keyframes slide{from{transform:translateX(0)}to{transform:translateX(-${W / 2}px)}}
@media (prefers-reduced-motion:reduce){.w{animation:none}}
</style>
<defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="${C.blue}"/><stop offset=".5" stop-color="${C.purple}"/><stop offset="1" stop-color="${C.teal}"/></linearGradient></defs>
<path class="w" d="${wave(16, 0, 46)}" fill="url(#g)" opacity=".35"/>
<path class="w w2" d="${wave(12, 1.6, 62)}" fill="url(#g)" opacity=".75"/>
</svg>`;
}

// ---------------------------------------------------------------- main
mkdirSync(OUT, { recursive: true });
const write = (name, svg) => {
  writeFileSync(join(OUT, name), svg.replace(/\n+/g, '\n'));
  console.log(`wrote ${name} (${(svg.length / 1024).toFixed(1)} KB)`);
};

write('hero.svg', hero());
write('footer.svg', footer());
const cal = await fetchCalendar();
const s = summarize(cal);
write('skyline.svg', skyline(cal, s));
write('activity.svg', activity(s));
console.log(`total ${s.total}, active ${s.active}, longest ${s.longest}, current ${s.current}, best ${s.best.contributionCount} on ${s.best.date}`);
