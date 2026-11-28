package dev.v5md.example

import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONObject

data class V5mdSelectionState(
    val formats: Set<String> = emptySet(),
    val headingLevel: Int? = null,
    val inTable: Boolean = false,
    val inImage: Boolean = false,
    val tableAlign: String? = null,
    val canUndo: Boolean = false,
    val canRedo: Boolean = false,
    val editable: Boolean = true,
    val sourceMode: Boolean = false,
    val focused: Boolean = false,
) {
    companion object {
        fun fromJson(json: JSONObject?): V5mdSelectionState {
            if (json == null) return V5mdSelectionState()
            val formatsArray = json.optJSONArray("formats") ?: JSONArray()
            val formats = buildSet {
                for (i in 0 until formatsArray.length()) {
                    add(formatsArray.optString(i))
                }
            }
            val headingLevel = if (json.isNull("headingLevel")) null else json.optInt("headingLevel")
            val tableAlign = if (json.isNull("tableAlign")) null else json.optString("tableAlign")
            return V5mdSelectionState(
                formats = formats,
                headingLevel = headingLevel,
                inTable = json.optBoolean("inTable", false),
                inImage = json.optBoolean("inImage", false),
                tableAlign = tableAlign,
                canUndo = json.optBoolean("canUndo", false),
                canRedo = json.optBoolean("canRedo", false),
                editable = json.optBoolean("editable", true),
                sourceMode = json.optBoolean("sourceMode", false),
                focused = json.optBoolean("focused", false),
            )
        }
    }
}

data class V5mdExportPayload(
    val fileName: String,
    val mimeType: String,
    val base64: String,
)

class V5mdBridge(
    private val initialMarkdown: String = DEFAULT_MARKDOWN,
    private val initialTheme: String = "paper",
    private val initialLocale: String = "zh-CN",
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private var webView: WebView? = null
    private var requestSeq = 0

    var onSelectionState: (V5mdSelectionState) -> Unit = {}
    var onDocumentChanged: (markdown: String?, dirty: Boolean) -> Unit = { _, _ -> }
    var onKeyboardChanged: (keyboardHeight: Int) -> Unit = {}
    var onHaptic: (style: String) -> Unit = {}
    var onPickImage: (callback: (url: String?, alt: String?) -> Unit) -> Unit = { it(null, null) }
    var onOpenLink: (url: String) -> Unit = {}
    var onCopyRichText: (html: String, text: String) -> Boolean = { _, _ -> false }
    var onExportFile: (V5mdExportPayload) -> Unit = {}

    fun attach(webView: WebView) {
        this.webView = webView
    }

    fun detach() {
        this.webView = null
    }

    fun execCommand(command: String, args: List<Any>? = null) {
        val params = JSONObject().put("command", command)
        if (args != null) {
            params.put("args", JSONArray(args))
        }
        sendRequest("editor.execCommand", params)
    }

    fun runTableCommand(command: String) {
        sendRequest("editor.runTableCommand", JSONObject().put("command", command))
    }

    fun resizeImage(percent: Int) {
        sendRequest("editor.resizeImage", JSONObject().put("percent", percent))
    }

    fun undo() = sendRequest("editor.undo")
    fun redo() = sendRequest("editor.redo")
    fun toggleOutline() = sendRequest("editor.toggleOutline")
    fun openFind() = sendRequest("editor.openFind")
    fun setTheme(theme: String) = sendRequest("editor.setTheme", JSONObject().put("theme", theme))
    fun setEditable(editable: Boolean) = sendRequest("editor.setEditable", JSONObject().put("editable", editable))

    fun exportFile(kind: String, fileName: String = "v5md-note") {
        sendRequest(
            "editor.exportFile",
            JSONObject().put("kind", kind).put("fileName", fileName),
        )
    }

    fun sendRequest(method: String, params: JSONObject? = null) {
        requestSeq += 1
        val payload = JSONObject()
            .put("v", 1)
            .put("kind", "request")
            .put("id", "android-$requestSeq")
            .put("method", method)
        if (params != null) {
            payload.put("params", params)
        }
        postToWeb(payload)
    }

    fun sendResponse(id: String, result: JSONObject) {
        val payload = JSONObject()
            .put("v", 1)
            .put("kind", "response")
            .put("id", id)
            .put("ok", true)
            .put("result", result)
        postToWeb(payload)
    }

    fun sendErrorResponse(id: String, error: String) {
        val payload = JSONObject()
            .put("v", 1)
            .put("kind", "response")
            .put("id", id)
            .put("ok", false)
            .put("error", error)
        postToWeb(payload)
    }

    private fun postToWeb(payload: JSONObject) {
        val json = payload.toString()
            .replace("\u2028", "\\u2028")
            .replace("\u2029", "\\u2029")
        mainHandler.post {
            webView?.evaluateJavascript("window.__v5mdBridgeReceive($json);", null)
        }
    }

    @JavascriptInterface
    fun postMessage(raw: String) {
        val json = runCatching { JSONObject(raw) }.getOrNull() ?: return
        val kind = json.optString("kind")
        mainHandler.post {
            when (kind) {
                "event" -> handleEvent(json)
                "request" -> handleNativeRequest(json)
            }
        }
    }

    private fun handleEvent(json: JSONObject) {
        val event = json.optString("event")
        val payload = json.optJSONObject("payload")
        when (event) {
            "event.ready" -> {
                sendRequest(
                    "editor.init",
                    JSONObject()
                        .put("value", initialMarkdown)
                        .put("theme", initialTheme)
                        .put("locale", initialLocale)
                        .put("layout", "mobile")
                        .put("toolbar", false)
                        .put("outline", false),
                )
                payload?.optJSONObject("selectionState")?.let {
                    onSelectionState(V5mdSelectionState.fromJson(it))
                }
            }
            "event.change" -> {
                val markdown = if (payload?.has("markdown") == true) payload.optString("markdown") else null
                val dirty = payload?.optBoolean("dirty", true) ?: true
                onDocumentChanged(markdown, dirty)
            }
            "event.selectionState" -> {
                onSelectionState(V5mdSelectionState.fromJson(payload))
            }
            "event.keyboardChange" -> {
                onKeyboardChanged(payload?.optInt("keyboardHeight", 0) ?: 0)
            }
            "event.haptic" -> {
                onHaptic(payload?.optString("style", "light") ?: "light")
            }
        }
    }

    private fun handleNativeRequest(json: JSONObject) {
        val id = json.optString("id")
        val method = json.optString("method")
        val params = json.optJSONObject("params") ?: JSONObject()

        when (method) {
            "native.pickImage" -> {
                onPickImage { url, alt ->
                    if (!url.isNullOrEmpty()) {
                        sendResponse(
                            id,
                            JSONObject().put("url", url).put("alt", alt ?: "image"),
                        )
                    } else {
                        sendErrorResponse(id, "Cancelled")
                    }
                }
            }
            "native.openLink" -> {
                val url = params.optString("url")
                if (url.isNotEmpty()) onOpenLink(url)
                sendResponse(id, JSONObject().put("ok", true))
            }
            "native.copy" -> {
                val copied = onCopyRichText(
                    params.optString("html"),
                    params.optString("text"),
                )
                sendResponse(id, JSONObject().put("copied", copied))
            }
            "native.exportFile" -> {
                onExportFile(
                    V5mdExportPayload(
                        fileName = params.optString("fileName", "v5md-note.txt"),
                        mimeType = params.optString("mimeType", "application/octet-stream"),
                        base64 = params.optString("base64"),
                    ),
                )
                sendResponse(id, JSONObject().put("ok", true))
            }
            else -> sendErrorResponse(id, "Unsupported method: $method")
        }
    }

    companion object {
        const val DEFAULT_MARKDOWN =
            "# v5md for Android\n\n在移动设备上所见即所得地编写 Markdown。\n\n- 支持 **粗体**、*斜体*、`行内代码`\n- 支持表格、任务列表与图片缩放\n"
    }
}
