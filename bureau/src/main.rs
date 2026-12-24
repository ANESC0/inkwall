// Coque native Windows / Linux : une fenêtre, la page web, rien d'autre.
// La page n'a accès à aucune commande native (aucune « capability » déclarée).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::{Path, PathBuf};
use tauri::{
    webview::{DownloadEvent, PermissionKind, PermissionResponse},
    Manager, Runtime, Url, Webview, WebviewUrl, WebviewWindowBuilder,
};

/// Seules la page embarquée et les données qu'elle fabrique (blob:) sont autorisées.
fn navigation_autorisee(url: &Url) -> bool {
    match url.scheme() {
        "tauri" | "blob" => true,
        "about" => url.as_str() == "about:blank",
        "http" | "https" => url.host_str() == Some("tauri.localhost"), // origine de l'app sous Windows
        _ => false,
    }
}

/// WebView2 demande une permission dès le deuxième fichier d'un même export. Rien d'autre
/// (caméra, position…) n'est utile à l'app.
fn permission(genre: PermissionKind) -> PermissionResponse {
    match genre {
        PermissionKind::AutomaticDownloads => PermissionResponse::Allow,
        _ => PermissionResponse::Deny,
    }
}

/// `dossier/nom`, ou `dossier/nom (1)`, `(2)`… : un export n'écrase jamais un fichier.
fn chemin_libre(dossier: &Path, nom: &Path) -> PathBuf {
    let base = nom.file_stem().unwrap_or_default().to_string_lossy();
    let ext = nom.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
    let mut chemin = dossier.join(nom);
    let mut n = 1;
    while chemin.exists() {
        chemin = dossier.join(format!("{base} ({n}){ext}"));
        n += 1;
    }
    chemin
}

fn telechargement<R: Runtime>(webview: Webview<R>, evenement: DownloadEvent<'_>) -> bool {
    match evenement {
        DownloadEvent::Requested { url, destination } => {
            if url.scheme() != "blob" {
                return false;
            }
            // Sans dossier Téléchargements (session Linux minimale), le moteur viserait le
            // répertoire courant, parfois « / » : on se rabat sur le dossier personnel.
            let dossier_absent = webview.path().download_dir().map_or(true, |d| !d.is_dir());
            if dossier_absent {
                if let (Ok(perso), Some(nom)) = (webview.path().home_dir(), destination.file_name()) {
                    *destination = chemin_libre(&perso, Path::new(nom));
                }
            }
            true
        }
        DownloadEvent::Finished { path, success, .. } => {
            let chemin = path.map(|p| p.to_string_lossy().into_owned());
            let _ = webview.eval(format!(
                "signalerExport({}, {})",
                serde_json::json!(success),
                serde_json::json!(chemin)
            ));
            true
        }
        _ => true,
    }
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            WebviewWindowBuilder::new(app, "principale", WebviewUrl::default())
                .title("Inkwall")
                .inner_size(1100.0, 760.0)
                .min_inner_size(480.0, 400.0)
                .center()
                // Sinon la coque intercepte le glisser-déposer et la page ne le voit pas.
                .disable_drag_drop_handler()
                .on_navigation(navigation_autorisee)
                .on_download(telechargement)
                .on_permission_request(|_, genre| permission(genre))
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("impossible de démarrer Inkwall");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn navigation_limitee_a_l_app() {
        let ok = |u: &str| navigation_autorisee(&Url::parse(u).unwrap());
        assert!(ok("tauri://localhost/index.html"));
        assert!(ok("http://tauri.localhost/"));
        assert!(ok("blob:tauri://localhost/1234"));
        assert!(!ok("https://example.com/"));
        assert!(!ok("http://tauri.localhost.example.com/"));
        assert!(!ok("file:///etc/passwd"));
        assert!(!ok("data:text/html,x"));
    }

    #[test]
    fn un_export_n_ecrase_rien() {
        let d = std::env::temp_dir().join(format!("inkwall-test-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let nom = Path::new("jean.dupont-filigrane.pdf");
        assert_eq!(chemin_libre(&d, nom), d.join(nom));
        std::fs::write(d.join(nom), "").unwrap();
        assert_eq!(chemin_libre(&d, nom), d.join("jean.dupont-filigrane (1).pdf"));
        std::fs::remove_dir_all(&d).unwrap();
    }
}
