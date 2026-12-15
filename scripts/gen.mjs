// Generates the token and shape files of every M3EKit package from the JSON in spec/.
//
//   node scripts/gen.mjs           write the generated files
//   node scripts/gen.mjs --check   exit 1 if any generated file is missing or differs (for CI)
//
// Packages are expected next to spec/: ../swift, ../flutter, ../react-native. A package folder that is
// not there is skipped. Dart and TypeScript output goes through `dart format` and the React Native
// package's prettier, so generated files match the repositories' formatting.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const spec = path.resolve(new URL('..', import.meta.url).pathname);
const root = path.dirname(spec);
const check = process.argv.includes('--check');
const read = (f) => JSON.parse(fs.readFileSync(path.join(spec, f), 'utf8'));

const colors = read('tokens/color-baseline.json');
const corner = read('tokens/shape-scale.json').cornerRadius;
const motion = read('tokens/motion.json');
const type = read('tokens/typography.json').roles;
const elev = read('tokens/elevation.json');
const shapes = read('shapes/material.json').shapes;
const comp = read('tokens/components.json');
const strip$ = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k.startsWith('$') ? undefined : v)));
const names = Object.keys(shapes);
const labs = read('shapes/labs.json').shapes;
const labsNames = Object.keys(labs);
for (const n of labsNames) if (names.some((m) => m.toLowerCase() === n.toLowerCase())) throw new Error(`labs shape ${n} clashes with a material shape`);

const HEADER = 'AUTO-GENERATED from spec/ by scripts/gen.mjs. Do not edit: change the JSON in spec/ and run `npm run gen` there.';
const num = (n) => String(n);
const dbl = (n) => (Number.isInteger(n) ? n.toFixed(1) : String(n)); // Kotlin/Dart double literal
const upper = (s) => s[0].toUpperCase() + s.slice(1);

// ---------------------------------------------------------------------------------------------- Swift

function swiftShapeExpr(s) {
  const R = (r) => `CornerRounding(radius: ${num(r)})`;
  const round = (o) => (o.perVertexRounding ? `perVertexRounding: [${o.perVertexRounding.map(R).join(', ')}]` : `rounding: ${R(o.rounding)}`);
  let e;
  if (s.custom) {
    const pts = s.custom.points.map((p) => `pnr(${p.map(num).join(', ')})`).join(', ');
    e = `custom([${pts}], reps: ${s.custom.reps}${s.custom.mirroring ? ', mirroring: true' : ''})`;
  } else if (s.circle) e = s.circle.vertices ? `RoundedPolygon.circle(numVertices: ${s.circle.vertices})` : 'RoundedPolygon.circle()';
  else if (s.rectangle) e = `RoundedPolygon.rectangle(width: ${num(s.rectangle.width)}, height: ${num(s.rectangle.height)}, ${round(s.rectangle)})`;
  else if (s.polygon) e = `RoundedPolygon(numVertices: ${s.polygon.vertices}, ${round(s.polygon)})`;
  else if (s.star) e = `RoundedPolygon.star(numVerticesPerRadius: ${s.star.vertices}, innerRadius: ${num(s.star.innerRadius)}, rounding: ${R(s.star.rounding)})`;
  else throw new Error('unknown shape kind: ' + JSON.stringify(s));
  if (s.scale) e += `.scaled(${s.scale.map(num).join(', ')})`;
  if (s.rotate !== undefined) e += `.rotated(degrees: ${num(s.rotate)})`;
  return e;
}

const swiftShapes = `// ${HEADER}

/// The ${names.length} Material 3 Expressive shapes. Each case is a SwiftUI \`Shape\`:
///
///     Image("avatar").clipShape(M3EShape.cookie9Sided)
public enum M3EShape: String, CaseIterable, Sendable {
${names.map((n) => `  /// The M3E "${shapes[n].label}" shape.\n  case ${n}`).join('\n')}
}

/// The ${labsNames.length} M3EKit Labs shapes: extra shapes in the M3 Expressive style that are not in Google's set.
/// Each case is a SwiftUI \`Shape\`:
///
///     Image("avatar").clipShape(M3ELabsShape.shield)
public enum M3ELabsShape: String, CaseIterable, Sendable {
${labsNames.map((n) => `  /// The M3EKit Labs "${labs[n].label}" shape.\n  case ${n}`).join('\n')}
}

extension MaterialShapes {
  /// Every shape name, in spec order.
  public static let names: [String] = [
${names.map((n) => `    "${n}",`).join('\n')}
  ]

  /// Every M3EKit Labs shape name, in spec order. \`named(_:)\` resolves these too.
  public static let labsNames: [String] = [
${labsNames.map((n) => `    "${n}",`).join('\n')}
  ]

  static func build(_ key: String) -> RoundedPolygon {
    switch key {
${names.map((n) => `    case "${n.toLowerCase()}":\n      return ${swiftShapeExpr(shapes[n])}`).join('\n')}
${labsNames.map((n) => `    case "${n.toLowerCase()}":\n      return ${swiftShapeExpr(labs[n])}`).join('\n')}
    default:
      return RoundedPolygon.circle(numVertices: 10)
    }
  }
}
`;

const swiftHex = (o) => Object.entries(o).map(([k, v]) => `    "${k}": 0x${v.slice(1)},`).join('\n');
const swiftWeight = { 100: '.ultraLight', 200: '.thin', 300: '.light', 400: '.regular', 500: '.medium', 600: '.semibold', 700: '.bold', 800: '.heavy', 900: '.black' };
const swiftSpring = (s) => `.init(dampingRatio: ${num(s.dampingRatio)}, stiffness: ${num(s.stiffness)})`;
const swiftScheme = (name) => {
  const s = motion.schemes[name];
  return `  public static let ${name} = M3EMotionScheme(\n${Object.entries(s).map(([k, v]) => `    ${k}: ${swiftSpring(v)}`).join(',\n')}\n  )`;
};

const swiftTokens = `// ${HEADER}
import SwiftUI

/// M3 baseline color scheme (0xRRGGBB by role name).
enum BaselineColors {
  static let light: [String: UInt32] = [
${swiftHex(colors.light)}
  ]

  static let dark: [String: UInt32] = [
${swiftHex(colors.dark)}
  ]
}

/// M3 corner radius scale (points).
public struct M3EShapeScale: Equatable {
${Object.entries(corner).map(([k, v]) => `  public var ${k}: CGFloat = ${num(v)}`).join('\n')}

  public init() {}

  subscript(_ name: String) -> CGFloat? {
    switch name {
${Object.keys(corner).map((k) => `    case "${k}": return ${k}`).join('\n')}
    default: return nil
    }
  }

  mutating func set(_ name: String, _ v: CGFloat) {
    switch name {
${Object.keys(corner).map((k) => `    case "${k}": ${k} = v`).join('\n')}
    default: break
    }
  }
}

extension M3EMotionScheme {
  /// \`MotionScheme.expressive()\`: bouncy, the M3E default.
${swiftScheme('expressive')}

  /// \`MotionScheme.standard()\`: calmer, for utilitarian apps.
${swiftScheme('standard')}
}

extension M3ETypography {
  /// role: (size, lineHeight, tracking, weight, emphasizedWeight, brand)
  static let scale: [String: (CGFloat, CGFloat, CGFloat, Font.Weight, Font.Weight, Bool)] = [
${Object.entries(type).map(([k, t]) => `    "${k}": (${num(t.fontSize)}, ${num(t.lineHeight)}, ${num(t.letterSpacing)}, ${swiftWeight[t.fontWeight]}, ${swiftWeight[t.emphasizedFontWeight]}, ${t.brand}),`).join('\n')}
  ]
}
`;


const q = (s) => `"${s}"`;
const sizeSwitch = (sizes, make) => Object.entries(sizes).map(([k, v]) => `    case .${k}: return ${make(v)}`).join('\n');
const B = comp.button.sizes, IB = comp.iconButton.sizes, F = comp.fab.sizes, SL = comp.slider.sizes, LI = comp.loadingIndicator, W = comp.wavyProgress;
const swiftComponents = `// ${HEADER}
import SwiftUI

extension M3EButtonMetrics {
  static func of(_ s: M3EButtonSize) -> M3EButtonMetrics {
    switch s {
${sizeSwitch(B, (v) => `M3EButtonMetrics(height: ${v.height}, padding: ${v.padding}, iconPadding: ${v.iconPadding}, iconSize: ${v.iconSize}, iconSpacing: ${v.iconSpacing}, squareRadius: ${q(v.squareRadius)}, pressedRadius: ${q(v.pressedRadius)}, outlineWidth: ${v.outlineWidth}, textStyle: ${q(v.textStyle)})`)}
    }
  }
}

extension IconButtonMetrics {
  static func of(_ s: M3EButtonSize) -> IconButtonMetrics {
    switch s {
${sizeSwitch(IB, (v) => `.init(height: ${v.height}, icon: ${v.iconSize}, narrow: ${v.padding.narrow}, standard: ${v.padding.standard}, wide: ${v.padding.wide}, square: ${q(v.squareRadius)}, pressed: ${q(v.pressedRadius)}, selectedRound: ${q(v.selectedRadius)}, outline: ${v.outlineWidth})`)}
    }
  }
}

extension M3EFabMetrics {
  static func of(_ s: M3EFabSize) -> M3EFabMetrics {
    switch s {
${sizeSwitch(F, (v) => `.init(size: ${v.size}, icon: ${v.iconSize}, radius: ${q(v.radius)}, padding: ${v.padding}, spacing: ${v.iconSpacing}, textStyle: ${q(v.textStyle)})`)}
    }
  }
}

extension M3ESliderSize {
  /// (track height, handle height, track corner radius, inset icon size)
  var metrics: (track: CGFloat, handle: CGFloat, radius: CGFloat, icon: CGFloat) {
    switch self {
${sizeSwitch(SL, (v) => `(${v.trackHeight}, ${v.handleHeight}, ${v.trackRadius}, ${v.insetIconSize})`).replace(/return \(/g, 'return (')}
    }
  }
}

enum ButtonGroupTokens {
  static let connectedGap: CGFloat = ${num(comp.buttonGroup.connectedGap)}
  static let standardGap: CGFloat = ${num(comp.buttonGroup.standardGap)}
  /// Shape-scale token names.
  static let innerRadius = ${q(comp.buttonGroup.innerRadius)}
  static let innerPressedRadius = ${q(comp.buttonGroup.innerPressedRadius)}
  /// A pressed item in a standard group grows by this fraction of its height.
  static let standardPressedGrow: CGFloat = ${num(comp.buttonGroup.standardPressedGrow)}
}

enum SplitButtonTokens {
  static let gap: CGFloat = ${num(comp.splitButton.gap)}
  /// Shape-scale token names.
  static let innerRadius = ${q(comp.splitButton.innerRadius)}
  static let innerPressedRadius = ${q(comp.splitButton.innerPressedRadius)}
}

enum LoadingIndicatorTokens {
  static let containerSize: CGFloat = ${num(LI.containerSize)}
  static let indicatorSize: CGFloat = ${num(LI.indicatorSize)}
  static let shapes: [String] = [${LI.shapes.map(q).join(', ')}]
  static let globalRotationDuration: Double = ${num(LI.globalRotationDuration)}
  static let morphInterval: Double = ${num(LI.morphInterval)}
  static let morphDampingRatio: Double = ${num(LI.morphSpring.dampingRatio)}
  static let morphStiffness: Double = ${num(LI.morphSpring.stiffness)}
  static let morphVisibilityThreshold: Double = ${num(LI.morphSpring.visibilityThreshold)}
}

enum WavyProgressTokens {
${Object.entries(strip$(W)).map(([k, v]) => `  static let ${k}: Double = ${num(v)}`).join('\n')}
}
`;

// ----------------------------------------------------------------------------------------------- Dart

function dartShapeExpr(s) {
  const R = (r) => `CornerRounding(radius: ${num(r)})`;
  const round = (o) => (o.perVertexRounding ? `perVertexRounding: const [${o.perVertexRounding.map(R).join(', ')}]` : `rounding: const ${R(o.rounding)}`);
  let e;
  if (s.custom) {
    const pts = s.custom.points.map((p) => `MaterialShapes._p(${p.map(num).join(', ')})`).join(', ');
    e = `MaterialShapes._custom([${pts}], reps: ${s.custom.reps}${s.custom.mirroring ? ', mirroring: true' : ''})`;
  } else if (s.circle) e = s.circle.vertices ? `RoundedPolygon.circle(numVertices: ${s.circle.vertices})` : 'RoundedPolygon.circle()';
  else if (s.rectangle) e = `RoundedPolygon.rectangle(width: ${num(s.rectangle.width)}, height: ${num(s.rectangle.height)}, ${round(s.rectangle)})`;
  else if (s.polygon) e = `RoundedPolygon.regular(${s.polygon.vertices}, ${round(s.polygon)})`;
  else if (s.star) e = `RoundedPolygon.star(${s.star.vertices}, innerRadius: ${num(s.star.innerRadius)}, rounding: const ${R(s.star.rounding)})`;
  else throw new Error('unknown shape kind: ' + JSON.stringify(s));
  if (s.scale) e += `.scaled(${s.scale.map(num).join(', ')})`;
  if (s.rotate !== undefined) e += `.rotated(${num(s.rotate)})`;
  return e;
}

const dartShapes = `// ${HEADER}
part of 'material_shapes.dart';

/// The ${names.length} Material 3 Expressive shapes.
enum M3EShape implements M3EPolygonShape {
${names.map((n, i) => `  /// The M3E "${shapes[n].label}" shape.\n  ${n}${i === names.length - 1 ? ';' : ','}`).join('\n\n')}

  /// The shape normalized into the unit square. Built once, then cached.
  @override
  RoundedPolygon get polygon => MaterialShapes.polygon(this);
}

/// The ${labsNames.length} M3EKit Labs shapes: extra shapes in the M3 Expressive style that are not in Google's set.
enum M3ELabsShape implements M3EPolygonShape {
${labsNames.map((n, i) => `  /// The M3EKit Labs "${labs[n].label}" shape.\n  ${n}${i === labsNames.length - 1 ? ';' : ','}`).join('\n\n')}

  /// The shape normalized into the unit square. Built once, then cached.
  @override
  RoundedPolygon get polygon => MaterialShapes.labsPolygon(this);
}

RoundedPolygon _buildShape(M3EShape s) {
  switch (s) {
${names.map((n) => `    case M3EShape.${n}:\n      return ${dartShapeExpr(shapes[n])};`).join('\n')}
  }
}

RoundedPolygon _buildLabsShape(M3ELabsShape s) {
  switch (s) {
${labsNames.map((n) => `    case M3ELabsShape.${n}:\n      return ${dartShapeExpr(labs[n])};`).join('\n')}
  }
}
`;

const dartScheme = (name) => `const _${name}Motion = M3EMotion(\n${Object.entries(motion.schemes[name]).map(([k, v]) => `  ${k}: M3ESpring(${num(v.dampingRatio)}, ${num(v.stiffness)}),`).join('\n')}\n);`;
const dartTokens = () => `// ${HEADER}
part of 'm3e_theme.dart';

${dartScheme('expressive')}

${dartScheme('standard')}

${dartButtonSize}`;


const fontSizeOf = (role) => type[role].fontSize;
const radiusOf = (token) => corner[token];
const dartButtonSize = `/// Material 3 Expressive button sizes (container heights ${Object.values(B).map((v) => v.height).join(' / ')}).
enum M3EButtonSize {
${Object.entries(B).map(([k, v], i, a) => `  /// ${v.height} dp tall.\n  ${k}(${[v.height, v.padding, v.iconSize, fontSizeOf(v.textStyle), v.iconSpacing, radiusOf(v.squareRadius), radiusOf(v.pressedRadius), v.iconPadding].join(', ')})${i === a.length - 1 ? ';' : ','}`).join('\n\n')}

  /// Creates a size from its tokens.
  const M3EButtonSize(this.height, this.padding, this.iconSize, this.fontSize, this.iconSpacing, this.squareRadius,
      this.pressedRadius, this.iconPadding);

  /// Container height in logical pixels.
  final double height;

  /// Horizontal padding in logical pixels.
  final double padding;

  /// Icon size in logical pixels.
  final double iconSize;

  /// Label font size in logical pixels.
  final double fontSize;

  /// Space between the icon and the label in logical pixels.
  final double iconSpacing;

  /// Corner radius of the square shape at this size.
  final double squareRadius;

  /// Corner radius while pressed (the M3E "shape morph" on press).
  final double pressedRadius;

  /// Leading padding in logical pixels when the button starts with an icon.
  final double iconPadding;
}
`;

const dartEnum = (sizes, line) => Object.entries(sizes).map(([k, v], i, a) => `${line(k, v)}${i === a.length - 1 ? ';' : ','}`).join('\n\n');
const dartComponents = `// ${HEADER}
// Keep the SDK Material types for Flutter 3.27 compatibility.
// ignore: deprecated_member_use
import 'package:flutter/material.dart';

import '../shapes/material_shapes.dart';
import '../theme/m3e_theme.dart';

/// FAB sizes. The small FAB is deprecated in M3E.
enum M3EFabSize {
${dartEnum(F, (k, v) => `  /// ${v.size} dp.\n  ${k}(${dbl(v.size)}, ${dbl(v.iconSize)}, ${dbl(corner[v.radius])}, ${dbl(v.padding)}, ${dbl(v.iconSpacing)})`)}

  const M3EFabSize(this.size, this.iconSize, this.radius, this.padding, this.iconSpacing);

  /// Container size (the height of an extended FAB) in logical pixels.
  final double size;

  /// Icon size in logical pixels.
  final double iconSize;

  /// Corner radius in logical pixels.
  final double radius;

  /// Trailing padding of an extended FAB's label in logical pixels.
  final double padding;

  /// Space between the icon and the label of an extended FAB.
  final double iconSpacing;

  /// Label text style of an extended FAB at this size.
  TextStyle? textStyle(TextTheme t) => switch (this) {
${Object.entries(F).map(([k, v]) => `    M3EFabSize.${k} => t.${v.textStyle},`).join('\n')}
  };
}

/// Slider track sizes from the M3 Expressive slider spec (XS ... XL).
enum M3ESliderSize {
${dartEnum(SL, (k, v) => `  /// ${v.trackHeight} dp track.\n  ${k}(${dbl(v.trackHeight)}, ${dbl(v.handleHeight)}, ${dbl(v.trackRadius)}, ${dbl(v.insetIconSize)})`)}

  const M3ESliderSize(this.trackHeight, this.handleHeight, this.trackRadius, this.insetIconSize);

  /// Track height in logical pixels.
  final double trackHeight;

  /// Handle height in logical pixels.
  final double handleHeight;

  /// Outer corner radius of the track.
  final double trackRadius;

  /// Size of the icon inside the active track; 0 = this size shows none.
  final double insetIconSize;
}

/// Icon button tokens per [M3EButtonSize].
abstract final class IconButtonTokens {
  /// Height, icon size, horizontal padding per width preset, corner radii and outline width.
  static ({double height, double iconSize, double narrow, double standard, double wide, double squareRadius, double pressedRadius, double selectedRadius, double outlineWidth}) of(M3EButtonSize s) => switch (s) {
${Object.entries(IB).map(([k, v]) => `    M3EButtonSize.${k} => (height: ${dbl(v.height)}, iconSize: ${dbl(v.iconSize)}, narrow: ${dbl(v.padding.narrow)}, standard: ${dbl(v.padding.standard)}, wide: ${dbl(v.padding.wide)}, squareRadius: ${dbl(corner[v.squareRadius])}, pressedRadius: ${dbl(corner[v.pressedRadius])}, selectedRadius: ${dbl(corner[v.selectedRadius])}, outlineWidth: ${dbl(v.outlineWidth)}),`).join('\n')}
  };
}

/// Connected button group tokens (ButtonGroupDefaults).
abstract final class ButtonGroupTokens {
  /// Space between connected items.
  static const connectedGap = ${dbl(comp.buttonGroup.connectedGap)};

  /// Corner radius of the inner corners.
  static const innerRadius = ${dbl(corner[comp.buttonGroup.innerRadius])};
}

/// Split button tokens (SplitButtonDefaults).
abstract final class SplitButtonTokens {
  /// Space between the two segments.
  static const gap = ${dbl(comp.splitButton.gap)};

  /// Corner radius of the inner corners.
  static const innerRadius = ${dbl(corner[comp.splitButton.innerRadius])};
}

/// Loading indicator tokens (LoadingIndicatorDefaults).
abstract final class LoadingIndicatorTokens {
  /// Size of the contained indicator's container.
  static const containerSize = ${dbl(LI.containerSize)};

  /// Size of the morphing indicator shape.
  static const indicatorSize = ${dbl(LI.indicatorSize)};

  /// The indeterminate shape sequence.
  static const shapes = [${LI.shapes.map((n) => `M3EShape.${n}`).join(', ')}];

  /// Seconds per full global rotation.
  static const globalRotationDuration = ${dbl(LI.globalRotationDuration)};

  /// Seconds between morphs.
  static const morphInterval = ${dbl(LI.morphInterval)};

  /// Damping ratio of the morph spring.
  static const morphDampingRatio = ${dbl(LI.morphSpring.dampingRatio)};

  /// Stiffness of the morph spring.
  static const morphStiffness = ${dbl(LI.morphSpring.stiffness)};

  /// The morph spring counts as settled within this distance.
  static const morphVisibilityThreshold = ${dbl(LI.morphSpring.visibilityThreshold)};
}

/// Wavy progress indicator tokens (WavyProgressIndicatorDefaults).
abstract final class WavyProgressTokens {
${Object.entries(strip$(W)).map(([k, v]) => `  /// The \`${k}\` token.\n  static const ${k} = ${dbl(v)};`).join('\n\n')}
}
`;

// ---------------------------------------------------------------------- Labs component tokens (Swift, Dart)
// Field kinds come from the key: *Color is a color role (or #hex), *Style a type role, *Radius a corner
// token, *Shape / shape a shape name, count / max an integer, any other number a length or factor.

const LABS = ['avatar', 'avatarGroup', 'rating', 'skeleton', 'stepper', 'expandableList'];
const kindOf = (k, v) => {
  if (typeof v === 'number') return k === 'count' || k === 'max' ? 'int' : 'num';
  if (/(^c|C)olor$/.test(k)) return v.startsWith('#') ? 'hex' : 'color';
  if (/Style$/.test(k)) return 'style';
  if (/Radius$/.test(k)) return 'radius';
  if (/Shape$/.test(k) || k === 'shape') return 'shape';
  throw new Error(`labs token ${k}: unknown kind`);
};
const shapeEnum = (n) => (names.includes(n) ? 'M3EShape' : labsNames.includes(n) ? 'M3ELabsShape' : (() => { throw new Error('unknown shape ' + n); })());
const labsFields = (c) => Object.entries(strip$(comp[c])).filter(([, v]) => typeof v !== 'object');

function swiftLabsField(k, v) {
  switch (kindOf(k, v)) {
    case 'int': return `  static let ${k} = ${v}`;
    case 'num': return `  static let ${k}: CGFloat = ${num(v)}`;
    case 'hex': return `  static let ${k} = Color(m3eHex: 0x${v.slice(1)})`;
    case 'color': return `  static func ${k}(_ c: M3EColorScheme) -> Color { c.${v} }`;
    case 'style': return `  static let ${k} = M3ETypeRole.${v}`;
    case 'radius': return `  static func ${k}(_ s: M3EShapeScale) -> CGFloat { s.${v} }`;
    case 'shape': return `  static let ${k} = ${shapeEnum(v)}.${v}`;
  }
}
const AV = comp.avatar.sizes;
const swiftLabs = `// ${HEADER}
import SwiftUI

/// Avatar sizes (M3EKit Labs).
public enum M3EAvatarSize: String, CaseIterable, Sendable {
${Object.entries(AV).map(([k, v]) => `  /// ${v.size} pt.\n  case ${k}`).join('\n')}

  /// Width and height in points.
  public var size: CGFloat {
    switch self {
${sizeSwitch(AV, (v) => num(v.size))}
    }
  }

  /// Type role of initials at this size.
  public var textStyle: M3ETypeRole {
    switch self {
${sizeSwitch(AV, (v) => `.${v.textStyle}`)}
    }
  }
}

${LABS.map((c) => `enum ${upper(c)}Tokens {\n${labsFields(c).map(([k, v]) => swiftLabsField(k, v)).join('\n')}\n}`).join('\n\n')}
`;

function dartLabsField(k, v) {
  const doc = `  /// The \`${k}\` token.\n`;
  switch (kindOf(k, v)) {
    case 'int': return `${doc}  static const ${k} = ${v};`;
    case 'num': return `${doc}  static const ${k} = ${dbl(v)};`;
    case 'hex': return `${doc}  static const ${k} = Color(0xFF${v.slice(1)});`;
    case 'color': return `${doc}  static Color ${k}(ColorScheme c) => c.${v};`;
    case 'style': return `${doc}  static TextStyle? ${k}(TextTheme t) => t.${v};`;
    case 'radius': return `${doc}  static const ${k} = ${dbl(corner[v])};`;
    case 'shape': return `${doc}  static const ${k} = ${shapeEnum(v)}.${v};`;
  }
}
const dartLabs = `// ${HEADER}
// Keep the SDK Material types for Flutter 3.27 compatibility.
// ignore: deprecated_member_use
import 'package:flutter/material.dart';

import '../shapes/material_shapes.dart';

/// Avatar sizes (M3EKit Labs).
enum M3EAvatarSize {
${Object.entries(AV).map(([k, v], i, a) => `  /// ${v.size} dp.\n  ${k}(${dbl(v.size)})${i === a.length - 1 ? ';' : ','}`).join('\n\n')}

  const M3EAvatarSize(this.size);

  /// Width and height in logical pixels.
  final double size;

  /// Text style of initials at this size.
  TextStyle? textStyle(TextTheme t) => switch (this) {
${Object.entries(AV).map(([k, v]) => `    M3EAvatarSize.${k} => t.${v.textStyle},`).join('\n')}
  };
}

${LABS.map((c) => `/// ${upper(c)} tokens (M3EKit Labs).\nabstract final class ${upper(c)}Tokens {\n${labsFields(c).map(([k, v]) => dartLabsField(k, v)).join('\n\n')}\n}`).join('\n\n')}
`;

// ----------------------------------------------------------------------------------------- TypeScript

const tsBaseline = `// ${HEADER}
import type { ColorScheme } from './color';

export const baselineLightColors: ColorScheme = ${JSON.stringify(colors.light, null, 2)};

export const baselineDarkColors: ColorScheme = ${JSON.stringify(colors.dark, null, 2)};
`;

const tsSpec = `// ${HEADER}
// Raw spec values. The typed public tokens live in shape.ts, motion.ts, typography.ts and elevation.ts.

export const specCornerRadius = ${JSON.stringify(corner)} as const;

export const specMaterialShapeNames = ${JSON.stringify(names)} as const;

export const specLabsShapeNames = ${JSON.stringify(labsNames)} as const;

export const specMotionSchemes = ${JSON.stringify(motion.schemes)} as const;

export const specDuration = ${JSON.stringify(motion.duration)} as const;

export const specEasing = ${JSON.stringify(motion.easing)} as const;

export const specTypeScale = ${JSON.stringify(type)} as const;

export const specElevation = ${JSON.stringify(elev.elevation)} as const;

export const specStateLayerOpacity = ${JSON.stringify(elev.stateLayerOpacity)} as const;

export const specComponents = ${JSON.stringify(strip$(comp))} as const;
`;

// ------------------------------------------------------------------------------------- Kotlin (RN Android)

function ktShapeExpr(s) {
  const f = (n) => `${dbl(n)}f`;
  const R = (r) => `CornerRounding(${f(r)})`;
  const round = (o) => (o.perVertexRounding ? `perVertexRounding = listOf(${o.perVertexRounding.map(R).join(', ')})` : `rounding = ${R(o.rounding)}`);
  let e;
  if (s.custom) {
    const pts = s.custom.points.map((p) => `p(${p.map(f).join(', ')})`).join(', ');
    e = `custom(listOf(${pts}), reps = ${s.custom.reps}${s.custom.mirroring ? ', mirroring = true' : ''})`;
  } else if (s.circle) e = `RoundedPolygon.circle(${s.circle.vertices ?? 8})`;
  else if (s.rectangle) e = `RoundedPolygon.rectangle(width = ${f(s.rectangle.width)}, height = ${f(s.rectangle.height)}, ${round(s.rectangle)})`;
  else if (s.polygon) e = `RoundedPolygon(numVertices = ${s.polygon.vertices}, ${round(s.polygon)})`;
  else if (s.star) e = `RoundedPolygon.star(numVerticesPerRadius = ${s.star.vertices}, innerRadius = ${f(s.star.innerRadius)}, rounding = ${R(s.star.rounding)})`;
  else throw new Error('unknown shape kind: ' + JSON.stringify(s));
  if (s.scale) e += `.scaled(${s.scale.map(f).join(', ')})`;
  if (s.rotate !== undefined) e += `.rotated(${f(s.rotate)})`;
  return e + '.normalized()';
}

const ktSpring = (s) => `${dbl(s.dampingRatio)}f to ${dbl(s.stiffness)}f`;
const kotlin = `// ${HEADER}
@file:OptIn(ExperimentalMaterial3ExpressiveApi::class)

package com.m3e

import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.MaterialShapes
import androidx.graphics.shapes.CornerRounding
import androidx.graphics.shapes.RoundedPolygon
import androidx.graphics.shapes.circle
import androidx.graphics.shapes.rectangle
import androidx.graphics.shapes.star
import com.m3e.LabsShapeBuilder.custom
import com.m3e.LabsShapeBuilder.p
import com.m3e.LabsShapeBuilder.rotated
import com.m3e.LabsShapeBuilder.scaled

/** Spec token values. Android draws Google's own Compose components; these are the defaults a JS theme overrides. */
internal object M3ESpec {
  /** Corner radius scale (dp). */
  val cornerRadius: Map<String, Float> = mapOf(
${Object.entries(corner).map(([k, v]) => `    "${k}" to ${dbl(v)}f,`).join('\n')}
  )

  /** Motion schemes: spring name to (dampingRatio, stiffness). */
  val expressiveMotion: Map<String, Pair<Float, Float>> = mapOf(
${Object.entries(motion.schemes.expressive).map(([k, v]) => `    "${k}" to (${ktSpring(v)}),`).join('\n')}
  )
  val standardMotion: Map<String, Pair<Float, Float>> = mapOf(
${Object.entries(motion.schemes.standard).map(([k, v]) => `    "${k}" to (${ktSpring(v)}),`).join('\n')}
  )
}

/** Maps the JS shape names to the official \`MaterialShapes\` polygons, and the M3EKit Labs names to their polygons. */
fun materialShape(name: String): RoundedPolygon = when (name.lowercase()) {
${names.map((n) => `  "${n.toLowerCase()}" -> MaterialShapes.${upper(n)}`).join('\n')}
${labsNames.map((n) => `  "${n.toLowerCase()}" -> LabsShapes.${n}`).join('\n')}
  else -> MaterialShapes.Circle
}

/** The M3EKit Labs shapes (spec/shapes/labs.json), built once on first use. */
internal object LabsShapes {
${labsNames.map((n) => `  val ${n}: RoundedPolygon by lazy { ${ktShapeExpr(labs[n])} }`).join('\n')}
}
`;

// -------------------------------------------------------------------------------------------- Output

const fixture = fs.readFileSync(path.join(spec, 'fixtures/shapes.json'), 'utf8');
const seed = read('fixtures/seed-colors.json');
const hex = (c) => '0x' + c.slice(1);
const swiftSeedFixtures =
  `// AUTO-GENERATED from ${seed.source} via spec/fixtures/seed-colors.json. Do not edit.\n` +
  `let seedFixtureRoles: [String] = ${JSON.stringify(seed.roles)}\n\n` +
  'let seedFixtures: [(seed: UInt32, variant: String, dark: Bool, contrast: Double, colors: [UInt32])] = [\n' +
  seed.cases.map((c) => `  (${hex(c.seed)}, "${c.variant}", ${c.dark}, ${c.contrast}, [${c.colors.map(hex).join(', ')}]),\n`).join('') +
  ']\n';

// --stdin-name makes dart format use the package's language version, as it does for files on disk.
function dartFormat(src, file) {
  return execFileSync('dart', ['format', `--stdin-name=${file}`], { input: src, encoding: 'utf8' });
}
const prettierBin = path.join(root, 'react-native/node_modules/.bin/prettier');
function prettier(src, file) {
  if (!fs.existsSync(prettierBin)) return src;
  return execFileSync(prettierBin, ['--stdin-filepath', file], { input: src, encoding: 'utf8', cwd: path.join(root, 'react-native') });
}

const outputs = {
  'swift/Sources/M3EKit/Shapes/MaterialShapes.g.swift': () => swiftShapes,
  'swift/Sources/M3EKit/Theme/Tokens.g.swift': () => swiftTokens,
  'swift/Sources/M3EKit/Components/ComponentTokens.g.swift': () => swiftComponents,
  'swift/Sources/M3EKit/Components/LabsTokens.g.swift': () => swiftLabs,
  'flutter/lib/src/components/labs_tokens.g.dart': (f) => dartFormat(dartLabs, f),
  'flutter/lib/src/components/component_tokens.g.dart': (f) => dartFormat(dartComponents, f),
  'flutter/lib/src/shapes/material_shapes.g.dart': (f) => dartFormat(dartShapes, f),
  'flutter/lib/src/theme/m3e_tokens.g.dart': (f) => dartFormat(dartTokens(), f),
  'react-native/src/tokens/baseline.ts': (f) => prettier(tsBaseline, f),
  'react-native/src/tokens/spec.g.ts': (f) => prettier(tsSpec, f),
  'react-native/android/src/main/java/com/m3e/M3ESpec.g.kt': () => kotlin,
  // Shared geometry fixture (made by `npm run fixtures`): every shape port is tested against it.
  'swift/Tests/M3EKitTests/Fixtures/shapes.json': () => fixture,
  'flutter/test/fixtures/shapes.json': () => fixture,
  'swift/Tests/M3EKitTests/SeedFixtures.swift': () => swiftSeedFixtures,
};

let stale = 0;
for (const [rel, make] of Object.entries(outputs)) {
  const pkg = path.join(root, rel.split('/')[0]);
  if (!fs.existsSync(pkg)) continue;
  const file = path.join(root, rel);
  const want = make(file);
  const have = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  if (have === want) continue;
  stale++;
  if (check) console.error(`stale: ${rel}`);
  else {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, want);
    console.log(`wrote ${rel}`);
  }
}
if (check && stale) process.exit(1);
if (!stale) console.log('gen: up to date');

// ios/M3EKit in react-native is a copy of the Swift sources: keep it in step.
const sync = path.join(root, 'react-native/scripts/sync-swift.mjs');
if (fs.existsSync(sync) && fs.existsSync(path.join(root, 'swift'))) {
  try {
    execFileSync('node', [sync, ...(check ? ['--check'] : [])], { stdio: 'inherit', cwd: path.join(root, 'react-native') });
  } catch {
    process.exit(1);
  }
}
