/**
 * Draws the icons of the installed app from the dial of the logo (components/layout/AppHeader.tsx).
 * Run again after a change to the logo: node scripts/build-icons.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const DIAL = `
  <g fill="none" stroke-width="3.2">
    <path d="M4.5 18.5A10.5 10.5 0 0 1 8.4 6.1" stroke="#DB3F49"/>
    <path d="M9.6 5.3A10.5 10.5 0 0 1 18.4 5.3" stroke="#F0CB57"/>
    <path d="M19.6 6.1A10.5 10.5 0 0 1 23.5 18.5" stroke="#129E84"/>
  </g>
  <line x1="14" y1="14.5" x2="19" y2="9.5" stroke="#EAF0F6" stroke-width="2.2" stroke-linecap="round"/>
  <circle cx="14" cy="14.5" r="2.4" fill="#EAF0F6"/>`;

/** share: width of the dial in the icon. radius: of the corners, for the systems that do not cut them */
function icon({ share, radius = 0 }) {
  const size = 24.2 / share;
  // The dial goes from 1.9 to 26.1 across, and from 2.2 to 19.3 down
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${14 - size / 2} ${10.8 - size / 2} ${size} ${size}">
  <rect x="${14 - size / 2}" y="${10.8 - size / 2}" width="${size}" height="${size}" rx="${radius * size}" fill="#121B25"/>${DIAL}
</svg>
`;
}

const png = (svg, width) => new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
const rounded = icon({ share: 0.74, radius: 0.2 });

mkdirSync('public/icons', { recursive: true });
writeFileSync('app/icon.svg', rounded);
writeFileSync('app/apple-icon.png', png(icon({ share: 0.7 }), 180));
writeFileSync('public/icons/icon-192.png', png(rounded, 192));
writeFileSync('public/icons/icon-512.png', png(rounded, 512));
// Android cuts its own shape: only the middle 80% is sure to stay
writeFileSync('public/icons/maskable-512.png', png(icon({ share: 0.58 }), 512));
