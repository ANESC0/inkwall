#!/bin/bash
# packager-mac.sh : Fabrique un Inkwall.app natif (WKWebView, pas de navigateur).
# Usage : bash outils/packager-mac.sh
set -euo pipefail

cd "$(dirname "$0")/.."
PROJET="$(pwd)"
APP="$PROJET/dist/mac/Inkwall.app"

echo ""
echo "  Construction de Inkwall.app…"
echo ""

rm -rf "$PROJET/dist/mac"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

# --- Copier les fichiers de l'app dans Resources --------------------------
cp "$PROJET/index.html"  "$APP/Contents/Resources/"
cp "$PROJET/app.js"      "$APP/Contents/Resources/"
cp -r "$PROJET/fonts"    "$APP/Contents/Resources/"
cp -r "$PROJET/vendor"   "$APP/Contents/Resources/"
# Embedder l'icône en base64 dans le HTML (WKWebView bloque les images file://)
if [ -f "$PROJET/docs/icon-header-new.jpeg" ]; then
  B64=$(base64 < "$PROJET/docs/icon-header-new.jpeg" | tr -d '\n')
  sed -i '' "s|src=\"docs/icon-header-new.jpeg\"|src=\"data:image/jpeg;base64,$B64\"|" "$APP/Contents/Resources/index.html"
fi

echo "  ✓ Fichiers copiés"

# --- Binaire natif Swift (WKWebView) --------------------------------------
cat > /tmp/inkwall_app.swift << 'SWIFT'
import Cocoa
import WebKit
import UniformTypeIdentifiers

class AppDelegate: NSObject, NSApplicationDelegate, WKUIDelegate {
    var window: NSWindow!
    var webView: WKWebView!

    func applicationDidFinishLaunching(_ notification: Notification) {
        let screen = NSScreen.main!.frame
        let w: CGFloat = min(900, screen.width * 0.75)
        let h: CGFloat = min(680, screen.height * 0.8)
        let x = (screen.width - w) / 2
        let y = (screen.height - h) / 2

        window = NSWindow(
            contentRect: NSRect(x: x, y: y, width: w, height: h),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered, defer: false)
        window.title = "Inkwall"
        window.minSize = NSSize(width: 480, height: 400)

        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
        webView = WKWebView(frame: window.contentView!.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.uiDelegate = self

        let bundle = Bundle.main.resourcePath!
        let htmlURL = URL(fileURLWithPath: bundle + "/index.html")
        let baseURL = URL(fileURLWithPath: bundle)
        webView.loadFileURL(htmlURL, allowingReadAccessTo: URL(fileURLWithPath: "/"))

        window.contentView!.addSubview(webView)
        window.makeKeyAndOrderFront(nil)
    }

    func webView(_ webView: WKWebView,
                 runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.canChooseFiles = true
        panel.begin { result in
            completionHandler(result == .OK ? panel.urls : nil)
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.activate(ignoringOtherApps: true)
app.run()
SWIFT

swiftc -O -o "$APP/Contents/MacOS/inkwall" \
    -framework Cocoa -framework WebKit \
    /tmp/inkwall_app.swift 2>&1

echo "  ✓ Binaire compilé"

# --- Info.plist ------------------------------------------------------------
cat > "$APP/Contents/Info.plist" << 'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key>  <string>inkwall</string>
  <key>CFBundleName</key>        <string>Inkwall</string>
  <key>CFBundleIdentifier</key>  <string>local.inkwall</string>
  <key>CFBundleVersion</key>     <string>1.0</string>
  <key>CFBundleIconFile</key>    <string>inkwall</string>
  <key>CFBundlePackageType</key> <string>APPL</string>
  <key>NSHighResolutionCapable</key> <true/>
</dict>
</plist>
PLIST

# --- Icône ----------------------------------------------------------------
build_icon() {
  local iconset src
  iconset="$(mktemp -d)/inkwall.iconset"
  mkdir -p "$iconset"

  # Source : nouvelle icône Gemini ou ancienne
  if [ -f "$PROJET/docs/icon-app.jpeg" ]; then
    src="$PROJET/docs/icon-app.jpeg"
  elif [ -f "$PROJET/docs/icon.jpeg" ]; then
    src="$PROJET/docs/icon.jpeg"
  else
    return 1
  fi

  for s in 16 32 128 256 512; do
    sips -s format png -z "$s" "$s" "$src" --out "$iconset/icon_${s}x${s}.png" >/dev/null 2>&1
    sips -s format png -z "$((s*2))" "$((s*2))" "$src" --out "$iconset/icon_${s}x${s}@2x.png" >/dev/null 2>&1
  done
  iconutil -c icns -o "$APP/Contents/Resources/inkwall.icns" "$iconset" 2>/dev/null
}
build_icon && echo "  ✓ Icône" || echo "  ⚠ Icône non générée"

# --- Signature ad hoc (sans compte Apple : évite un binaire "endommagé" sur Apple Silicon) ---
codesign --force --deep -s - "$APP" >/dev/null 2>&1 && echo "  ✓ Signature ad hoc" || echo "  ⚠ Signature non appliquée"

# --- Image disque : Inkwall.app + raccourci vers Applications ---------------
DMG="$PROJET/dist/mac/Inkwall.dmg"
STAGE="$(mktemp -d)"
cp -R "$APP" "$STAGE/"
ln -s /Applications "$STAGE/Applications"
hdiutil create -quiet -volname "Inkwall" -srcfolder "$STAGE" -ov -format UDZO "$DMG"
rm -rf "$STAGE"

echo ""
echo "  ✓ dist/mac/Inkwall.app ($(du -sh "$APP" | cut -f1))"
echo "  ✓ dist/mac/Inkwall.dmg ($(du -sh "$DMG" | cut -f1))"
echo ""
echo "  Double-clic sur le .dmg, puis glisser Inkwall dans Applications."
