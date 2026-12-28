package com.koala.koalaplan

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.ViewGroup
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    lateinit var web: WebView
    val scope = MainScope()
    /** Plan reçu au lancement (JSON {path, data}), lu une seule fois par l'interface. */
    @Volatile var pending: String? = null
    var printWeb: WebView? = null
    /** Vrai quand Android a coupé le moteur d'affichage : la page est alors rechargée. */
    private var moteurCoupe = false
    private var fileCb: ValueCallback<Array<Uri>>? = null
    private val pickFile = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        fileCb?.onReceiveValue(if (uri != null) arrayOf(uri) else null)
        fileCb = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        web = WebView(this)
        // l'interface tient entre le bandeau du haut et la barre du bas, sur tous les écrans ; les marges sont
        // consommées ici pour que la page n'en rajoute pas (la WebView ne lui signale que l'encoche, pas le bandeau)
        val cadre = FrameLayout(this)
        cadre.setBackgroundColor(0xFF00071A.toInt())
        cadre.addView(web, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        WindowCompat.setDecorFitsSystemWindows(window, false)
        ViewCompat.setOnApplyWindowInsetsListener(cadre) { v, insets ->
            val m = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            v.setPadding(m.left, m.top, m.right, m.bottom)
            WindowInsetsCompat.CONSUMED
        }
        setContentView(cadre)
        web.setBackgroundColor(0xFF00071A.toInt())
        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mediaPlaybackRequiresUserGesture = true
        }
        web.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.host == HOST) return false
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
                return true
            }

            // sans ceci, Android ferme toute l'appli quand il coupe le moteur (mémoire pleine) ; le brouillon est repris au rechargement
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                android.util.Log.w("Koalaplan", "moteur coupé, plantage=" + detail.didCrash())
                (view.parent as? ViewGroup)?.removeView(view)
                view.destroy()
                if (view === web) { moteurCoupe = true; recreate() }
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(w: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCb?.onReceiveValue(null)
                fileCb = cb
                pickFile.launch("*/*")
                return true
            }
        }
        web.addJavascriptInterface(Bridge(this), "KP")
        pending = readIntent(intent)
        if (savedInstanceState == null || web.restoreState(savedInstanceState) == null) web.loadUrl("https://$HOST/assets/www/index.html")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                web.evaluateJavascript("window.back ? window.back() : false") { r -> if (r != "true") finish() }
            }
        })
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        readIntent(intent)?.let { emit("open", it) }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        if (!moteurCoupe) web.saveState(outState)
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    /** Envoie un évènement à l'interface (mises à jour, plan reçu). */
    fun emit(type: String, json: String) = runOnUiThread {
        if (!moteurCoupe) web.evaluateJavascript("window.__kp && __kp.emit(${JSONObject.quote(type)}, $json)", null)
    }

    private fun readIntent(i: Intent?): String? {
        if (i == null) return null
        @Suppress("DEPRECATION")
        val uri: Uri = when (i.action) {
            Intent.ACTION_VIEW -> i.data
            Intent.ACTION_SEND -> i.getParcelableExtra(Intent.EXTRA_STREAM)
            else -> null
        } ?: return null
        return runCatching {
            var name = "Plan reçu"
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                if (c.moveToFirst() && !c.isNull(0)) name = c.getString(0)
            }
            val data = contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: return null
            if (data.size > 20_000_000) return null
            JSONObject().put("path", name).put("data", String(data, Charsets.UTF_8)).toString()
        }.getOrNull()
    }

    companion object { const val HOST = "appassets.androidplatform.net" }
}
