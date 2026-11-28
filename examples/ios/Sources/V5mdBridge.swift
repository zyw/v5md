import Foundation
import UIKit
import WebKit

public struct V5mdSelectionState: Equatable {
  public var formats: Set<String> = []
  public var headingLevel: Int?
  public var inTable: Bool = false
  public var inImage: Bool = false
  public var tableAlign: String?
  public var canUndo: Bool = false
  public var canRedo: Bool = false
  public var editable: Bool = true
  public var sourceMode: Bool = false
  public var focused: Bool = false

  public init() {}

  init(dictionary: [String: Any]) {
    if let list = dictionary["formats"] as? [String] {
      self.formats = Set(list)
    }
    self.headingLevel = dictionary["headingLevel"] as? Int
    self.inTable = dictionary["inTable"] as? Bool ?? false
    self.inImage = dictionary["inImage"] as? Bool ?? false
    self.tableAlign = dictionary["tableAlign"] as? String
    self.canUndo = dictionary["canUndo"] as? Bool ?? false
    self.canRedo = dictionary["canRedo"] as? Bool ?? false
    self.editable = dictionary["editable"] as? Bool ?? true
    self.sourceMode = dictionary["sourceMode"] as? Bool ?? false
    self.focused = dictionary["focused"] as? Bool ?? false
  }
}

public struct V5mdExportRequest {
  public let fileName: String
  public let mimeType: String
  public let data: Data
}

@MainActor
public final class V5mdBridgeController: NSObject, ObservableObject {
  @Published public var selectionState = V5mdSelectionState()
  @Published public var markdown: String = ""
  @Published public var isDirty: Bool = false
  @Published public var isReady: Bool = false
  @Published public var keyboardHeight: CGFloat = 0

  public var initialMarkdown: String
  public var initialTheme: String = "paper"
  public var initialLocale: String = "zh-CN"

  public var onPickImage: ((@escaping (String?, String?) -> Void) -> Void)?
  public var onOpenLink: ((URL) -> Void)?
  public var onCopyRichText: ((_ html: String, _ text: String) -> Bool)?
  public var onExportFile: ((V5mdExportRequest) -> Void)?

  weak var webView: WKWebView?
  private var requestSeq = 0

  public init(initialMarkdown: String = "# v5md for iOS\n\n在移动设备上所见即所得地编写 Markdown。\n\n- 支持 **粗体**、*斜体*、`行内代码`\n- 支持表格、任务列表与图片缩放\n") {
    self.initialMarkdown = initialMarkdown
    self.markdown = initialMarkdown
    super.init()
  }

  public func execCommand(_ command: String, args: [Any]? = nil) {
    var params: [String: Any] = ["command": command]
    if let args {
      params["args"] = args
    }
    sendRequest(method: "editor.execCommand", params: params)
  }

  public func runTableCommand(_ command: String) {
    sendRequest(method: "editor.runTableCommand", params: ["command": command])
  }

  public func resizeImage(percent: Int) {
    sendRequest(method: "editor.resizeImage", params: ["percent": percent])
  }

  public func undo() {
    sendRequest(method: "editor.undo")
  }

  public func redo() {
    sendRequest(method: "editor.redo")
  }

  public func toggleOutline() {
    sendRequest(method: "editor.toggleOutline")
  }

  public func openFind() {
    sendRequest(method: "editor.openFind")
  }

  public func setTheme(_ theme: String) {
    sendRequest(method: "editor.setTheme", params: ["theme": theme])
  }

  public func setEditable(_ editable: Bool) {
    sendRequest(method: "editor.setEditable", params: ["editable": editable])
  }

  public func exportFile(kind: String, fileName: String = "v5md-note") {
    sendRequest(method: "editor.exportFile", params: ["kind": kind, "fileName": fileName])
  }

  public func focus() {
    sendRequest(method: "editor.focus")
  }

  public func blur() {
    sendRequest(method: "editor.blur")
  }

  public func sendRequest(method: String, params: [String: Any]? = nil) {
    requestSeq += 1
    var message: [String: Any] = [
      "v": 1,
      "kind": "request",
      "id": "ios-\(requestSeq)",
      "method": method
    ]
    if let params {
      message["params"] = params
    }
    postToWeb(message)
  }

  public func sendResponse(id: String, result: [String: Any]) {
    let message: [String: Any] = [
      "v": 1,
      "kind": "response",
      "id": id,
      "ok": true,
      "result": result
    ]
    postToWeb(message)
  }

  public func sendErrorResponse(id: String, error: String) {
    let message: [String: Any] = [
      "v": 1,
      "kind": "response",
      "id": id,
      "ok": false,
      "error": error
    ]
    postToWeb(message)
  }

  private func postToWeb(_ message: [String: Any]) {
    guard let webView,
          let data = try? JSONSerialization.data(withJSONObject: message),
          var json = String(data: data, encoding: .utf8)
    else { return }
    json = json
      .replacingOccurrences(of: "\u{2028}", with: "\\u2028")
      .replacingOccurrences(of: "\u{2029}", with: "\\u2029")
    webView.evaluateJavaScript("window.__v5mdBridgeReceive(\(json));")
  }

  func handleRawMessage(_ body: Any) {
    let dict: [String: Any]?
    if let map = body as? [String: Any] {
      dict = map
    } else if let text = body as? String,
              let data = text.data(using: .utf8),
              let parsed = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
      dict = parsed
    } else {
      dict = nil
    }
    guard let dict, let kind = dict["kind"] as? String else { return }

    switch kind {
    case "event":
      handleEvent(dict)
    case "request":
      handleNativeRequest(dict)
    default:
      break
    }
  }

  private func handleEvent(_ dict: [String: Any]) {
    guard let event = dict["event"] as? String else { return }
    let payload = dict["payload"] as? [String: Any] ?? [:]

    switch event {
    case "event.ready":
      isReady = true
      sendRequest(
        method: "editor.init",
        params: [
          "value": initialMarkdown,
          "theme": initialTheme,
          "locale": initialLocale,
          "layout": "mobile",
          "toolbar": false,
          "outline": false
        ]
      )
      if let stateDict = payload["selectionState"] as? [String: Any] {
        selectionState = V5mdSelectionState(dictionary: stateDict)
      }
    case "event.change":
      if let nextMarkdown = payload["markdown"] as? String {
        markdown = nextMarkdown
      }
      isDirty = payload["dirty"] as? Bool ?? true
    case "event.selectionState":
      selectionState = V5mdSelectionState(dictionary: payload)
    case "event.keyboardChange":
      if let height = payload["keyboardHeight"] as? Double {
        keyboardHeight = CGFloat(height)
      }
    case "event.haptic":
      let style = payload["style"] as? String ?? "light"
      if style == "selection" {
        UISelectionFeedbackGenerator().selectionChanged()
      } else {
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
      }
    default:
      break
    }
  }

  private func handleNativeRequest(_ dict: [String: Any]) {
    guard let id = dict["id"] as? String,
          let method = dict["method"] as? String
    else { return }
    let params = dict["params"] as? [String: Any] ?? [:]

    switch method {
    case "native.pickImage":
      if let onPickImage {
        onPickImage { [weak self] url, alt in
          guard let self else { return }
          if let url, !url.isEmpty {
            self.sendResponse(id: id, result: ["url": url, "alt": alt ?? "image"])
          } else {
            self.sendErrorResponse(id: id, error: "Cancelled")
          }
        }
      } else {
        sendErrorResponse(id: id, error: "Image picker not configured")
      }
    case "native.openLink":
      if let rawUrl = params["url"] as? String, let url = URL(string: rawUrl) {
        onOpenLink?(url)
      }
      sendResponse(id: id, result: ["ok": true])
    case "native.copy":
      let html = params["html"] as? String ?? ""
      let text = params["text"] as? String ?? ""
      let copied = onCopyRichText?(html, text) ?? false
      sendResponse(id: id, result: ["copied": copied])
    case "native.exportFile":
      let fileName = params["fileName"] as? String ?? "v5md-note.txt"
      let mimeType = params["mimeType"] as? String ?? "application/octet-stream"
      let base64 = params["base64"] as? String ?? ""
      if let data = Data(base64Encoded: base64) {
        onExportFile?(V5mdExportRequest(fileName: fileName, mimeType: mimeType, data: data))
        sendResponse(id: id, result: ["ok": true])
      } else {
        sendErrorResponse(id: id, error: "Invalid base64 payload")
      }
    default:
      sendErrorResponse(id: id, error: "Unsupported method: \(method)")
    }
  }
}

final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
  private weak var controller: V5mdBridgeController?

  init(controller: V5mdBridgeController) {
    self.controller = controller
    super.init()
  }

  func userContentController(
    _ userContentController: WKUserContentController,
    didReceive message: WKScriptMessage
  ) {
    let body = message.body
    Task { @MainActor [weak self] in
      self?.controller?.handleRawMessage(body)
    }
  }
}
