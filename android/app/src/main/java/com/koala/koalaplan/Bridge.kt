package com.koala.koalaplan

import android.content.ContentValues
import android.content.Context
import android.os.Environment
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** Fonctions natives appelées par l'interface (objet KP). Les plans sont rangés dans l'espace privé de l'appli. */
class Bridge(private val a: MainActivity) {
    private val dir = File(a.filesDir, "plans").apply { mkdirs() }
    private var update: UpdateInfo? = null

    private fun file(name: String): File? {
        if (!name.endsWith(".koaplan") || name.contains('/') || name.contains('\\') || name.startsWith(".")) return null
        return File(dir, name)
    }

    @JavascriptInterface
    fun list(): String {
        val a = JSONArray()
        dir.listFiles { f -> f.name.endsWith(".koaplan") }?.sortedByDescending { it.lastModified() }?.forEach {
            a.put(JSONObject().put("name", it.name).put("time", it.lastModified()))
        }
        return a.toString()
    }

    @JavascriptInterface fun exists(name: String): Boolean = file(name)?.exists() == true
    @JavascriptInterface fun read(name: String): String = file(name)?.takeIf { it.exists() }?.readText() ?: ""
    @JavascriptInterface fun remove(name: String) { file(name)?.delete() }

    @JavascriptInterface
    fun write(name: String, data: String): String {
        val f = file(name) ?: return "nom de plan invalide"
        return runCatching {
            // écriture via un fichier temporaire : un plan existant n'est jamais à moitié écrasé
            val t = File(dir, "$name.tmp")
            t.writeText(data)
            if (!t.renameTo(f)) { f.delete(); check(t.renameTo(f)) }
            ""
        }.getOrElse { it.message ?: "erreur d'écriture" }
    }

    /** Enregistre un fichier dans Téléchargements/Koalaplan. */
    @JavascriptInterface
    fun exportFile(name: String, base64: String, mime: String): String = runCatching {
        val bytes = Base64.decode(base64, Base64.DEFAULT)
        val v = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, name)
            put(MediaStore.Downloads.MIME_TYPE, mime)
            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Koalaplan")
        }
        val uri = a.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v) ?: error("dossier Téléchargements indisponible")
        a.contentResolver.openOutputStream(uri)!!.use { it.write(bytes) }
        ""
    }.getOrElse { it.message ?: "erreur" }

    /** PDF à l'échelle : ouvre l'impression d'Android (choisir « Enregistrer au format PDF »). */
    @JavascriptInterface
    fun printPdf(name: String, html: String, size: String, landscape: Boolean) = a.runOnUiThread {
        val w = WebView(a)
        a.printWeb = w
        w.webViewClient = object : WebViewClient() {
            override fun onPageFinished(v: WebView, url: String?) {
                val pm = a.getSystemService(Context.PRINT_SERVICE) as PrintManager
                val m = if (size == "A3") PrintAttributes.MediaSize.ISO_A3 else PrintAttributes.MediaSize.ISO_A4
                val attrs = PrintAttributes.Builder()
                    .setMediaSize(if (landscape) m.asLandscape() else m.asPortrait())
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS).build()
                pm.print(name, v.createPrintDocumentAdapter(name), attrs)
            }
        }
        w.loadDataWithBaseURL("https://${MainActivity.HOST}/", html, "text/html", "utf-8", null)
    }

    @JavascriptInterface fun initialFile(): String = a.pending.also { a.pending = null } ?: ""
    @JavascriptInterface fun version(): String = BuildConfig.VERSION_NAME

    @JavascriptInterface
    fun checkUpdate() {
        a.scope.launch {
            val r = runCatching { Updater.check() }
            update = r.getOrNull()
            a.emit("update", when {
                r.isFailure -> JSONObject().put("state", "error").toString()
                update == null -> JSONObject().put("state", "latest").toString()
                else -> JSONObject().put("state", "available").put("version", update!!.version).toString()
            })
        }
    }

    @JavascriptInterface
    fun installUpdate() {
        val u = update ?: return
        if (!Updater.canInstall(a)) {
            a.emit("update", JSONObject().put("state", "error").put("message", "Autorise Koalaplan à installer des applis, puis appuie à nouveau sur Installer").toString())
            a.runOnUiThread { Updater.askInstallPermission(a) }
            return
        }
        a.scope.launch {
            var last = -1
            val f = runCatching {
                Updater.download(a, u.url) { p ->
                    val n = (p * 100).toInt()
                    if (n != last) { last = n; a.emit("update", JSONObject().put("state", "downloading").put("version", u.version).put("percent", n).toString()) }
                }
            }.getOrNull()
            if (f == null) a.emit("update", JSONObject().put("state", "error").put("message", "Téléchargement impossible, vérifie ta connexion").toString())
            else runCatching { Updater.install(a, f) }.onFailure { a.emit("update", JSONObject().put("state", "error").put("message", "Installation impossible").toString()) }
        }
    }

    @JavascriptInterface fun exit() = a.runOnUiThread { a.finish() }
}
