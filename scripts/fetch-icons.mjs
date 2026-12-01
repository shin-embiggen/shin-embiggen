// Downloads the tech-stack icons into assets/icons/ so the README never
// depends on a third-party image host. Run once, and again after editing the lists.
// Run: node scripts/fetch-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'icons');

// skillicons.dev ids (already drawn as rounded tiles)
const SKILL = [
  'ts', 'py', 'cs', 'nestjs', 'nodejs', 'dotnet', 'fastapi', 'react', 'nextjs', 'astro', 'vite', 'tailwind',
  'threejs', 'electron', 'postgres', 'mongodb', 'redis', 'prisma', 'supabase', 'docker', 'kubernetes', 'azure',
  'aws', 'terraform', 'githubactions', 'pytorch', 'opencv', 'tensorflow', 'vitest', 'jest', 'figma', 'vscode',
  'ps', 'pr', 'au', 'flask', 'flutter', 'dart', 'bootstrap', 'jquery', 'androidstudio', 'html', 'css', 'js',
  'visualstudio', 'pycharm', 'vercel',
];

// simple-icons slugs (single-colour glyphs, wrapped in a matching tile): slug -> glyph colour
const SIMPLE = {
  claude: '#D97757', anthropic: '#F0EEE6', modelcontextprotocol: '#FFFFFF', openai: '#FFFFFF',
  googlegemini: '#8E9BFF', ollama: '#FFFFFF', huggingface: '#FFD21E', ultralytics: '#30B8FF',
  roboflow: '#A66BFF', onnx: '#D5D5D5', numpy: '#4DABCF', pandas: '#E70488', hono: '#FF5B11',
  mantine: '#339AF0', drizzle: '#C5F74F', typeorm: '#FE5B4B', turborepo: '#FFFFFF', caddy: '#22B638',
  playwright: '#2EAD33', adobelightroom: '#31A8FF', canva: '#00C4CC', framer: '#FFFFFF',
  cursor: '#FFFFFF', linear: '#8A93F5',
};

const get = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
};

mkdirSync(OUT, { recursive: true });
for (const id of SKILL) {
  writeFileSync(join(OUT, `${id}.svg`), await get(`https://skillicons.dev/icons?i=${id}`));
  console.log(`skillicons  ${id}`);
}
for (const [slug, color] of Object.entries(SIMPLE)) {
  const raw = await get(`https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/${slug}.svg`);
  const d = raw.match(/<path d="([^"]+)"/)[1];
  const svg = `<svg width="256" height="256" viewBox="0 0 256 256" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="256" height="256" rx="60" fill="#242938"/><g transform="translate(56 56) scale(6)"><path fill="${color}" d="${d}"/></g></svg>`;
  writeFileSync(join(OUT, `${slug}.svg`), svg);
  console.log(`simple-icons ${slug}`);
}
