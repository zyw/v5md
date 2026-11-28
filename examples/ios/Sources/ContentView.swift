import PhotosUI
import SafariServices
import SwiftUI
import UIKit
import UniformTypeIdentifiers

public struct ContentView: View {
  @StateObject private var controller = V5mdBridgeController()
  @State private var currentTheme = "paper"
  @State private var editable = true
  @State private var showImagePicker = false
  @State private var pendingImageCallback: ((String?, String?) -> Void)?
  @State private var safariURL: URL?
  @State private var shareFileURL: URL?

  private let themes = ["paper", "github", "nord", "tokyo-night", "catppuccin"]

  public init() {}

  public var body: some View {
    NavigationStack {
      VStack(spacing: 0) {
        V5mdWebView(controller: controller)
          .frame(maxWidth: .infinity, maxHeight: .infinity)

        if editable {
          V5mdToolbarView(controller: controller)
        }
      }
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItemGroup(placement: .topBarLeading) {
          Button {
            controller.undo()
          } label: {
            Image(systemName: "arrow.uturn.backward")
          }
          .disabled(!controller.selectionState.canUndo)
          .accessibilityLabel("Undo")

          Button {
            controller.redo()
          } label: {
            Image(systemName: "arrow.uturn.forward")
          }
          .disabled(!controller.selectionState.canRedo)
          .accessibilityLabel("Redo")
        }

        ToolbarItemGroup(placement: .topBarTrailing) {
          Button {
            controller.toggleOutline()
          } label: {
            Image(systemName: "list.bullet.indent")
          }
          .accessibilityLabel("Outline")

          Button {
            controller.openFind()
          } label: {
            Image(systemName: "magnifyingglass")
          }
          .accessibilityLabel("Find")

          Button {
            editable.toggle()
            controller.setEditable(editable)
          } label: {
            Image(systemName: editable ? "eye" : "pencil")
          }
          .accessibilityLabel(editable ? "Preview" : "Edit")

          Menu {
            ForEach(themes, id: \.self) { theme in
              Button {
                currentTheme = theme
                controller.setTheme(theme)
              } label: {
                if currentTheme == theme {
                  Label(theme, systemImage: "checkmark")
                } else {
                  Text(theme)
                }
              }
            }
          } label: {
            Image(systemName: "paintpalette")
          }
          .accessibilityLabel("Theme")

          Menu {
            Button("Markdown") { controller.exportFile(kind: "markdown") }
            Button("HTML") { controller.exportFile(kind: "html") }
            Button("PDF") { controller.exportFile(kind: "pdf") }
          } label: {
            Image(systemName: "square.and.arrow.up")
          }
          .accessibilityLabel("Export")
        }
      }
      .onAppear {
        configureBridgeHandlers()
      }
      .sheet(isPresented: $showImagePicker) {
        PhotoPickerSheet { dataURL in
          pendingImageCallback?(dataURL, "photo")
          pendingImageCallback = nil
        }
      }
      .sheet(item: $safariURL) { url in
        SafariSheet(url: url)
      }
      .sheet(item: $shareFileURL) { fileURL in
        ShareSheet(items: [fileURL])
      }
    }
  }

  private func configureBridgeHandlers() {
    controller.onPickImage = { completion in
      pendingImageCallback = completion
      showImagePicker = true
    }
    controller.onOpenLink = { url in
      safariURL = url
    }
    controller.onCopyRichText = { html, text in
      var item: [String: Any] = [UTType.utf8PlainText.identifier: text]
      if !html.isEmpty, let htmlData = html.data(using: .utf8) {
        item[UTType.html.identifier] = htmlData
      }
      UIPasteboard.general.items = [item]
      return true
    }
    controller.onExportFile = { request in
      let tempURL = FileManager.default.temporaryDirectory.appendingPathComponent(request.fileName)
      try? request.data.write(to: tempURL, options: .atomic)
      shareFileURL = tempURL
    }
  }
}

extension URL: @retroactive Identifiable {
  public var id: String { absoluteString }
}

private struct PhotoPickerSheet: UIViewControllerRepresentable {
  let onPicked: (String?) -> Void

  func makeUIViewController(context: Context) -> PHPickerViewController {
    var config = PHPickerConfiguration(photoLibrary: .shared())
    config.filter = .images
    config.selectionLimit = 1
    let picker = PHPickerViewController(configuration: config)
    picker.delegate = context.coordinator
    return picker
  }

  func updateUIViewController(_ uiViewController: PHPickerViewController, context: Context) {}

  func makeCoordinator() -> Coordinator {
    Coordinator(onPicked: onPicked)
  }

  final class Coordinator: NSObject, PHPickerViewControllerDelegate {
    let onPicked: (String?) -> Void

    init(onPicked: @escaping (String?) -> Void) {
      self.onPicked = onPicked
    }

    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
      picker.dismiss(animated: true)
      guard let provider = results.first?.itemProvider,
            provider.canLoadObject(ofClass: UIImage.self)
      else {
        onPicked(nil)
        return
      }
      provider.loadObject(ofClass: UIImage.self) { object, _ in
        let dataURL: String?
        if let image = object as? UIImage,
           let jpeg = image.jpegData(compressionQuality: 0.85) {
          dataURL = "data:image/jpeg;base64,\(jpeg.base64EncodedString())"
        } else {
          dataURL = nil
        }
        DispatchQueue.main.async {
          self.onPicked(dataURL)
        }
      }
    }
  }
}

private struct SafariSheet: UIViewControllerRepresentable {
  let url: URL

  func makeUIViewController(context: Context) -> SFSafariViewController {
    SFSafariViewController(url: url)
  }

  func updateUIViewController(_ uiViewController: SFSafariViewController, context: Context) {}
}

private struct ShareSheet: UIViewControllerRepresentable {
  let items: [Any]

  func makeUIViewController(context: Context) -> UIActivityViewController {
    UIActivityViewController(activityItems: items, applicationActivities: nil)
  }

  func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}
