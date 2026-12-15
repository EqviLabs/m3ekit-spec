# M3EKit spec

The single source of truth for the M3EKit design language. Every package's tokens and shape table are generated
from the JSON here, so the Swift, Flutter and React Native packages cannot drift apart.

## Layout

| Path | What |
| --- | --- |
| `tokens/color-baseline.json` | M3 baseline light and dark color schemes (imported from Compose Material3) |
| `tokens/shape-scale.json` | Corner radius scale |
| `tokens/motion.json` | Motion schemes (springs), durations, easing curves |
| `tokens/typography.json` | Type scale: size, line height, tracking, weight, emphasized weight, brand or plain |
| `tokens/elevation.json` | Elevation levels and state-layer opacities |
| `tokens/components.json` | Component sizes: button, button group, split button, icon button, FAB, slider, loading indicator, wavy progress |
| `shapes/material.json` | The 35 Material 3 Expressive shapes as polygon data |
| `shapes/labs.json` | M3EKit Labs shapes: extra shapes in the same style that are not in Google's set |
| `fixtures/shapes.json` | Reference geometry for every shape and a few morphs; every shape port is tested against it |
| `fixtures/seed-colors.json` | Seed-color schemes from Google's color library; the Swift color port is tested against it |
| `scripts/gen.mjs` | Writes the generated files into each package |
| `scripts/gen-seed-fixtures.mjs` | Rebuilds `fixtures/seed-colors.json` (`npm run seed-fixtures`) |
| `scripts/import-compose-colors.mjs` | Re-imports `color-baseline.json` from Compose token sources |

The packages are expected next to this folder (`../swift`, `../flutter`, `../react-native`).

## Commands

```bash
npm run gen        # write every generated file, then sync the Swift sources into react-native/ios
npm run check      # fail if a generated file is stale or was edited by hand (for CI)
npm run fixtures        # rebuild fixtures/shapes.json from the Swift port, then run gen
npm run seed-fixtures   # rebuild fixtures/seed-colors.json from Google's color library, then run gen
```

## What is generated

| Package | Files |
| --- | --- |
| Swift | `Sources/M3EKit/Theme/Tokens.g.swift`, `Sources/M3EKit/Shapes/MaterialShapes.g.swift`, `Sources/M3EKit/Components/ComponentTokens.g.swift`, `Sources/M3EKit/Components/LabsTokens.g.swift`, `Tests/M3EKitTests/Fixtures/shapes.json`, `Tests/M3EKitTests/SeedFixtures.swift` |
| Flutter | `lib/src/theme/m3e_tokens.g.dart` (motion, `M3EButtonSize`), `lib/src/shapes/material_shapes.g.dart`, `lib/src/components/component_tokens.g.dart`, `lib/src/components/labs_tokens.g.dart`, `test/fixtures/shapes.json` |
| React Native | `src/tokens/baseline.ts`, `src/tokens/spec.g.ts`, `android/.../M3ESpec.g.kt`, and `ios/M3EKit` (copied from Swift) |

Generated files start with an `AUTO-GENERATED` header. Change the JSON here and run `npm run gen`; never edit them.

## Three layers

1. **Data** (this folder): tokens and shape definitions. Generated into every language.
2. **Algorithms**: color science, `RoundedPolygon`, `Morph`, springs. Ported by hand into each language, checked
   against shared fixtures (`fixtures/shapes.json` for geometry; the Swift seed-color fixtures for color).
3. **Components**: written by hand on each platform. They read sizes, shapes and motion from the generated tokens.
   The Labs components (avatar, avatar group, rating, skeleton, stepper, expandable list) read the Labs tokens in
   `tokens/components.json`. A key's suffix says what it holds: `*Color` is a color role, `*Style` a type role,
   `*Radius` a corner token and `*Shape` a shape name.

On Android, React Native draws Google's own Compose components, so Google's values are the upstream. When Compose
is updated, re-import its tokens here and regenerate.

## Adding or changing a shape

1. Edit `shapes/material.json` (Google's shapes) or `shapes/labs.json` (M3EKit Labs shapes). A shape is one of `custom`, `circle`, `rectangle`, `polygon` or `star`, plus an
   optional `scale` then `rotate`. Custom points are `[x, y, radius?, smoothing?]` in the unit square.
2. Run `npm run gen`.
3. If the geometry is meant to change, run `npm run fixtures` and review the fixture diff.

On Android, Google's shapes come from Compose's `MaterialShapes`; Labs shapes are built from this JSON by the
generated `LabsShapes` object, with the same algorithm.

A new Labs shape must not be a near copy of one of Google's shapes. Compare it with all 35 at every rotation and
mirrored, before adding it.
