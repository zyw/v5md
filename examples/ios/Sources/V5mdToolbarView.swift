import SwiftUI

public struct V5mdToolbarView: View {
  @ObservedObject public var controller: V5mdBridgeController
  @State private var forceFormatBar = false

  public init(controller: V5mdBridgeController) {
    self.controller = controller
  }

  private var state: V5mdSelectionState { controller.selectionState }
  private var showTableBar: Bool { state.inTable && !forceFormatBar }
  private var showImageBar: Bool { state.inImage && !state.inTable && !forceFormatBar }

  public var body: some View {
    ScrollView(.horizontal, showsIndicators: false) {
      HStack(spacing: 6) {
        if showTableBar {
          tableControls
        } else if showImageBar {
          imageControls
        } else {
          formatControls
        }
      }
      .padding(.horizontal, 12)
      .padding(.vertical, 8)
    }
    .background(.ultraThinMaterial)
    .overlay(alignment: .top) {
      Divider()
    }
    .onChange(of: state.inTable) { inTable in
      if !inTable { forceFormatBar = false }
    }
    .onChange(of: state.inImage) { inImage in
      if !inImage { forceFormatBar = false }
    }
  }

  @ViewBuilder
  private var formatControls: some View {
    toolbarIconButton(systemName: "bold", label: "Bold", active: state.formats.contains("bold")) {
      controller.execCommand("bold")
    }
    toolbarIconButton(systemName: "italic", label: "Italic", active: state.formats.contains("italic")) {
      controller.execCommand("italic")
    }
    toolbarIconButton(
      systemName: "chevron.left.forwardslash.chevron.right",
      label: "Inline code",
      active: state.formats.contains("inlineCode")
    ) {
      controller.execCommand("inlineCode")
    }

    Divider().frame(height: 20)

    toolbarTextButton("H1", label: "Heading 1", active: state.headingLevel == 1) {
      controller.execCommand("heading1")
    }
    toolbarTextButton("H2", label: "Heading 2", active: state.headingLevel == 2) {
      controller.execCommand("heading2")
    }
    toolbarTextButton("H3", label: "Heading 3", active: state.headingLevel == 3) {
      controller.execCommand("heading3")
    }

    Divider().frame(height: 20)

    toolbarIconButton(systemName: "list.bullet", label: "Bullet list", active: state.formats.contains("bulletList")) {
      controller.execCommand("bulletList")
    }
    toolbarIconButton(systemName: "list.number", label: "Ordered list", active: state.formats.contains("orderedList")) {
      controller.execCommand("orderedList")
    }
    toolbarIconButton(systemName: "checklist", label: "Task list", active: state.formats.contains("taskList")) {
      controller.execCommand("taskList")
    }
    toolbarIconButton(systemName: "text.quote", label: "Quote", active: state.formats.contains("quote")) {
      controller.execCommand("quote")
    }

    Divider().frame(height: 20)

    toolbarIconButton(systemName: "link", label: "Link", active: state.formats.contains("link")) {
      controller.execCommand("link")
    }
    toolbarIconButton(systemName: "tablecells", label: "Insert table", active: state.inTable) {
      controller.execCommand("table")
    }
    toolbarIconButton(systemName: "photo", label: "Insert image", active: state.inImage) {
      controller.execCommand("image")
    }
    toolbarIconButton(systemName: "curlybraces", label: "Code block", active: state.formats.contains("code")) {
      controller.execCommand("code")
    }
  }

  @ViewBuilder
  private var tableControls: some View {
    toolbarIconButton(systemName: "slider.horizontal.3", label: "Format toolbar", active: false) {
      forceFormatBar = true
    }
    Divider().frame(height: 20)
    toolbarIconButton(systemName: "plus.rectangle.on.rectangle", label: "Insert row below", active: false) {
      controller.runTableCommand("insertRowBelow")
    }
    toolbarIconButton(systemName: "minus.rectangle", label: "Delete row", active: false) {
      controller.runTableCommand("deleteRow")
    }
    toolbarIconButton(systemName: "rectangle.badge.plus", label: "Insert column right", active: false) {
      controller.runTableCommand("insertColumnRight")
    }
    toolbarIconButton(systemName: "rectangle.badge.minus", label: "Delete column", active: false) {
      controller.runTableCommand("deleteColumn")
    }
    Divider().frame(height: 20)
    toolbarIconButton(systemName: "text.alignleft", label: "Align left", active: state.tableAlign == "left") {
      controller.runTableCommand("alignLeft")
    }
    toolbarIconButton(systemName: "text.aligncenter", label: "Align center", active: state.tableAlign == "center") {
      controller.runTableCommand("alignCenter")
    }
    toolbarIconButton(systemName: "text.alignright", label: "Align right", active: state.tableAlign == "right") {
      controller.runTableCommand("alignRight")
    }
    toolbarIconButton(systemName: "trash", label: "Delete table", active: false) {
      controller.runTableCommand("deleteTable")
    }
  }

  @ViewBuilder
  private var imageControls: some View {
    toolbarIconButton(systemName: "slider.horizontal.3", label: "Format toolbar", active: false) {
      forceFormatBar = true
    }
    Divider().frame(height: 20)
    toolbarTextButton("50%", label: "50 percent width", active: false) {
      controller.resizeImage(percent: 50)
    }
    toolbarTextButton("75%", label: "75 percent width", active: false) {
      controller.resizeImage(percent: 75)
    }
    toolbarTextButton("100%", label: "100 percent width", active: false) {
      controller.resizeImage(percent: 100)
    }
  }

  private func toolbarIconButton(
    systemName: String,
    label: String,
    active: Bool,
    action: @escaping () -> Void
  ) -> some View {
    Button(action: action) {
      Image(systemName: systemName)
        .font(.system(size: 15, weight: .medium))
        .frame(width: 34, height: 32)
        .foregroundStyle(active ? Color.accentColor : Color.primary)
        .background(
          RoundedRectangle(cornerRadius: 8, style: .continuous)
            .fill(active ? Color.accentColor.opacity(0.14) : Color.clear)
        )
    }
    .buttonStyle(.plain)
    .disabled(!state.editable)
    .accessibilityLabel(label)
  }

  private func toolbarTextButton(
    _ title: String,
    label: String,
    active: Bool,
    action: @escaping () -> Void
  ) -> some View {
    Button(action: action) {
      Text(title)
        .font(.system(size: 13, weight: .semibold))
        .padding(.horizontal, 10)
        .frame(height: 32)
        .foregroundStyle(active ? Color.accentColor : Color.primary)
        .background(
          RoundedRectangle(cornerRadius: 8, style: .continuous)
            .fill(active ? Color.accentColor.opacity(0.14) : Color.clear)
        )
    }
    .buttonStyle(.plain)
    .disabled(!state.editable)
    .accessibilityLabel(label)
  }
}
