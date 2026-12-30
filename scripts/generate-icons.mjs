import sharp from 'sharp';

const sizes = [16, 48, 128];

function createIconSVG(size) {
  const padding = size * 0.08;
  const inner = size - padding * 2;
  const cornerR = size * 0.12;

  return `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#4F46E5"/>
      <stop offset="100%" style="stop-color:#7C3AED"/>
    </linearGradient>
  </defs>
  <!-- Background -->
  <rect width="${size}" height="${size}" rx="${cornerR}" fill="url(#bg)"/>
  <!-- Subtle xL watermark in background (below document) -->
  <text x="${size * 0.5}" y="${size * 0.92}" 
        font-family="Arial, sans-serif" font-size="${size * 0.5}" font-weight="900"
        fill="white" opacity="0.07" text-anchor="middle" letter-spacing="${size * 0.03}">xL</text>
  <!-- Document shape -->
  <rect x="${padding + inner * 0.15}" y="${padding + inner * 0.08}" 
        width="${inner * 0.7}" height="${inner * 0.78}" 
        rx="${size * 0.04}" fill="white" opacity="0.95"/>
  <!-- Document fold -->
  <path d="M ${padding + inner * 0.65} ${padding + inner * 0.08} 
           L ${padding + inner * 0.65} ${padding + inner * 0.22} 
           L ${padding + inner * 0.85} ${padding + inner * 0.22} Z" 
        fill="#E0E7FF"/>
  <!-- Text lines -->
  <rect x="${padding + inner * 0.25}" y="${padding + inner * 0.32}" 
        width="${inner * 0.5}" height="${size * 0.035}" rx="${size * 0.015}" fill="#4F46E5" opacity="0.7"/>
  <rect x="${padding + inner * 0.25}" y="${padding + inner * 0.42}" 
        width="${inner * 0.4}" height="${size * 0.035}" rx="${size * 0.015}" fill="#4F46E5" opacity="0.5"/>
  <rect x="${padding + inner * 0.25}" y="${padding + inner * 0.52}" 
        width="${inner * 0.45}" height="${size * 0.035}" rx="${size * 0.015}" fill="#4F46E5" opacity="0.5"/>
  <rect x="${padding + inner * 0.25}" y="${padding + inner * 0.62}" 
        width="${inner * 0.35}" height="${size * 0.035}" rx="${size * 0.015}" fill="#4F46E5" opacity="0.3"/>
  <!-- Small xL signature inside document, centered -->
  <text x="${size * 0.5}" y="${padding + inner * 0.78}" 
        font-family="Arial, sans-serif" font-size="${size * 0.1}" font-weight="700"
        fill="#4F46E5" opacity="0.18" text-anchor="middle" letter-spacing="${size * 0.02}">xL</text>
  <!-- Arrow down (extract) -->
  <circle cx="${padding + inner * 0.82}" cy="${padding + inner * 0.75}" 
          r="${inner * 0.12}" fill="#4F46E5"/>
  <path d="M ${padding + inner * 0.82} ${padding + inner * 0.67} 
           L ${padding + inner * 0.82} ${padding + inner * 0.83} 
           M ${padding + inner * 0.77} ${padding + inner * 0.78} 
           L ${padding + inner * 0.82} ${padding + inner * 0.83} 
           L ${padding + inner * 0.87} ${padding + inner * 0.78}" 
        stroke="white" stroke-width="${size * 0.025}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
}

async function generateIcons() {
  for (const size of sizes) {
    const svg = createIconSVG(size);
    const buffer = Buffer.from(svg);

    await sharp(buffer)
      .resize(size, size)
      .png()
      .toFile(`public/icons/icon-${size}.png`);

    console.log(`✓ Generated icon-${size}.png (${size}x${size})`);
  }

  // Also copy to dist if it exists
  const fs = await import('fs');
  if (fs.existsSync('dist/icons')) {
    for (const size of sizes) {
      fs.copyFileSync(
        `public/icons/icon-${size}.png`,
        `dist/icons/icon-${size}.png`
      );
      console.log(`✓ Copied icon-${size}.png to dist/`);
    }
  }
}

generateIcons().catch(console.error);
