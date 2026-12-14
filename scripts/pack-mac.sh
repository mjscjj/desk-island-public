#!/bin/bash
# Apple 芯片 Mac 上打包。可传本机已下载的 Electron zip，校验值来自锁定的 npm 包。
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $(uname -s) == Darwin && $(uname -m) == arm64 ]] || { echo '请在 Apple 芯片 Mac 上打包'; exit 1; }
version=$(node -p "require('./node_modules/electron/package.json').version")
file="electron-v$version-darwin-arm64.zip"
hash=$(node -p "require('./node_modules/electron/checksums.json')['$file']")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
zip=${1:-"$work/$file"}
if [[ $# == 0 ]]; then
  curl -fL --retry 2 "https://github.com/electron/electron/releases/download/v$version/$file" -o "$zip"
fi
[[ $(shasum -a 256 "$zip" | cut -d' ' -f1) == "$hash" ]] || { echo 'Electron 校验失败'; exit 1; }
ditto -x -k "$zip" "$work"
contents="$work/Electron.app/Contents"
res="$contents/Resources"
rm -f "$res/default_app.asar"
mkdir -p "$res/app/electron"
cp electron/{main,preload}.cjs "$res/app/electron/"
cp -R dist "$res/app/"
cp "$work/LICENSE" "$work/LICENSES.chromium.html" "$res/"
echo '{"name":"desk-island","productName":"桌面小岛","version":"0.1.0","main":"electron/main.cjs"}' > "$res/app/package.json"
mv "$contents/MacOS/Electron" "$contents/MacOS/DeskIsland"
plist="$contents/Info.plist"
plutil -replace CFBundleExecutable -string DeskIsland "$plist"
plutil -replace CFBundleIdentifier -string zone.mindflow.desk-island "$plist"
plutil -replace CFBundleName -string 桌面小岛 "$plist"
plutil -replace CFBundleDisplayName -string 桌面小岛 "$plist"
plutil -replace CFBundleShortVersionString -string 0.1.0 "$plist"
plutil -replace CFBundleVersion -string 1 "$plist"
icons="$work/DeskIsland.iconset"
mkdir "$icons"
for n in 16 32 128 256 512; do
  sips -z "$n" "$n" electron/icon.png --out "$icons/icon_${n}x${n}.png" >/dev/null
  sips -z "$((2*n))" "$((2*n))" electron/icon.png --out "$icons/icon_${n}x${n}@2x.png" >/dev/null
done
iconutil -c icns "$icons" -o "$res/DeskIsland.icns"
plutil -replace CFBundleIconFile -string DeskIsland.icns "$plist"
codesign --force --deep --sign - "$work/Electron.app"
codesign --verify --deep --strict "$work/Electron.app"
mkdir -p release
rm -rf release/桌面小岛.app
mv "$work/Electron.app" release/桌面小岛.app
echo '已生成 release/桌面小岛.app'
