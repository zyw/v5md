import {
  Editor,
  type ContentPadding,
  type EditorOptions,
  type FindRequest,
  type LocaleCode,
  type ThemeId,
} from '@v5md/view'
import { defineComponent, h, onBeforeUnmount, onMounted, ref, watch, type PropType } from 'vue'

export const V5Editor = defineComponent({
  name: 'V5Editor',
  props: {
    modelValue: { type: String, default: '' },
    placeholder: { type: String, default: undefined },
    locale: { type: String as PropType<LocaleCode | string>, default: undefined },
    theme: { type: String as PropType<ThemeId | string>, default: undefined },
    contentPadding: {
      type: [Number, String, Object] as PropType<ContentPadding>,
      default: undefined,
    },
    onUploadImage: {
      type: Function as PropType<EditorOptions['onUploadImage']>,
      default: undefined,
    },
    onPickImage: {
      type: Function as PropType<EditorOptions['onPickImage']>,
      default: undefined,
    },
    onReady: {
      type: Function as PropType<(editor: Editor) => void>,
      default: undefined,
    },
    onFindRequest: {
      type: Function as PropType<(request: FindRequest) => void>,
      default: undefined,
    },
    resolveAssetUrl: {
      type: Function as PropType<EditorOptions['resolveAssetUrl']>,
      default: undefined,
    },
    editable: { type: Boolean, default: true },
    plugins: {
      type: Array as PropType<EditorOptions['plugins']>,
      default: undefined,
    },
  },
  emits: ['update:modelValue'],
  setup(props, { emit, attrs }) {
    const host = ref<HTMLElement | null>(null)
    let editor: Editor | null = null

    onMounted(() => {
      if (!host.value) return
      editor = new Editor({
        element: host.value,
        value: props.modelValue,
        placeholder: props.placeholder,
        locale: props.locale,
        theme: props.theme,
        contentPadding: props.contentPadding,
        onUploadImage: props.onUploadImage ? (file) => props.onUploadImage!(file) : undefined,
        onPickImage: () => {
          const pick = props.onPickImage
          return pick ? pick() : false
        },
        onFindRequest: (request) => {
          const find = props.onFindRequest
          if (find) find(request)
          else editor?.openFind()
        },
        resolveAssetUrl: props.resolveAssetUrl ? (url, kind) => props.resolveAssetUrl?.(url, kind) : undefined,
        editable: props.editable,
        plugins: props.plugins,
        onChange(markdown) {
          emit('update:modelValue', markdown)
        },
      })
      props.onReady?.(editor)
    })

    watch(
      () => props.modelValue,
      (value) => {
        if (editor && value !== editor.getMarkdown()) editor.setMarkdown(value)
      },
    )

    watch(
      () => props.editable,
      (editable) => editor?.setEditable(editable),
    )

    watch(
      () => props.placeholder,
      (placeholder) => {
        if (placeholder !== undefined) editor?.setPlaceholder(placeholder)
      },
    )

    watch(
      () => props.locale,
      (locale) => {
        if (locale !== undefined) editor?.setLocale(locale)
      },
    )

    watch(
      () => props.theme,
      (theme) => {
        if (theme !== undefined) editor?.setTheme(theme)
      },
    )

    watch(
      () => props.contentPadding,
      (padding) => {
        editor?.setContentPadding(padding)
      },
      { deep: true },
    )

    onBeforeUnmount(() => {
      editor?.destroy()
      editor = null
    })

    return () => h('div', { ...attrs, ref: host, class: ['v5md-host', attrs.class] })
  },
})
