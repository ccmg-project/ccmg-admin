import React from 'react';
import type { TextAnnotation } from '../QuestionList/AnnotatedText';

type AnnotatedSegment = {
  text: string;
  isAnnotated: boolean;
  dictionaryId: string;
  startIndex: number;
  endIndex: number;
};

export type AnnotationClickPayload = {
  term: string;
  definition: string;
  dictionaryId: string;
  startIndex: number;
  endIndex: number;
  rect: DOMRect;
};

type SelectionOffsets = {
  startIndex: number;
  endIndex: number;
};

type AnnotatedContentEditorProps = {
  value?: string;
  annotations?: TextAnnotation[];
  dictionaryDefinitions?: Record<string, string>;
  placeholder?: string;
  isInvalid?: boolean;
  minHeight?: number | string;
  onChange: (value: string) => void;
  onSelect?: React.EventHandler<React.SyntheticEvent<HTMLDivElement>>;
  className?: string;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  onAnnotationClick?: (payload: AnnotationClickPayload) => void;
  dataOptionIndex?: number | string | null;
  onLiveTextChange?: (value: string) => void;
};

// Chuẩn hóa text của contentEditable để dữ liệu lưu không bị lệch ký tự xuống dòng hoặc NBSP.
export const normalizeEditorText = (value: unknown): string =>
  String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00A0/g, ' ');

const isValidAnnotationRange = (startIndex: number, endIndex: number, textLength: number): boolean => {
  // Range hợp lệ giúp tránh dựng HTML highlight sai vị trí hoặc vượt giới hạn text.
  if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex)) return false;
  if (startIndex < 0 || endIndex <= startIndex) return false;
  if (!Number.isInteger(textLength) || textLength < 0) return false;
  return endIndex <= textLength;
};

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const buildAnnotatedSegments = (text: string, annotations: TextAnnotation[] = []): AnnotatedSegment[] => {
  // Tách text thành các đoạn thường và đoạn được chú thích để dựng HTML an toàn.
  const source = typeof text === 'string' ? text : '';
  if (!source || !Array.isArray(annotations) || annotations.length === 0) {
    return [{ text: source, isAnnotated: false, dictionaryId: '', startIndex: 0, endIndex: source.length }];
  }

  const validRanges = annotations
    .map((item) => {
      const startIndex = Number(item.startIndex);
      const endIndex = Number(item.endIndex);
      if (!isValidAnnotationRange(startIndex, endIndex, source.length)) return null;

      return {
        startIndex,
        endIndex,
        dictionaryId: typeof item.dictionaryId === 'string' ? item.dictionaryId.trim() : '',
      };
    })
    .filter((item): item is Pick<AnnotatedSegment, 'startIndex' | 'endIndex' | 'dictionaryId'> => Boolean(item))
    .sort((first, second) => first.startIndex - second.startIndex);

  if (validRanges.length === 0) {
    return [{ text: source, isAnnotated: false, dictionaryId: '', startIndex: 0, endIndex: source.length }];
  }

  const segments: AnnotatedSegment[] = [];
  let cursor = 0;

  validRanges.forEach((range) => {
    if (range.startIndex < cursor) return;

    if (range.startIndex > cursor) {
      segments.push({
        text: source.slice(cursor, range.startIndex),
        isAnnotated: false,
        dictionaryId: '',
        startIndex: cursor,
        endIndex: range.startIndex,
      });
    }

    segments.push({
      text: source.slice(range.startIndex, range.endIndex),
      isAnnotated: true,
      dictionaryId: range.dictionaryId || '',
      startIndex: range.startIndex,
      endIndex: range.endIndex,
    });
    cursor = range.endIndex;
  });

  if (cursor < source.length) {
    segments.push({
      text: source.slice(cursor),
      isAnnotated: false,
      dictionaryId: '',
      startIndex: cursor,
      endIndex: source.length,
    });
  }

  return segments.filter((item) => item.text !== '');
};

const buildAnnotatedHtml = (
  text: string,
  annotations: TextAnnotation[] = [],
  dictionaryDefinitions: Record<string, string> = {}
): string => {
  // Dựng HTML highlight từ dữ liệu đã escape để contentEditable không nhận HTML không kiểm soát.
  const segments = buildAnnotatedSegments(text, annotations);
  console.log('DEBUG Annotated Editor -> text:', text, 'annotations:', annotations, 'segments:', segments);
  return segments
    .map((segment) => {
      const html = escapeHtml(segment.text).replace(/\n/g, '<br/>');
      if (!segment.isAnnotated) return html;

      const definition = segment.dictionaryId
        ? String(dictionaryDefinitions[segment.dictionaryId] || '').trim()
        : '';
      const titleAttr = definition ? ` title="${escapeHtml(definition)}"` : '';
      const termAttr = ` data-term="${escapeHtml(segment.text)}"`;
      const definitionAttr = definition ? ` data-definition="${escapeHtml(definition)}"` : ' data-definition=""';
      const dictionaryIdAttr = segment.dictionaryId
        ? ` data-dictionary-id="${escapeHtml(segment.dictionaryId)}"`
        : ' data-dictionary-id=""';
      const startIndexAttr = Number.isInteger(segment.startIndex)
        ? ` data-start-index="${segment.startIndex}"`
        : '';
      const endIndexAttr = Number.isInteger(segment.endIndex) ? ` data-end-index="${segment.endIndex}"` : '';

      return `<span class="question-annotation-term"${titleAttr}${termAttr}${definitionAttr}${dictionaryIdAttr}${startIndexAttr}${endIndexAttr}>${html}</span>`;
    })
    .join('');
};

const getCaretOffsetInElement = (element: HTMLElement): number | null => {
  // Tính vị trí con trỏ theo text đã chuẩn hóa để khôi phục caret sau khi sync innerHTML.
  const selection = window.getSelection?.();
  if (!selection || selection.rangeCount === 0) return null;

  const range = selection.getRangeAt(0);
  if (!element.contains(range.startContainer)) return null;

  const preRange = range.cloneRange();
  preRange.selectNodeContents(element);
  preRange.setEnd(range.startContainer, range.startOffset);
  return normalizeEditorText(preRange.toString()).length;
};

export const getSelectionOffsetsInElement = (
  element: HTMLElement | null,
  range: Range | null
): SelectionOffsets | null => {
  // Trả về range selection theo offset text để parent tạo annotation đúng đoạn được chọn.
  if (!element || !range || !element.contains(range.commonAncestorContainer)) return null;

  const startRange = range.cloneRange();
  startRange.selectNodeContents(element);
  startRange.setEnd(range.startContainer, range.startOffset);

  const endRange = range.cloneRange();
  endRange.selectNodeContents(element);
  endRange.setEnd(range.endContainer, range.endOffset);

  const startIndex = normalizeEditorText(startRange.toString()).length;
  const endIndex = normalizeEditorText(endRange.toString()).length;
  if (endIndex <= startIndex) return null;

  return { startIndex, endIndex };
};

const setCaretOffsetInElement = (element: HTMLElement, offset: number): void => {
  // Khôi phục caret sau khi render lại HTML để người dùng không bị nhảy con trỏ khi đang nhập.
  const selection = window.getSelection?.();
  if (!selection) return;

  const targetOffset = Math.max(0, Number(offset) || 0);
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let current = 0;
  let textNode: Node | null = null;
  let nodeOffset = 0;

  while (walker.nextNode()) {
    const node = walker.currentNode;
    const length = normalizeEditorText(node.textContent || '').length;
    if (targetOffset <= current + length) {
      textNode = node;
      nodeOffset = targetOffset - current;
      break;
    }
    current += length;
  }

  const range = document.createRange();
  if (textNode) {
    range.setStart(textNode, Math.min(nodeOffset, textNode.textContent?.length || 0));
  } else {
    range.selectNodeContents(element);
    range.collapse(false);
  }
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
};

const AnnotatedContentEditor = ({
  value = '',
  annotations = [],
  dictionaryDefinitions = {},
  placeholder,
  isInvalid = false,
  onChange,
  onSelect,
  className,
  onClick,
  onAnnotationClick,
  dataOptionIndex,
  onLiveTextChange,
  minHeight
}: AnnotatedContentEditorProps) => {
  const editorRef = React.useRef<HTMLDivElement | null>(null);

  const syncEditorHtml = React.useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    const nextText = typeof value === 'string' ? value : '';
    const currentText = normalizeEditorText(editor.innerText || '');
    const nextHtml = buildAnnotatedHtml(nextText, annotations, dictionaryDefinitions);

    // Chỉ cập nhật DOM khi có khác biệt để giảm giật con trỏ.
    if (currentText === nextText && editor.innerHTML === nextHtml) return;

    const isFocused = document.activeElement === editor;
    const caret = isFocused ? getCaretOffsetInElement(editor) : null;

    editor.innerHTML = nextHtml || '';

    if (isFocused && caret !== null) {
      setCaretOffsetInElement(editor, Math.min(caret, nextText.length));
    }
  }, [value, annotations, dictionaryDefinitions]);

  React.useEffect(() => {
    syncEditorHtml();
  }, [syncEditorHtml]);

  const emitTextChange = React.useCallback(
    (editor: HTMLElement) => {
      // Đồng bộ text đã chuẩn hóa cho react-hook-form và các cảnh báo phụ thuộc nội dung.
      const nextValue = normalizeEditorText(editor.innerText || '');
      onChange(nextValue);
      if (typeof onLiveTextChange === 'function') {
        onLiveTextChange(nextValue);
      }
    },
    [onChange, onLiveTextChange]
  );

  const handleInput = React.useCallback(
    (event: React.FormEvent<HTMLDivElement>) => {
      emitTextChange(event.currentTarget);
    },
    [emitTextChange]
  );

  const handleBlur = React.useCallback(
    (event: React.FocusEvent<HTMLDivElement>) => {
      emitTextChange(event.currentTarget);
    },
    [emitTextChange]
  );

  const handleCompositionEnd = React.useCallback(
    (event: React.CompositionEvent<HTMLDivElement>) => {
      // IME (Telex/VNI) chỉ được gửi sau khi kết thúc tổ hợp để tránh lưu text chưa hoàn tất.
      emitTextChange(event.currentTarget);
    },
    [emitTextChange]
  );

  const handlePastePlainText = React.useCallback((event: React.ClipboardEvent<HTMLDivElement>) => {
    // Chỉ cho phép paste plain text để tránh chèn markup lạ vào contentEditable.
    event.preventDefault();
    const text = event.clipboardData?.getData('text/plain') || '';
    document.execCommand('insertText', false, text);
  }, []);

  const handleClick = React.useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (typeof onClick === 'function') {
        onClick(event);
      }

      if (typeof onAnnotationClick !== 'function') return;
      const selection = window.getSelection?.();
      if (selection && !selection.isCollapsed) return;

      const rawTarget = event.target;
      const targetElement = rawTarget instanceof Element ? rawTarget : null;
      const annotationElement = targetElement?.closest('.question-annotation-term');
      if (!annotationElement) return;

      const rect = annotationElement.getBoundingClientRect();
      onAnnotationClick({
        term: annotationElement.getAttribute('data-term') || annotationElement.textContent || '',
        definition: annotationElement.getAttribute('data-definition') || '',
        dictionaryId: annotationElement.getAttribute('data-dictionary-id') || '',
        startIndex: Number(annotationElement.getAttribute('data-start-index')),
        endIndex: Number(annotationElement.getAttribute('data-end-index')),
        rect,
      });
    },
    [onClick, onAnnotationClick]
  );

  const resolvedClassName = className || 'form-control modern-input annotation-content-editable';
  const resolvedOptionIndex = Number.isInteger(Number(dataOptionIndex)) ? Number(dataOptionIndex) : undefined;

  return (
    <div
      ref={editorRef}
      className={`ant-input ${isInvalid ? 'ant-input-status-error' : ''} ${className || ''}`.trim()}
      style={{
        minHeight: minHeight || '40px',
        height: 'auto',
        padding: '8px 11px',
        overflowY: 'auto',
        outline: 'none',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        // Đã đổi sang biến màu nền tự động của Ant Design để tương thích Dark Mode
        backgroundColor: 'var(--bg-surface)',
        cursor: 'text',
        border: isInvalid ? '1px solid var(--semantic-danger-border)' : '1px solid var(--border-color)',
        borderRadius: '6px',
        transition: 'all 0.2s'
      }}
      contentEditable
      role="textbox"
      aria-multiline="true"
      data-option-index={resolvedOptionIndex}
      data-placeholder={placeholder}
      onInput={handleInput}
      onMouseUp={onSelect}
      onKeyUp={onSelect}
      onBlur={handleBlur}
      onCompositionEnd={handleCompositionEnd}
      onClick={handleClick}
      onPaste={handlePastePlainText}
      spellCheck={false}
      suppressContentEditableWarning
    />
  );
};

export default AnnotatedContentEditor;
