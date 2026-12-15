// Rebuilds fixtures/seed-colors.json from Google's @material/material-color-utilities (the reference for every
// color-science port). Then run `npm run gen` to copy it into the packages' tests.
// Uses the library installed in ../react-native/node_modules.
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';

// The library's ESM build uses extensionless relative imports.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (e) {
      if (specifier.startsWith('.') && !specifier.endsWith('.js')) return next(specifier + '.js', context);
      throw e;
    }
  },
});

const spec = path.resolve(new URL('..', import.meta.url).pathname);
const lib = path.join(spec, '../react-native/node_modules/@material/material-color-utilities');
const mcu = await import(path.join(lib, 'index.js'));
const version = JSON.parse(fs.readFileSync(path.join(lib, 'package.json'), 'utf8')).version;
const { Hct, MaterialDynamicColors, argbFromHex, hexFromArgb } = mcu;
const SCHEMES = { tonalSpot: mcu.SchemeTonalSpot, expressive: mcu.SchemeExpressive, vibrant: mcu.SchemeVibrant,
  fidelity: mcu.SchemeFidelity, content: mcu.SchemeContent, neutral: mcu.SchemeNeutral, monochrome: mcu.SchemeMonochrome,
  rainbow: mcu.SchemeRainbow, fruitSalad: mcu.SchemeFruitSalad };
const roles = Object.keys(JSON.parse(fs.readFileSync(path.join(spec, 'tokens/color-baseline.json'), 'utf8')).light).sort();

function scheme(seed, dark, variant, contrast) {
  const s = new SCHEMES[variant](Hct.fromInt(argbFromHex(seed)), dark, contrast, '2025', 'phone');
  return roles.map((r) => (r === 'shadow' ? '#000000' : hexFromArgb(MaterialDynamicColors[r].getArgb(s)).toUpperCase()));
}

const seeds = ['#6750A4', '#006A6A', '#E8C400', '#00BCD4', '#1E3A8A', '#808080', '#B3261E'];
const cases = [];
for (const seed of seeds) for (const variant of Object.keys(SCHEMES)) for (const dark of [false, true]) {
  const contrasts = ['tonalSpot', 'expressive', 'content'].includes(variant) ? [0, -0.5, 0.5, 1] : [0];
  for (const contrast of contrasts) cases.push({ seed, variant, dark, contrast, colors: scheme(seed, dark, variant, contrast) });
}
const out = { source: `@material/material-color-utilities ${version}`, roles, cases };
fs.writeFileSync(path.join(spec, 'fixtures/seed-colors.json'), JSON.stringify(out) + '\n');
console.log(cases.length, 'cases', roles.length, 'roles');
