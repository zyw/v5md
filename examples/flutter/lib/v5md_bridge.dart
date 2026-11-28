import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:webview_flutter/webview_flutter.dart';

class V5mdSelectionState {
  const V5mdSelectionState({
    this.formats = const {},
    this.headingLevel,
    this.inTable = false,
    this.inImage = false,
    this.tableAlign,
    this.canUndo = false,
    this.canRedo = false,
    this.editable = true,
    this.sourceMode = false,
    this.focused = false,
  });

  final Set<String> formats;
  final int? headingLevel;
  final bool inTable;
  final bool inImage;
  final String? tableAlign;
  final bool canUndo;
  final bool canRedo;
  final bool editable;
  final bool sourceMode;
  final bool focused;

  factory V5mdSelectionState.fromJson(Map<String, dynamic> json) {
    final rawFormats = json['formats'];
    final formats = rawFormats is List
        ? rawFormats.map((item) => item.toString()).toSet()
        : <String>{};
    return V5mdSelectionState(
      formats: formats,
      headingLevel: json['headingLevel'] is int ? json['headingLevel'] as int : null,
      inTable: json['inTable'] == true,
      inImage: json['inImage'] == true,
      tableAlign: json['tableAlign'] as String?,
      canUndo: json['canUndo'] == true,
      canRedo: json['canRedo'] == true,
      editable: json['editable'] != false,
      sourceMode: json['sourceMode'] == true,
      focused: json['focused'] == true,
    );
  }
}

class V5mdExportPayload {
  const V5mdExportPayload({
    required this.fileName,
    required this.mimeType,
    required this.base64,
  });

  final String fileName;
  final String mimeType;
  final String base64;
}

class V5mdPickedImage {
  const V5mdPickedImage({required this.url, this.alt});

  final String url;
  final String? alt;
}

class V5mdBridgeController extends ChangeNotifier {
  V5mdBridgeController({
    this.initialMarkdown = _defaultMarkdown,
    this.initialTheme = 'paper',
    this.initialLocale = 'zh-CN',
  });

  static const _defaultMarkdown =
      '# v5md for Flutter\n\n在移动设备上所见即所得地编写 Markdown。\n\n- 支持 **粗体**、*斜体*、`行内代码`\n- 支持表格、任务列表与图片缩放\n';

  final String initialMarkdown;
  final String initialTheme;
  final String initialLocale;

  WebViewController? _webViewController;
  int _requestSeq = 0;

  V5mdSelectionState selectionState = const V5mdSelectionState();
  String markdown = '';
  bool isDirty = false;
  bool isReady = false;
  double keyboardHeight = 0;

  Future<V5mdPickedImage?> Function()? onPickImage;
  Future<void> Function(String url)? onOpenLink;
  Future<bool> Function(String html, String text)? onCopyRichText;
  Future<void> Function(V5mdExportPayload payload)? onExportFile;
  void Function(String style)? onHaptic;

  void attach(WebViewController controller) {
    _webViewController = controller;
  }

  void handleRawMessage(String raw) {
    dynamic decoded;
    try {
      decoded = jsonDecode(raw);
    } catch (_) {
      return;
    }
    if (decoded is! Map<String, dynamic>) return;
    final kind = decoded['kind'];
    if (kind == 'event') {
      _handleEvent(decoded);
    } else if (kind == 'request') {
      unawaited(_handleNativeRequest(decoded));
    }
  }

  void execCommand(String command, [List<dynamic>? args]) {
    sendRequest('editor.execCommand', {
      'command': command,
      if (args != null) 'args': args,
    });
  }

  void runTableCommand(String command) {
    sendRequest('editor.runTableCommand', {'command': command});
  }

  void resizeImage(int percent) {
    sendRequest('editor.resizeImage', {'percent': percent});
  }

  void undo() => sendRequest('editor.undo');
  void redo() => sendRequest('editor.redo');
  void toggleOutline() => sendRequest('editor.toggleOutline');
  void openFind() => sendRequest('editor.openFind');
  void setTheme(String theme) => sendRequest('editor.setTheme', {'theme': theme});
  void setEditable(bool editable) => sendRequest('editor.setEditable', {'editable': editable});

  void exportFile(String kind, {String fileName = 'v5md-note'}) {
    sendRequest('editor.exportFile', {'kind': kind, 'fileName': fileName});
  }

  void sendRequest(String method, [Map<String, dynamic>? params]) {
    _requestSeq += 1;
    _postToWeb({
      'v': 1,
      'kind': 'request',
      'id': 'flutter-$_requestSeq',
      'method': method,
      if (params != null) 'params': params,
    });
  }

  void sendResponse(String id, Map<String, dynamic> result) {
    _postToWeb({
      'v': 1,
      'kind': 'response',
      'id': id,
      'ok': true,
      'result': result,
    });
  }

  void sendErrorResponse(String id, String error) {
    _postToWeb({
      'v': 1,
      'kind': 'response',
      'id': id,
      'ok': false,
      'error': error,
    });
  }

  void _postToWeb(Map<String, dynamic> message) {
    final controller = _webViewController;
    if (controller == null) return;
    final json = jsonEncode(message)
        .replaceAll('\u2028', r'\u2028')
        .replaceAll('\u2029', r'\u2029');
    unawaited(controller.runJavaScript('window.__v5mdBridgeReceive($json);'));
  }

  void _handleEvent(Map<String, dynamic> message) {
    final event = message['event'];
    final payload = message['payload'] is Map<String, dynamic>
        ? message['payload'] as Map<String, dynamic>
        : <String, dynamic>{};

    switch (event) {
      case 'event.ready':
        isReady = true;
        sendRequest('editor.init', {
          'value': initialMarkdown,
          'theme': initialTheme,
          'locale': initialLocale,
          'layout': 'mobile',
          'toolbar': false,
          'outline': false,
        });
        if (payload['selectionState'] is Map<String, dynamic>) {
          selectionState = V5mdSelectionState.fromJson(
            payload['selectionState'] as Map<String, dynamic>,
          );
        }
        notifyListeners();
      case 'event.change':
        if (payload['markdown'] is String) {
          markdown = payload['markdown'] as String;
        }
        isDirty = payload['dirty'] != false;
        notifyListeners();
      case 'event.selectionState':
        selectionState = V5mdSelectionState.fromJson(payload);
        notifyListeners();
      case 'event.keyboardChange':
        final rawHeight = payload['keyboardHeight'];
        if (rawHeight is num) {
          keyboardHeight = rawHeight.toDouble();
          notifyListeners();
        }
      case 'event.haptic':
        onHaptic?.call(payload['style'] as String? ?? 'light');
    }
  }

  Future<void> _handleNativeRequest(Map<String, dynamic> message) async {
    final id = message['id'] as String?;
    final method = message['method'] as String?;
    if (id == null || method == null) return;
    final params = message['params'] is Map<String, dynamic>
        ? message['params'] as Map<String, dynamic>
        : <String, dynamic>{};

    switch (method) {
      case 'native.pickImage':
        final picked = await onPickImage?.call();
        if (picked != null && picked.url.isNotEmpty) {
          sendResponse(id, {'url': picked.url, 'alt': picked.alt ?? 'image'});
        } else {
          sendErrorResponse(id, 'Cancelled');
        }
      case 'native.openLink':
        final url = params['url'] as String?;
        if (url != null && url.isNotEmpty) {
          await onOpenLink?.call(url);
        }
        sendResponse(id, {'ok': true});
      case 'native.copy':
        final html = params['html'] as String? ?? '';
        final text = params['text'] as String? ?? '';
        final copied = await onCopyRichText?.call(html, text) ?? false;
        sendResponse(id, {'copied': copied});
      case 'native.exportFile':
        await onExportFile?.call(
          V5mdExportPayload(
            fileName: params['fileName'] as String? ?? 'v5md-note.txt',
            mimeType: params['mimeType'] as String? ?? 'application/octet-stream',
            base64: params['base64'] as String? ?? '',
          ),
        );
        sendResponse(id, {'ok': true});
      default:
        sendErrorResponse(id, 'Unsupported method: $method');
    }
  }
}
