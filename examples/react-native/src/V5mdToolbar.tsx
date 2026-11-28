import React, { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import type { SelectionToolbarState } from './v5mdBridge'

interface V5mdToolbarProps {
  state: SelectionToolbarState
  onExecCommand: (command: string) => void
  onTableCommand: (command: string) => void
  onResizeImage: (percent: 50 | 75 | 100) => void
}

interface ToolbarItem {
  key: string
  label: string
  accessibilityLabel: string
  active?: boolean
  onPress: () => void
}

export function V5mdToolbar({ state, onExecCommand, onTableCommand, onResizeImage }: V5mdToolbarProps) {
  const [forceFormatBar, setForceFormatBar] = useState(false)

  useEffect(() => {
    if (!state.inTable && !state.inImage) {
      setForceFormatBar(false)
    }
  }, [state.inTable, state.inImage])

  const showTableBar = state.inTable && !forceFormatBar
  const showImageBar = state.inImage && !state.inTable && !forceFormatBar

  const items: ToolbarItem[] = showTableBar
    ? [
        {
          key: 'back-format',
          label: 'Aa',
          accessibilityLabel: 'Format toolbar',
          onPress: () => setForceFormatBar(true),
        },
        {
          key: 'row-below',
          label: '+Row',
          accessibilityLabel: 'Insert row below',
          onPress: () => onTableCommand('insertRowBelow'),
        },
        {
          key: 'del-row',
          label: '-Row',
          accessibilityLabel: 'Delete row',
          onPress: () => onTableCommand('deleteRow'),
        },
        {
          key: 'col-right',
          label: '+Col',
          accessibilityLabel: 'Insert column right',
          onPress: () => onTableCommand('insertColumnRight'),
        },
        {
          key: 'del-col',
          label: '-Col',
          accessibilityLabel: 'Delete column',
          onPress: () => onTableCommand('deleteColumn'),
        },
        {
          key: 'align-left',
          label: 'Left',
          accessibilityLabel: 'Align left',
          active: state.tableAlign === 'left',
          onPress: () => onTableCommand('alignLeft'),
        },
        {
          key: 'align-center',
          label: 'Center',
          accessibilityLabel: 'Align center',
          active: state.tableAlign === 'center',
          onPress: () => onTableCommand('alignCenter'),
        },
        {
          key: 'align-right',
          label: 'Right',
          accessibilityLabel: 'Align right',
          active: state.tableAlign === 'right',
          onPress: () => onTableCommand('alignRight'),
        },
        {
          key: 'del-table',
          label: 'Del',
          accessibilityLabel: 'Delete table',
          onPress: () => onTableCommand('deleteTable'),
        },
      ]
    : showImageBar
      ? [
          {
            key: 'back-format',
            label: 'Aa',
            accessibilityLabel: 'Format toolbar',
            onPress: () => setForceFormatBar(true),
          },
          {
            key: 'img-50',
            label: '50%',
            accessibilityLabel: '50 percent width',
            onPress: () => onResizeImage(50),
          },
          {
            key: 'img-75',
            label: '75%',
            accessibilityLabel: '75 percent width',
            onPress: () => onResizeImage(75),
          },
          {
            key: 'img-100',
            label: '100%',
            accessibilityLabel: '100 percent width',
            onPress: () => onResizeImage(100),
          },
        ]
      : [
          {
            key: 'bold',
            label: 'B',
            accessibilityLabel: 'Bold',
            active: state.formats.includes('bold'),
            onPress: () => onExecCommand('bold'),
          },
          {
            key: 'italic',
            label: 'I',
            accessibilityLabel: 'Italic',
            active: state.formats.includes('italic'),
            onPress: () => onExecCommand('italic'),
          },
          {
            key: 'inlineCode',
            label: '</>',
            accessibilityLabel: 'Inline code',
            active: state.formats.includes('inlineCode'),
            onPress: () => onExecCommand('inlineCode'),
          },
          {
            key: 'h1',
            label: 'H1',
            accessibilityLabel: 'Heading 1',
            active: state.headingLevel === 1,
            onPress: () => onExecCommand('heading1'),
          },
          {
            key: 'h2',
            label: 'H2',
            accessibilityLabel: 'Heading 2',
            active: state.headingLevel === 2,
            onPress: () => onExecCommand('heading2'),
          },
          {
            key: 'h3',
            label: 'H3',
            accessibilityLabel: 'Heading 3',
            active: state.headingLevel === 3,
            onPress: () => onExecCommand('heading3'),
          },
          {
            key: 'bulletList',
            label: '•',
            accessibilityLabel: 'Bullet list',
            active: state.formats.includes('bulletList'),
            onPress: () => onExecCommand('bulletList'),
          },
          {
            key: 'orderedList',
            label: '1.',
            accessibilityLabel: 'Ordered list',
            active: state.formats.includes('orderedList'),
            onPress: () => onExecCommand('orderedList'),
          },
          {
            key: 'taskList',
            label: '☑',
            accessibilityLabel: 'Task list',
            active: state.formats.includes('taskList'),
            onPress: () => onExecCommand('taskList'),
          },
          {
            key: 'quote',
            label: '❝',
            accessibilityLabel: 'Quote',
            active: state.formats.includes('quote'),
            onPress: () => onExecCommand('quote'),
          },
          {
            key: 'link',
            label: 'Link',
            accessibilityLabel: 'Link',
            active: state.formats.includes('link'),
            onPress: () => onExecCommand('link'),
          },
          {
            key: 'table',
            label: 'Tbl',
            accessibilityLabel: 'Insert table',
            active: state.inTable,
            onPress: () => onExecCommand('table'),
          },
          {
            key: 'image',
            label: 'Img',
            accessibilityLabel: 'Insert image',
            active: state.inImage,
            onPress: () => onExecCommand('image'),
          },
          {
            key: 'code',
            label: '{}',
            accessibilityLabel: 'Code block',
            active: state.formats.includes('code'),
            onPress: () => onExecCommand('code'),
          },
        ]

  return (
    <View style={styles.container}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {items.map((item) => (
          <Pressable
            key={item.key}
            onPress={item.onPress}
            accessibilityRole="button"
            accessibilityLabel={item.accessibilityLabel}
            accessibilityState={{ selected: Boolean(item.active) }}
            style={({ pressed }) => [
              styles.button,
              item.active && styles.buttonActive,
              pressed && styles.buttonPressed,
            ]}
          >
            <Text style={[styles.buttonText, item.active && styles.buttonTextActive]}>{item.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#d4d4d8',
    backgroundColor: '#fafafa',
  },
  scrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  button: {
    minWidth: 36,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonActive: {
    backgroundColor: 'rgba(79, 70, 229, 0.14)',
  },
  buttonPressed: {
    opacity: 0.7,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#18181b',
  },
  buttonTextActive: {
    color: '#4f46e5',
  },
})
