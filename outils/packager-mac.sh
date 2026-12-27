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
SWIFT_SRC="$(mktemp -d)/inkwall_app.swift"
cat > "$SWIFT_SRC" << 'SWIFT'
import Cocoa
import WebKit
import UniformTypeIdentifiers

class AppDelegate: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate, WKDownloadDelegate {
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
        webView.navigationDelegate = self
        installerMenu()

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

    // Mot de passe des PDF : window.prompt n'existe pas dans WKWebView sans ce relais.
    func webView(_ webView: WKWebView,
                 runJavaScriptTextInputPanelWithPrompt prompt: String,
                 defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (String?) -> Void) {
        let alert = NSAlert()
        alert.messageText = prompt
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Annuler").keyEquivalent = "\u{1b}"
        let champ = NSSecureTextField(frame: NSRect(x: 0, y: 0, width: 260, height: 24))
        champ.stringValue = defaultText ?? ""
        alert.accessoryView = champ
        alert.window.initialFirstResponder = champ
        completionHandler(alert.runModal() == .alertFirstButtonReturn ? champ.stringValue : nil)
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.runModal()
        completionHandler()
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Annuler").keyEquivalent = "\u{1b}"
        completionHandler(alert.runModal() == .alertFirstButtonReturn)
    }

    // Exports : les liens <a download> sur blob: deviennent des téléchargements WKDownload.
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(navigationAction.shouldPerformDownload ? .download : .allow)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(navigationResponse.canShowMIMEType ? .allow : .download)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    var destinations: [ObjectIdentifier: URL] = [:]

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let fm = FileManager.default
        let dossier = fm.urls(for: .downloadsDirectory, in: .userDomainMask).first
            ?? fm.homeDirectoryForCurrentUser
        let nom = suggestedFilename.replacingOccurrences(of: "/", with: "-")
        let base = (nom as NSString).deletingPathExtension
        let ext = (nom as NSString).pathExtension
        var url = dossier.appendingPathComponent(nom)
        var n = 1
        while fm.fileExists(atPath: url.path) {
            url = dossier.appendingPathComponent(ext.isEmpty ? "\(base) (\(n))" : "\(base) (\(n)).\(ext)")
            n += 1
        }
        destinations[ObjectIdentifier(download)] = url
        completionHandler(url)
    }

    func signaler(_ download: WKDownload, ok: Bool) {
        let chemin = destinations.removeValue(forKey: ObjectIdentifier(download))?.path
        let json = (chemin.flatMap { try? JSONSerialization.data(withJSONObject: [$0]) })
            .flatMap { String(data: $0, encoding: .utf8) }
        let arg = json.map { String($0.dropFirst().dropLast()) } ?? "null"
        webView.evaluateJavaScript("signalerExport(\(ok), \(arg))")
    }

    func downloadDidFinish(_ download: WKDownload) { signaler(download, ok: true) }
    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        signaler(download, ok: false)
    }

    // Menus : sans menu Édition, Cmd+C/V/X/A ne sont pas routés vers la page.
    func installerMenu() {
        let barre = NSMenu()
        let appItem = NSMenuItem(); barre.addItem(appItem)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Quitter Inkwall", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        let editItem = NSMenuItem(); barre.addItem(editItem)
        let edit = NSMenu(title: "Édition")
        edit.addItem(withTitle: "Annuler", action: Selector(("undo:")), keyEquivalent: "z")
        edit.addItem(withTitle: "Couper", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copier", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Coller", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Tout sélectionner", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = edit
        NSApp.mainMenu = barre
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
    "$SWIFT_SRC" 2>&1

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

# --- Documents à côté du .dmg ------------------------------------------------
cp "$PROJET/LICENSE" "$PROJET/dist/mac/LICENCE.txt"
cp "$PROJET/outils/docs-mac/A LIRE.txt" "$PROJET/dist/mac/"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
if [ -x "$CHROME" ]; then
  "$CHROME" --headless --no-pdf-header-footer --virtual-time-budget=4000 \
    --print-to-pdf="$PROJET/dist/mac/Guide Inkwall.pdf" \
    "file://$PROJET/outils/docs-mac/guide.html" >/dev/null 2>&1 && echo "  ✓ Guide Inkwall.pdf"
else
  echo "  ⚠ Chrome absent : Guide Inkwall.pdf non généré"
fi
