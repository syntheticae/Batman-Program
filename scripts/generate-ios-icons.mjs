import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SOURCE_LOGO = path.join(ROOT, "public", "source-logo.jpeg");
const BG_OBSIDIAN = { r: 5, g: 5, b: 5 };

async function generateIcons() {
  if (!fs.existsSync(SOURCE_LOGO)) {
    throw new Error(`Logo sumber tidak ditemukan di ${SOURCE_LOGO}`);
  }

  const appIconDir = path.join(
    ROOT,
    "ios",
    "App",
    "App",
    "Assets.xcassets",
    "AppIcon.appiconset",
  );
  const appIconPath = path.join(appIconDir, "AppIcon-512@2x.png");
  fs.mkdirSync(appIconDir, { recursive: true });

  // Crop center-top slightly to emphasize the Batman cowl in crisp B&W
  await sharp(SOURCE_LOGO)
    .resize(1024, 1024, { fit: "cover", position: "attention" })
    .grayscale()
    .modulate({ brightness: 0.96 })
    .linear(1.12, -8)
    .flatten({ background: BG_OBSIDIAN })
    .removeAlpha()
    .toColourspace("srgb")
    .png({ compressionLevel: 9 })
    .toFile(appIconPath);

  fs.writeFileSync(
    path.join(appIconDir, "Contents.json"),
    JSON.stringify(
      {
        images: [
          {
            filename: "AppIcon-512@2x.png",
            idiom: "universal",
            platform: "ios",
            size: "1024x1024",
          },
        ],
        info: { author: "xcode", version: 1 },
      },
      null,
      2,
    ) + "\n",
  );

  // Verify PNG header strictly: 1024x1024, colorType === 2 (RGB 24bpp, no alpha)
  const buf = fs.readFileSync(appIconPath);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf.readUInt8(25);
  console.log(`AppIcon verified: ${width}x${height} colorType=${colorType}`);
  if (width !== 1024 || height !== 1024 || colorType !== 2) {
    throw new Error(`Invalid AppIcon format: ${width}x${height} colorType=${colorType}`);
  }

  // Generate Splash (2732x2732 opaque #050505 with subtle centered 512px emblem)
  const emblem = await sharp(appIconPath)
    .resize(440, 440, { fit: "cover" })
    .composite([
      {
        input: Buffer.from(
          `<svg width="440" height="440"><rect x="0" y="0" width="440" height="440" rx="98" ry="98" fill="#ffffff"/></svg>`,
        ),
        blend: "dest-in",
      },
    ])
    .png()
    .toBuffer();

  const splashDir = path.join(
    ROOT,
    "ios",
    "App",
    "App",
    "Assets.xcassets",
    "Splash.imageset",
  );
  fs.mkdirSync(splashDir, { recursive: true });
  const splashFiles = [
    "splash-2732x2732.png",
    "splash-2732x2732-1.png",
    "splash-2732x2732-2.png",
  ];
  const primarySplash = path.join(splashDir, splashFiles[0]);
  await sharp({
    create: { width: 2732, height: 2732, channels: 3, background: BG_OBSIDIAN },
  })
    .composite([{ input: emblem, gravity: "center" }])
    .flatten({ background: BG_OBSIDIAN })
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toFile(primarySplash);

  for (const name of splashFiles.slice(1)) {
    fs.copyFileSync(primarySplash, path.join(splashDir, name));
  }
  fs.writeFileSync(
    path.join(splashDir, "Contents.json"),
    JSON.stringify(
      {
        images: [
          { idiom: "universal", filename: "splash-2732x2732-2.png", scale: "1x" },
          { idiom: "universal", filename: "splash-2732x2732-1.png", scale: "2x" },
          { idiom: "universal", filename: "splash-2732x2732.png", scale: "3x" },
        ],
        info: { author: "xcode", version: 1 },
      },
      null,
      2,
    ) + "\n",
  );

  // PWA + Apple Touch Icons
  const publicDir = path.join(ROOT, "public");
  await sharp(appIconPath)
    .resize(180, 180)
    .png({ compressionLevel: 9 })
    .toFile(path.join(publicDir, "apple-touch-icon.png"));
  await sharp(appIconPath)
    .resize(192, 192)
    .png({ compressionLevel: 9 })
    .toFile(path.join(publicDir, "icon-192.png"));
  await sharp(appIconPath)
    .resize(512, 512)
    .png({ compressionLevel: 9 })
    .toFile(path.join(publicDir, "icon-512.png"));
  console.log("Generated PWA icons & iOS Splash screens.");
}

generateIcons().catch((err) => {
  console.error(err);
  process.exit(1);
});
