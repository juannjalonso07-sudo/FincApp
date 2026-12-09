// Evita la ventana de consola en Windows (release).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;

fn main() {
    tauri::Builder::default()
        // Actualización automática: la app busca la versión nueva al abrir (src/app/actualizar.ts).
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            if let Some(ventana) = app.get_webview_window("main") {
                limpiar_version_vieja(&ventana);
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("No se pudo iniciar FincApp");
}

/// Hasta el 9/12/2026 la app de escritorio registraba el service worker de la versión web. WebView2 no le pasa
/// a ese service worker los archivos nuevos del instalador, así que seguía mostrando la versión vieja para siempre,
/// aunque se reinstalara. Al abrir, borramos service workers y Cache Storage (nunca IndexedDB ni la sesión: ahí
/// están los datos sin sincronizar) y, si la pantalla venía del service worker, recargamos con los archivos nuevos.
#[cfg(windows)]
fn limpiar_version_vieja(ventana: &tauri::WebviewWindow) {
    use webview2_com::ClearBrowsingDataCompletedHandler;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Profile2, ICoreWebView2_13, COREWEBVIEW2_BROWSING_DATA_KINDS_CACHE_STORAGE,
        COREWEBVIEW2_BROWSING_DATA_KINDS_SERVICE_WORKERS,
    };
    use windows::core::Interface;

    let para_recargar = ventana.clone();
    let _ = ventana.with_webview(move |webview| unsafe {
        let Ok(core) = webview.controller().CoreWebView2() else { return };
        let Ok(core13) = core.cast::<ICoreWebView2_13>() else { return };
        let Ok(perfil) = core13.Profile() else { return };
        let Ok(perfil2) = perfil.cast::<ICoreWebView2Profile2>() else { return };
        let listo = ClearBrowsingDataCompletedHandler::create(Box::new(move |_| {
            let _ = para_recargar.eval("if (navigator.serviceWorker && navigator.serviceWorker.controller) location.reload()");
            Ok(())
        }));
        let _ = perfil2.ClearBrowsingData(
            COREWEBVIEW2_BROWSING_DATA_KINDS_SERVICE_WORKERS | COREWEBVIEW2_BROWSING_DATA_KINDS_CACHE_STORAGE,
            &listo,
        );
    });
}

#[cfg(not(windows))]
fn limpiar_version_vieja(_ventana: &tauri::WebviewWindow) {}
