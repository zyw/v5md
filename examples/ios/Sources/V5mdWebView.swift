import SwiftUI
import WebKit

public struct V5mdWebView: UIViewRepresentable {
  @ObservedObject public var controller: V5mdBridgeController
  public var embedURL: URL?

  public init(controller: V5mdBridgeController, embedURL: URL? = nil) {
    self.controller = controller
    self.embedURL = embedURL
  }

  public func makeUIView(context: Context) -> WKWebView {
    let userContentController = WKUserContentController()
    userContentController.add(WeakScriptMessageHandler(controller: controller), name: "v5md")

    let config = WKWebViewConfiguration()
    config.userContentController = userContentController
    config.allowsInlineMediaPlayback = true

    let webView = WKWebView(frame: .zero, configuration: config)
    webView.isOpaque = false
    webView.backgroundColor = .clear
    webView.scrollView.keyboardDismissMode = .interactive
    if #available(iOS 16.4, *) {
      webView.isInspectable = true
    }

    controller.webView = webView

    if let url = embedURL ?? Bundle.main.url(
      forResource: "embed",
      withExtension: "html",
      subdirectory: "v5md"
    ) {
      webView.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
    }

    return webView
  }

  public func updateUIView(_ uiView: WKWebView, context: Context) {
    controller.webView = uiView
  }
}
