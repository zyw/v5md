import 'package:flutter/material.dart';
import 'v5md_bridge.dart';

class V5mdToolbar extends StatefulWidget {
  const V5mdToolbar({super.key, required this.controller});

  final V5mdBridgeController controller;

  @override
  State<V5mdToolbar> createState() => _V5mdToolbarState();
}

class _V5mdToolbarState extends State<V5mdToolbar> {
  bool _forceFormatBar = false;

  @override
  void didUpdateWidget(covariant V5mdToolbar oldWidget) {
    super.didUpdateWidget(oldWidget);
    final state = widget.controller.selectionState;
    if (!state.inTable && !state.inImage && _forceFormatBar) {
      _forceFormatBar = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: widget.controller,
      builder: (context, _) {
        final state = widget.controller.selectionState;
        if (!state.inTable && !state.inImage && _forceFormatBar) {
          _forceFormatBar = false;
        }
        final showTableBar = state.inTable && !_forceFormatBar;
        final showImageBar = state.inImage && !state.inTable && !_forceFormatBar;

        return Material(
          elevation: 2,
          color: Theme.of(context).colorScheme.surface,
          child: SafeArea(
            top: false,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Divider(height: 1),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                  child: Row(
                    children: [
                      if (showTableBar)
                        ..._buildTableControls(context, state)
                      else if (showImageBar)
                        ..._buildImageControls(context)
                      else
                        ..._buildFormatControls(context, state),
                    ],
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  List<Widget> _buildFormatControls(BuildContext context, V5mdSelectionState state) {
    return [
      _iconButton(context, Icons.format_bold, 'Bold', state.formats.contains('bold'),
          () => widget.controller.execCommand('bold')),
      _iconButton(context, Icons.format_italic, 'Italic', state.formats.contains('italic'),
          () => widget.controller.execCommand('italic')),
      _iconButton(context, Icons.code, 'Inline code', state.formats.contains('inlineCode'),
          () => widget.controller.execCommand('inlineCode')),
      _divider(),
      _textButton(context, 'H1', 'Heading 1', state.headingLevel == 1,
          () => widget.controller.execCommand('heading1')),
      _textButton(context, 'H2', 'Heading 2', state.headingLevel == 2,
          () => widget.controller.execCommand('heading2')),
      _textButton(context, 'H3', 'Heading 3', state.headingLevel == 3,
          () => widget.controller.execCommand('heading3')),
      _divider(),
      _iconButton(context, Icons.format_list_bulleted, 'Bullet list',
          state.formats.contains('bulletList'), () => widget.controller.execCommand('bulletList')),
      _iconButton(context, Icons.format_list_numbered, 'Ordered list',
          state.formats.contains('orderedList'), () => widget.controller.execCommand('orderedList')),
      _iconButton(context, Icons.check_box_outlined, 'Task list',
          state.formats.contains('taskList'), () => widget.controller.execCommand('taskList')),
      _iconButton(context, Icons.format_quote, 'Quote', state.formats.contains('quote'),
          () => widget.controller.execCommand('quote')),
      _divider(),
      _iconButton(context, Icons.link, 'Link', state.formats.contains('link'),
          () => widget.controller.execCommand('link')),
      _iconButton(context, Icons.table_chart_outlined, 'Insert table', state.inTable,
          () => widget.controller.execCommand('table')),
      _iconButton(context, Icons.image_outlined, 'Insert image', state.inImage,
          () => widget.controller.execCommand('image')),
      _iconButton(context, Icons.data_object, 'Code block', state.formats.contains('code'),
          () => widget.controller.execCommand('code')),
    ];
  }

  List<Widget> _buildTableControls(BuildContext context, V5mdSelectionState state) {
    return [
      _iconButton(context, Icons.tune, 'Format toolbar', false, () {
        setState(() => _forceFormatBar = true);
      }),
      _divider(),
      _iconButton(context, Icons.add_box_outlined, 'Insert row below', false,
          () => widget.controller.runTableCommand('insertRowBelow')),
      _iconButton(context, Icons.indeterminate_check_box_outlined, 'Delete row', false,
          () => widget.controller.runTableCommand('deleteRow')),
      _textButton(context, '+Col', 'Insert column right', false,
          () => widget.controller.runTableCommand('insertColumnRight')),
      _textButton(context, '-Col', 'Delete column', false,
          () => widget.controller.runTableCommand('deleteColumn')),
      _divider(),
      _iconButton(context, Icons.format_align_left, 'Align left', state.tableAlign == 'left',
          () => widget.controller.runTableCommand('alignLeft')),
      _iconButton(context, Icons.format_align_center, 'Align center', state.tableAlign == 'center',
          () => widget.controller.runTableCommand('alignCenter')),
      _iconButton(context, Icons.format_align_right, 'Align right', state.tableAlign == 'right',
          () => widget.controller.runTableCommand('alignRight')),
      _iconButton(context, Icons.delete_outline, 'Delete table', false,
          () => widget.controller.runTableCommand('deleteTable')),
    ];
  }

  List<Widget> _buildImageControls(BuildContext context) {
    return [
      _iconButton(context, Icons.tune, 'Format toolbar', false, () {
        setState(() => _forceFormatBar = true);
      }),
      _divider(),
      _textButton(context, '50%', '50 percent width', false, () => widget.controller.resizeImage(50)),
      _textButton(context, '75%', '75 percent width', false, () => widget.controller.resizeImage(75)),
      _textButton(context, '100%', '100 percent width', false, () => widget.controller.resizeImage(100)),
    ];
  }

  Widget _iconButton(
    BuildContext context,
    IconData icon,
    String label,
    bool active,
    VoidCallback onPressed,
  ) {
    final scheme = Theme.of(context).colorScheme;
    return IconButton(
      onPressed: onPressed,
      tooltip: label,
      icon: Icon(icon, size: 20),
      style: IconButton.styleFrom(
        foregroundColor: active ? scheme.primary : scheme.onSurface,
        backgroundColor: active ? scheme.primary.withValues(alpha: 0.14) : Colors.transparent,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
        minimumSize: const Size(36, 36),
        padding: EdgeInsets.zero,
      ),
    );
  }

  Widget _textButton(
    BuildContext context,
    String text,
    String label,
    bool active,
    VoidCallback onPressed,
  ) {
    final scheme = Theme.of(context).colorScheme;
    return Semantics(
      label: label,
      button: true,
      child: TextButton(
        onPressed: onPressed,
        style: TextButton.styleFrom(
          foregroundColor: active ? scheme.primary : scheme.onSurface,
          backgroundColor: active ? scheme.primary.withValues(alpha: 0.14) : Colors.transparent,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
          minimumSize: const Size(40, 36),
          padding: const EdgeInsets.symmetric(horizontal: 10),
        ),
        child: Text(text, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
      ),
    );
  }

  Widget _divider() {
    return const SizedBox(
      height: 20,
      child: VerticalDivider(width: 12),
    );
  }
}
