package dev.v5md.example

import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.view.HapticFeedbackConstants
import android.view.ViewGroup
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.FormatListBulleted
import androidx.compose.material.icons.automirrored.outlined.Redo
import androidx.compose.material.icons.automirrored.outlined.Undo
import androidx.compose.material.icons.outlined.AddBox
import androidx.compose.material.icons.outlined.CheckBox
import androidx.compose.material.icons.outlined.Code
import androidx.compose.material.icons.outlined.DataObject
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.FormatAlignCenter
import androidx.compose.material.icons.outlined.FormatAlignLeft
import androidx.compose.material.icons.outlined.FormatAlignRight
import androidx.compose.material.icons.outlined.FormatBold
import androidx.compose.material.icons.outlined.FormatItalic
import androidx.compose.material.icons.outlined.FormatListNumbered
import androidx.compose.material.icons.outlined.FormatQuote
import androidx.compose.material.icons.outlined.Image
import androidx.compose.material.icons.outlined.IndeterminateCheckBox
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.Palette
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.TableChart
import androidx.compose.material.icons.outlined.Toc
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.FileProvider
import androidx.webkit.WebViewAssetLoader
import java.io.File

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                V5mdEditorScreen()
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun V5mdEditorScreen() {
    val context = LocalContext.current
    val hostView = LocalView.current
    val bridge = remember { V5mdBridge() }

    var selectionState by remember { mutableStateOf(V5mdSelectionState()) }
    var editable by remember { mutableStateOf(true) }
    var currentTheme by remember { mutableStateOf("paper") }
    var showThemeMenu by remember { mutableStateOf(false) }
    var showExportMenu by remember { mutableStateOf(false) }
    var pendingImageCallback by remember { mutableStateOf<((String?, String?) -> Unit)?>(null) }

    val imagePicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia(),
    ) { uri: Uri? ->
        val callback = pendingImageCallback
        pendingImageCallback = null
        if (uri != null && callback != null) {
            val dataUrl = readUriAsDataUrl(context, uri)
            callback(dataUrl, "photo")
        } else {
            callback?.invoke(null, null)
        }
    }

    DisposableEffect(bridge) {
        bridge.onSelectionState = { selectionState = it }
        bridge.onHaptic = { style ->
            val constant = if (style == "selection") {
                HapticFeedbackConstants.CLOCK_TICK
            } else {
                HapticFeedbackConstants.KEYBOARD_TAP
            }
            hostView.performHapticFeedback(constant)
        }
        bridge.onPickImage = { callback ->
            pendingImageCallback = callback
            imagePicker.launch(
                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly),
            )
        }
        bridge.onOpenLink = { url -> openExternalLink(context, url) }
        bridge.onCopyRichText = { html, text -> copyToClipboard(context, html, text) }
        bridge.onExportFile = { payload -> shareExportedFile(context, payload) }
        onDispose { bridge.detach() }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {},
                navigationIcon = {
                    Row {
                        IconButton(
                            onClick = { bridge.undo() },
                            enabled = selectionState.canUndo,
                        ) {
                            Icon(Icons.AutoMirrored.Outlined.Undo, contentDescription = "Undo")
                        }
                        IconButton(
                            onClick = { bridge.redo() },
                            enabled = selectionState.canRedo,
                        ) {
                            Icon(Icons.AutoMirrored.Outlined.Redo, contentDescription = "Redo")
                        }
                    }
                },
                actions = {
                    IconButton(onClick = { bridge.toggleOutline() }) {
                        Icon(Icons.Outlined.Toc, contentDescription = "Outline")
                    }
                    IconButton(onClick = { bridge.openFind() }) {
                        Icon(Icons.Outlined.Search, contentDescription = "Find")
                    }
                    IconButton(
                        onClick = {
                            editable = !editable
                            bridge.setEditable(editable)
                        },
                    ) {
                        Icon(
                            imageVector = if (editable) Icons.Outlined.Visibility else Icons.Outlined.Edit,
                            contentDescription = if (editable) "Preview" else "Edit",
                        )
                    }
                    Box {
                        IconButton(onClick = { showThemeMenu = true }) {
                            Icon(Icons.Outlined.Palette, contentDescription = "Theme")
                        }
                        DropdownMenu(
                            expanded = showThemeMenu,
                            onDismissRequest = { showThemeMenu = false },
                        ) {
                            listOf("paper", "github", "nord", "tokyo-night", "catppuccin").forEach { theme ->
                                DropdownMenuItem(
                                    text = {
                                        Text(
                                            text = theme,
                                            fontWeight = if (theme == currentTheme) FontWeight.Bold else FontWeight.Normal,
                                        )
                                    },
                                    onClick = {
                                        currentTheme = theme
                                        bridge.setTheme(theme)
                                        showThemeMenu = false
                                    },
                                )
                            }
                        }
                    }
                    Box {
                        IconButton(onClick = { showExportMenu = true }) {
                            Icon(Icons.Outlined.Share, contentDescription = "Export")
                        }
                        DropdownMenu(
                            expanded = showExportMenu,
                            onDismissRequest = { showExportMenu = false },
                        ) {
                            listOf("markdown" to "Markdown", "html" to "HTML", "pdf" to "PDF").forEach { (kind, label) ->
                                DropdownMenuItem(
                                    text = { Text(label) },
                                    onClick = {
                                        bridge.exportFile(kind)
                                        showExportMenu = false
                                    },
                                )
                            }
                        }
                    }
                },
            )
        },
        bottomBar = {
            if (editable) {
                V5mdToolbar(
                    state = selectionState,
                    bridge = bridge,
                    modifier = Modifier
                        .navigationBarsPadding()
                        .imePadding(),
                )
            }
        },
    ) { innerPadding ->
        V5mdWebViewContainer(
            bridge = bridge,
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        )
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun V5mdWebViewContainer(
    bridge: V5mdBridge,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val assetLoader = remember(context) {
        WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(context))
            .build()
    }

    AndroidView(
        modifier = modifier,
        factory = { ctx ->
            WebView(ctx).apply {
                layoutParams = ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT,
                )
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                webViewClient = object : WebViewClient() {
                    override fun shouldInterceptRequest(
                        view: WebView,
                        request: WebResourceRequest,
                    ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)
                }
                addJavascriptInterface(bridge, "V5mdAndroid")
                bridge.attach(this)
                loadUrl("https://appassets.androidplatform.net/assets/v5md/embed.html")
            }
        },
    )
}

@Composable
private fun V5mdToolbar(
    state: V5mdSelectionState,
    bridge: V5mdBridge,
    modifier: Modifier = Modifier,
) {
    var forceFormatBar by remember { mutableStateOf(false) }

    LaunchedEffect(state.inTable, state.inImage) {
        if (!state.inTable && !state.inImage) {
            forceFormatBar = false
        }
    }

    val showTableBar = state.inTable && !forceFormatBar
    val showImageBar = state.inImage && !state.inTable && !forceFormatBar

    Surface(
        modifier = modifier.fillMaxWidth(),
        tonalElevation = 3.dp,
    ) {
        Column {
            HorizontalDivider()
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                when {
                    showTableBar -> {
                        ToolbarIconButton(Icons.Outlined.Tune, "Format toolbar", false) {
                            forceFormatBar = true
                        }
                        ToolbarDivider()
                        ToolbarIconButton(Icons.Outlined.AddBox, "Insert row below", false) {
                            bridge.runTableCommand("insertRowBelow")
                        }
                        ToolbarIconButton(Icons.Outlined.IndeterminateCheckBox, "Delete row", false) {
                            bridge.runTableCommand("deleteRow")
                        }
                        ToolbarTextButton("+Col", "Insert column right", false) {
                            bridge.runTableCommand("insertColumnRight")
                        }
                        ToolbarTextButton("-Col", "Delete column", false) {
                            bridge.runTableCommand("deleteColumn")
                        }
                        ToolbarDivider()
                        ToolbarIconButton(Icons.Outlined.FormatAlignLeft, "Align left", state.tableAlign == "left") {
                            bridge.runTableCommand("alignLeft")
                        }
                        ToolbarIconButton(Icons.Outlined.FormatAlignCenter, "Align center", state.tableAlign == "center") {
                            bridge.runTableCommand("alignCenter")
                        }
                        ToolbarIconButton(Icons.Outlined.FormatAlignRight, "Align right", state.tableAlign == "right") {
                            bridge.runTableCommand("alignRight")
                        }
                        ToolbarIconButton(Icons.Outlined.Delete, "Delete table", false) {
                            bridge.runTableCommand("deleteTable")
                        }
                    }
                    showImageBar -> {
                        ToolbarIconButton(Icons.Outlined.Tune, "Format toolbar", false) {
                            forceFormatBar = true
                        }
                        ToolbarDivider()
                        ToolbarTextButton("50%", "50 percent width", false) { bridge.resizeImage(50) }
                        ToolbarTextButton("75%", "75 percent width", false) { bridge.resizeImage(75) }
                        ToolbarTextButton("100%", "100 percent width", false) { bridge.resizeImage(100) }
                    }
                    else -> {
                        ToolbarIconButton(Icons.Outlined.FormatBold, "Bold", state.formats.contains("bold")) {
                            bridge.execCommand("bold")
                        }
                        ToolbarIconButton(Icons.Outlined.FormatItalic, "Italic", state.formats.contains("italic")) {
                            bridge.execCommand("italic")
                        }
                        ToolbarIconButton(Icons.Outlined.Code, "Inline code", state.formats.contains("inlineCode")) {
                            bridge.execCommand("inlineCode")
                        }
                        ToolbarDivider()
                        ToolbarTextButton("H1", "Heading 1", state.headingLevel == 1) {
                            bridge.execCommand("heading1")
                        }
                        ToolbarTextButton("H2", "Heading 2", state.headingLevel == 2) {
                            bridge.execCommand("heading2")
                        }
                        ToolbarTextButton("H3", "Heading 3", state.headingLevel == 3) {
                            bridge.execCommand("heading3")
                        }
                        ToolbarDivider()
                        ToolbarIconButton(
                            Icons.AutoMirrored.Outlined.FormatListBulleted,
                            "Bullet list",
                            state.formats.contains("bulletList"),
                        ) { bridge.execCommand("bulletList") }
                        ToolbarIconButton(
                            Icons.Outlined.FormatListNumbered,
                            "Ordered list",
                            state.formats.contains("orderedList"),
                        ) { bridge.execCommand("orderedList") }
                        ToolbarIconButton(Icons.Outlined.CheckBox, "Task list", state.formats.contains("taskList")) {
                            bridge.execCommand("taskList")
                        }
                        ToolbarIconButton(Icons.Outlined.FormatQuote, "Quote", state.formats.contains("quote")) {
                            bridge.execCommand("quote")
                        }
                        ToolbarDivider()
                        ToolbarIconButton(Icons.Outlined.Link, "Link", state.formats.contains("link")) {
                            bridge.execCommand("link")
                        }
                        ToolbarIconButton(Icons.Outlined.TableChart, "Insert table", state.inTable) {
                            bridge.execCommand("table")
                        }
                        ToolbarIconButton(Icons.Outlined.Image, "Insert image", state.inImage) {
                            bridge.execCommand("image")
                        }
                        ToolbarIconButton(Icons.Outlined.DataObject, "Code block", state.formats.contains("code")) {
                            bridge.execCommand("code")
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ToolbarIconButton(
    icon: ImageVector,
    description: String,
    active: Boolean,
    onClick: () -> Unit,
) {
    val bg = if (active) MaterialTheme.colorScheme.primary.copy(alpha = 0.14f) else Color.Transparent
    val tint = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
    IconButton(
        onClick = onClick,
        modifier = Modifier
            .size(36.dp)
            .background(bg, RoundedCornerShape(8.dp)),
    ) {
        Icon(icon, contentDescription = description, tint = tint, modifier = Modifier.size(18.dp))
    }
}

@Composable
private fun ToolbarTextButton(
    label: String,
    description: String,
    active: Boolean,
    onClick: () -> Unit,
) {
    val bg = if (active) MaterialTheme.colorScheme.primary.copy(alpha = 0.14f) else Color.Transparent
    val color = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
    TextButton(
        onClick = onClick,
        modifier = Modifier
            .height(36.dp)
            .background(bg, RoundedCornerShape(8.dp))
            .semantics { contentDescription = description },
    ) {
        Text(text = label, color = color, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun ToolbarDivider() {
    VerticalDivider(
        modifier = Modifier
            .height(20.dp)
            .width(1.dp)
            .padding(horizontal = 2.dp),
    )
}

private fun readUriAsDataUrl(context: Context, uri: Uri): String? {
    val mimeType = context.contentResolver.getType(uri) ?: "image/jpeg"
    val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: return null
    val base64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
    return "data:$mimeType;base64,$base64"
}

private fun openExternalLink(context: Context, url: String) {
    val parsed = Uri.parse(url)
    runCatching {
        CustomTabsIntent.Builder().build().launchUrl(context, parsed)
    }.onFailure {
        context.startActivity(Intent(Intent.ACTION_VIEW, parsed))
    }
}

private fun copyToClipboard(context: Context, html: String, text: String): Boolean {
    val manager = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return false
    val clip = if (html.isNotEmpty()) {
        ClipData.newHtmlText("v5md", text, html)
    } else {
        ClipData.newPlainText("v5md", text)
    }
    manager.setPrimaryClip(clip)
    return true
}

private fun shareExportedFile(context: Context, payload: V5mdExportPayload) {
    val bytes = runCatching { Base64.decode(payload.base64, Base64.DEFAULT) }.getOrNull() ?: return
    val exportDir = File(context.cacheDir, "exports").apply { mkdirs() }
    val outFile = File(exportDir, payload.fileName)
    outFile.writeBytes(bytes)
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", outFile)
    val intent = Intent(Intent.ACTION_SEND).apply {
        type = payload.mimeType
        putExtra(Intent.EXTRA_STREAM, uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    context.startActivity(Intent.createChooser(intent, payload.fileName))
}
