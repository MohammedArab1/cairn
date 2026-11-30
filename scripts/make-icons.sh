#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

node_modules/.bin/electron scripts/generate-icon.cjs

rm -rf build/icon.iconset build/icon-256.png
mkdir -p build/icon.iconset

sips -z 16 16 build/icon.png --out build/icon.iconset/icon_16x16.png >/dev/null
sips -z 32 32 build/icon.png --out build/icon.iconset/icon_16x16@2x.png >/dev/null
sips -z 32 32 build/icon.png --out build/icon.iconset/icon_32x32.png >/dev/null
sips -z 64 64 build/icon.png --out build/icon.iconset/icon_32x32@2x.png >/dev/null
sips -z 128 128 build/icon.png --out build/icon.iconset/icon_128x128.png >/dev/null
sips -z 256 256 build/icon.png --out build/icon.iconset/icon_128x128@2x.png >/dev/null
sips -z 256 256 build/icon.png --out build/icon.iconset/icon_256x256.png >/dev/null
sips -z 512 512 build/icon.png --out build/icon.iconset/icon_256x256@2x.png >/dev/null
sips -z 512 512 build/icon.png --out build/icon.iconset/icon_512x512.png >/dev/null
sips -z 1024 1024 build/icon.png --out build/icon.iconset/icon_512x512@2x.png >/dev/null

iconutil -c icns build/icon.iconset -o build/icon.icns

sips -z 256 256 build/icon.png --out build/icon-256.png >/dev/null
node -e "const fs=require('fs'); const png=fs.readFileSync('build/icon-256.png'); const header=Buffer.from([0,0,1,0,1,0]); const entry=Buffer.alloc(16); entry.writeUInt8(0,0); entry.writeUInt8(0,1); entry.writeUInt8(0,2); entry.writeUInt8(0,3); entry.writeUInt16LE(1,4); entry.writeUInt16LE(32,6); entry.writeUInt32LE(png.length,8); entry.writeUInt32LE(22,12); fs.writeFileSync('build/icon.ico', Buffer.concat([header,entry,png]));"

rm -rf build/icon.iconset build/icon-256.png
echo "wrote build/icon.png, build/icon.icns, build/icon.ico"
