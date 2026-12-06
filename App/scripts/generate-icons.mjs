import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const INK_INDIGO = "#2B3A67";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const appRoot = path.resolve(__dirname, "..");

const sourceSvgPath = path.join(appRoot, "public", "cents-icon.svg");
const appIconSvgPath = path.join(appRoot, "app", "icon.svg");
const faviconIcoPath = path.join(appRoot, "app", "favicon.ico");
const appleIconPath = path.join(appRoot, "app", "apple-icon.png");
const publicIconsDir = path.join(appRoot, "public", "icons");
const icon192Path = path.join(publicIconsDir, "icon-192.png");
const icon512Path = path.join(publicIconsDir, "icon-512.png");
const icon512MaskablePath = path.join(publicIconsDir, "icon-512-maskable.png");

/**
 * Encodes an array of square PNG buffers into a multi-resolution Windows/browser ICO file.
 */
function buildIco(entries) {
  const headerSize = 6;
  const dirEntrySize = 16;
  let offset = headerSize + dirEntrySize * entries.length;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type: 1 = ICO
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  const bodies = [];

  for (const { size, data } of entries) {
    const dir = Buffer.alloc(dirEntrySize);
    dir.writeUInt8(size >= 256 ? 0 : size, 0);
    dir.writeUInt8(size >= 256 ? 0 : size, 1);
    dir.writeUInt8(0, 2); // Color count (0 = >=256 colors)
    dir.writeUInt8(0, 3); // Reserved
    dir.writeUInt16LE(1, 4); // Color planes
    dir.writeUInt16LE(32, 6); // Bits per pixel
    dir.writeUInt32LE(data.length, 8);
    dir.writeUInt32LE(offset, 12);

    dirEntries.push(dir);
    bodies.push(data);
    offset += data.length;
  }

  return Buffer.concat([header, ...dirEntries, ...bodies]);
}

async function main() {
  if (!fs.existsSync(sourceSvgPath)) {
    throw new Error(`Missing source icon SVG: ${sourceSvgPath}`);
  }

  const rawSvg = fs.readFileSync(sourceSvgPath);
  fs.mkdirSync(publicIconsDir, { recursive: true });

  // 1. Browser tab SVG icon (exact copy of App/public/cents-icon.svg)
  fs.copyFileSync(sourceSvgPath, appIconSvgPath);

  // Strip embedded C2PA XML metadata in-memory if present so librsvg never chokes on unknown namespaces.
  const renderSvg = Buffer.from(
    rawSvg.toString("utf8").replace(/<metadata>[\s\S]*?<\/metadata>/i, ""),
    "utf8",
  );

  // Supersampled vector density for crisp downsampling
  const renderFromSvg = () => sharp(renderSvg, { density: 144 });

  // 2. favicon.ico (32x32 + 48x48 PNG payloads)
  const [ico32, ico48] = await Promise.all([
    renderFromSvg().resize(32, 32).png().toBuffer(),
    renderFromSvg().resize(48, 48).png().toBuffer(),
  ]);
  fs.writeFileSync(
    faviconIcoPath,
    buildIco([
      { size: 32, data: ico32 },
      { size: 48, data: ico48 },
    ]),
  );

  // 3. iOS home-screen icon: 180x180 full-bleed opaque square (no rounded corners, no alpha)
  await renderFromSvg()
    .resize(180, 180)
    .flatten({ background: INK_INDIGO })
    .png({ compressionLevel: 9 })
    .toFile(appleIconPath);

  // 4. PWA manifest icons ("any"): 192x192 and 512x512 PNGs preserving the rounded square SVG
  await Promise.all([
    renderFromSvg().resize(192, 192).png({ compressionLevel: 9 }).toFile(icon192Path),
    renderFromSvg().resize(512, 512).png({ compressionLevel: 9 }).toFile(icon512Path),
  ]);

  // 5. PWA manifest maskable icon: 512x512 opaque full-bleed #2B3A67 with mark scaled into 80% safe zone (408px centered, 52px margin)
  const maskableInnerSize = 408;
  const maskableMargin = (512 - maskableInnerSize) / 2;
  await renderFromSvg()
    .resize(maskableInnerSize, maskableInnerSize)
    .extend({
      top: maskableMargin,
      bottom: maskableMargin,
      left: maskableMargin,
      right: maskableMargin,
      background: INK_INDIGO,
    })
    .flatten({ background: INK_INDIGO })
    .png({ compressionLevel: 9 })
    .toFile(icon512MaskablePath);

  console.log("Generated Cents app icons and favicon successfully.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
