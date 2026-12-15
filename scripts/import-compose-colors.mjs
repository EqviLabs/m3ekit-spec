// Imports the M3 baseline color scheme from Compose Material3 sources into tokens/color-baseline.json.
//   node scripts/import-compose-colors.mjs PaletteTokens.kt ColorLightTokens.kt ColorDarkTokens.kt
// Then run `npm run gen` to update every package.
import fs from 'node:fs';
const raw = fs.readFileSync(process.argv[2], 'utf8');
const pal = {};
for (const m of raw.matchAll(/val (\w+): Color\s+get\(\) = Color\(red = (\d+), green = (\d+), blue = (\d+)\)/g)) {
  pal[m[1]] = '#' + [m[2], m[3], m[4]].map((n) => (+n).toString(16).padStart(2, '0')).join('').toUpperCase();
}
const scheme = (file) => {
  const t = fs.readFileSync(file, 'utf8');
  const out = {};
  for (const m of t.matchAll(/val (\w+): [\w.]+Color\s+get\(\) = (?:PaletteTokens\.)?(\w+)/g)) out[m[1]] = m[2];
  for (const k of Object.keys(out)) out[k] = pal[out[k]] ?? pal[out[out[k]]] ?? out[out[k]];
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k[0].toLowerCase() + k.slice(1), v]));
};
const light = scheme(process.argv[3]);
const dark = scheme(process.argv[4]);
for (const s of [light, dark]) { s.shadow = '#000000'; }
const file = new URL('../tokens/color-baseline.json', import.meta.url);
const json = JSON.parse(fs.readFileSync(file, 'utf8'));
json.light = light;
json.dark = dark;
fs.writeFileSync(file, JSON.stringify(json, null, 2) + '\n');
console.log(Object.keys(light).length, light.primary, dark.surface, light.surfaceTint);
