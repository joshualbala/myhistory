// Usage: node scripts/assets/watercolor.mjs public/textures/watercolor.webp
// Paints a soft watercolor background (pastel washes in the Mom / Dad / Me colors on cream
// paper) with SVG turbulence filters, rendered once to an image so pages stay fast.
import sharp from "sharp";

const W = 2400;
const H = 1500;

// [cx, cy, rx, ry, color, opacity, seed]
const washes = [
  [260, 200, 620, 420, "#f2a0a3", 0.5, 3],
  [2150, 620, 560, 520, "#f7bf95", 0.48, 7],
  [500, 1360, 760, 420, "#a8bdf3", 0.5, 11],
  [1500, 120, 520, 260, "#a8bdf3", 0.28, 19],
  [1900, 1420, 520, 300, "#f2a0a3", 0.3, 23],
  [1150, 760, 420, 300, "#f6e3a8", 0.22, 29],
];

const filters = washes
  .map(
    ([, , , , , , seed], i) => `
  <filter id="w${i}" x="-50%" y="-50%" width="200%" height="200%">
    <feTurbulence type="fractalNoise" baseFrequency="0.003" numOctaves="3" seed="${seed}" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="200" xChannelSelector="R" yChannelSelector="G" result="d"/>
    <feGaussianBlur in="d" stdDeviation="14" result="soft"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="2" seed="${seed + 1}" result="g"/>
    <feColorMatrix in="g" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -0.55 1.15" result="gm"/>
    <feComposite in="soft" in2="gm" operator="in"/>
  </filter>
  <filter id="e${i}" x="-50%" y="-50%" width="200%" height="200%">
    <feTurbulence type="fractalNoise" baseFrequency="0.003" numOctaves="3" seed="${seed}" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="200" xChannelSelector="R" yChannelSelector="G" result="d"/>
    <feGaussianBlur in="d" stdDeviation="4"/>
  </filter>`,
  )
  .join("");

const gradients = washes
  .map(
    ([, , , , color], i) => `
  <radialGradient id="g${i}">
    <stop offset="0" stop-color="${color}" stop-opacity="0.55"/>
    <stop offset="0.75" stop-color="${color}" stop-opacity="0.8"/>
    <stop offset="1" stop-color="${color}" stop-opacity="1"/>
  </radialGradient>`,
  )
  .join("");

const shapes = washes
  .map(
    ([cx, cy, rx, ry, color, op], i) => `
  <g style="mix-blend-mode:multiply">
    <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#g${i})" opacity="${op}" filter="url(#w${i})"/>
    <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${color}" stroke-width="7" opacity="${op * 0.45}" filter="url(#e${i})"/>
  </g>`,
  )
  .join("");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>${filters}${gradients}
    <filter id="paper">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="5"/>
      <feColorMatrix type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.35  0 0 0 0 0.25  0 0 0 0.09 0"/>
    </filter>
  </defs>
  <rect width="${W}" height="${H}" fill="#fff8ef"/>
  ${shapes}
  <rect width="${W}" height="${H}" filter="url(#paper)"/>
</svg>`;

await sharp(Buffer.from(svg)).webp({ quality: 82 }).toFile(process.argv[2]);
console.log("wrote", process.argv[2]);
