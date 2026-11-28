import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'v5md_bridge.dart';
import 'v5md_toolbar.dart';

void main() {
  runApp(const V5mdExampleApp());
}

class V5mdExampleApp extends StatelessWidget {
  const V5mdExampleApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      theme: ThemeData(useMaterial3: true, colorSchemeSeed: Colors.indigo),
      home: const EditorPage(),
    );
  }
}

class EditorPage extends StatefulWidget {
  const EditorPage({super.key});

  @override
  State<EditorPage> createState() => _EditorPageState();
}

class _EditorPageState extends State<EditorPage> {
  final V5mdBridgeController _bridge = V5mdBridgeController();
  final ImagePicker _imagePicker = ImagePicker();
  late final WebViewController _webViewController;

  bool _editable = true;
  String _theme = 'paper';

  static const _themes = ['paper', 'github', 'nord', 'tokyo-night', 'catppuccin'];

  @override
  void initState() {
    super.initState();
    _configureNativeHandlers();

    _webViewController = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..addJavaScriptChannel(
        'V5mdFlutter',
        onMessageReceived: (JavaScriptMessage message) {
          _bridge.handleRawMessage(message.message);
        },
      )
      ..loadFlutterAsset('assets/v5md/embed.html');

    _bridge.attach(_webViewController);
  }

  void _configureNativeHandlers() {
    _bridge.onHaptic = (style) {
      if (style == 'selection') {
        HapticFeedback.selectionClick();
      } else {
        HapticFeedback.lightImpact();
      }
    };

    _bridge.onPickImage = () async {
      final file = await _imagePicker.pickImage(source: ImageSource.gallery, imageQuality: 85);
      if (file == null) return null;
      final bytes = await file.readAsBytes();
      final ext = file.name.toLowerCase().endsWith('.png') ? 'png' : 'jpeg';
      final dataUrl = 'data:image/$ext;base64,${base64Encode(bytes)}';
      return V5mdPickedImage(url: dataUrl, alt: file.name);
    };

    _bridge.onOpenLink = (url) async {
      final uri = Uri.tryParse(url);
      if (uri != null && await canLaunchUrl(uri)) {
        await launchUrl(uri, mode: LaunchMode.inAppBrowserView);
      }
    };

    _bridge.onCopyRichText = (html, text) async {
      await Clipboard.setData(ClipboardData(text: text));
      return true;
    };

    _bridge.onExportFile = (payload) async {
      final bytes = base64Decode(payload.base64);
      final tempDir = await getTemporaryDirectory();
      final outFile = File('${tempDir.path}/${payload.fileName}');
      await outFile.writeAsBytes(bytes, flush: true);
      await Share.shareXFiles([XFile(outFile.path, mimeType: payload.mimeType)]);
    };
  }

  @override
  void dispose() {
    _bridge.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: _bridge,
      builder: (context, _) {
        final state = _bridge.selectionState;
        return Scaffold(
          appBar: AppBar(
            leadingWidth: 96,
            leading: Row(
              children: [
                IconButton(
                  tooltip: 'Undo',
                  onPressed: state.canUndo ? _bridge.undo : null,
                  icon: const Icon(Icons.undo),
                ),
                IconButton(
                  tooltip: 'Redo',
                  onPressed: state.canRedo ? _bridge.redo : null,
                  icon: const Icon(Icons.redo),
                ),
              ],
            ),
            actions: [
              IconButton(
                tooltip: 'Outline',
                onPressed: _bridge.toggleOutline,
                icon: const Icon(Icons.toc),
              ),
              IconButton(
                tooltip: 'Find',
                onPressed: _bridge.openFind,
                icon: const Icon(Icons.search),
              ),
              IconButton(
                tooltip: _editable ? 'Preview' : 'Edit',
                onPressed: () {
                  setState(() => _editable = !_editable);
                  _bridge.setEditable(_editable);
                },
                icon: Icon(_editable ? Icons.visibility_outlined : Icons.edit_outlined),
              ),
              PopupMenuButton<String>(
                tooltip: 'Theme',
                icon: const Icon(Icons.palette_outlined),
                onSelected: (theme) {
                  setState(() => _theme = theme);
                  _bridge.setTheme(theme);
                },
                itemBuilder: (_) => _themes
                    .map(
                      (theme) => CheckedPopupMenuItem(
                        value: theme,
                        checked: theme == _theme,
                        child: Text(theme),
                      ),
                    )
                    .toList(),
              ),
              PopupMenuButton<String>(
                tooltip: 'Export',
                icon: const Icon(Icons.ios_share),
                onSelected: (kind) => _bridge.exportFile(kind),
                itemBuilder: (_) => const [
                  PopupMenuItem(value: 'markdown', child: Text('Markdown')),
                  PopupMenuItem(value: 'html', child: Text('HTML')),
                  PopupMenuItem(value: 'pdf', child: Text('PDF')),
                ],
              ),
            ],
          ),
          body: Column(
            children: [
              Expanded(child: WebViewWidget(controller: _webViewController)),
              if (_editable) V5mdToolbar(controller: _bridge),
            ],
          ),
        );
      },
    );
  }
}
