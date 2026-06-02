import React from 'react';

// Chuẩn hóa text của contentEditable để đồng bộ với dữ liệu lưu.
export const normalizeEditorText = (value) =>
  String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00A0/g, ' ');

const isValidAnnotationRange = (startIndex, endIndex, textLength) => {
  if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex)) return false;
  if (startIndex < 0 || endIndex <= startIndex) return false;
  if (!Number.isInteger(textLength) || textLength < 0) return false;
  return endIndex <= textLength;
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const buildAnnotatedSegments = (text, annotations) => {
  const source = typeof text === 'string' ? text : '';
  if (!source || !Array.isArray(annotations) || annotations.length === 0) {
    return [{ text: source, isAnnotated: false, dictionaryId: '', startIndex: 0, endIndex: source.length }];
  }

  const validRanges = annotations
    .map((item) => {
      const startIndex = Number(item?.startIndex);
      const endIndex = Number(item?.endIndex);
      if (!isValidAnnotationRange(startIndex, endIndex, source.length)) return null;
      return {
        startIndex,
        endIndex,
        dictionaryId: typeof item?.dictionaryId === 'string' ? item.dictionaryId.trim() : '',
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.startIndex - b.startIndex);

  if (validRanges.length === 0) {
    return [{ text: source, isAnnotated: false, dictionaryId: '', startIndex: 0, endIndex: source.length }];
  }

  const segments = [];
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

const buildAnnotatedHtml = (text, annotations, dictionaryDefinitions = {}) => {
  const segments = buildAnnotatedSegments(text, annotations);
  return segments
    .map((segment) => {
      const html = escapeHtml(segment.text).replace(/\n/g, '<br/>');
      if (!segment.isAnnotated) return html;
      const definition = segment.dictionaryId
        ? String(dictionaryDefinitions?.[segment.dictionaryId] || '').trim()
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
      const endIndexAttr = Number.isInteger(segment.endIndex)
        ? ` data-end-index="${segment.endIndex}"`
        : '';
      return `<span class="annotation-content-term"${titleAttr}${termAttr}${definitionAttr}${dictionaryIdAttr}${startIndexAttr}${endIndexAttr}>${html}</span>`;
    })
    .join('');
};

const getCaretOffsetInElement = (element) => {
  const selection = window.getSelection?.();
  if (!selection || selection.rangeCount === 0) return null;

  const range = selection.getRangeAt(0);
  if (!element.contains(range.startContainer)) return null;

  const preRange = range.cloneRange();
  preRange.selectNodeContents(element);
  preRange.setEnd(range.startContainer, range.startOffset);
  return normalizeEditorText(preRange.toString()).length;
};

export const getSelectionOffsetsInElement = (element, range) => {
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

const setCaretOffsetInElement = (element, offset) => {
  if (!element) return;
  const selection = window.getSelection?.();
  if (!selection) return;

  const targetOffset = Math.max(0, Number(offset) || 0);
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, null);
  let current = 0;
  let textNode = null;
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
  value,
  annotations,
  dictionaryDefinitions,
  placeholder,
  isInvalid,
  onChange,
  onSelect,
  className,
  onClick,
  onAnnotationClick,
  dataOptionIndex,
  onLiveTextChange,
}) => {
  const editorRef = React.useRef(null);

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

  const handleInput = React.useCallback(
    (event) => {
      const editor = event.currentTarget;
      const nextValue = normalizeEditorText(editor.innerText || '');
      onChange(nextValue);
      // Trả text tức thời lên parent để xử lý các cảnh báo phụ thuộc nội dung ngay khi đang gõ.
      if (typeof onLiveTextChange === 'function') {
        onLiveTextChange(nextValue);
      }
    },
    [onChange, onLiveTextChange]
  );

  // Đồng bộ lại giá trị khi blur để chốt ký tự cuối cùng trước các thao tác hành động.
  const handleBlur = React.useCallback((event) => {
    const editor = event.currentTarget;
    const nextValue = normalizeEditorText(editor.innerText || '');
    onChange(nextValue);
    if (typeof onLiveTextChange === 'function') {
      onLiveTextChange(nextValue);
    }
  }, [onChange, onLiveTextChange]);

  // Bắt thời điểm kết thúc gõ IME (Telex/VNI) để tránh gửi text chưa hoàn tất.
  const handleCompositionEnd = React.useCallback((event) => {
    const editor = event.currentTarget;
    const nextValue = normalizeEditorText(editor.innerText || '');
    onChange(nextValue);
    if (typeof onLiveTextChange === 'function') {
      onLiveTextChange(nextValue);
    }
  }, [onChange, onLiveTextChange]);

  const handlePastePlainText = React.useCallback((event) => {
    event.preventDefault();
    const text = event.clipboardData?.getData('text/plain') || '';
    document.execCommand('insertText', false, text);
  }, []);

  const handleClick = React.useCallback((event) => {
    if (typeof onClick === 'function') {
      onClick(event);
    }

    if (typeof onAnnotationClick !== 'function') return;
    const selection = window.getSelection?.();
    if (selection && !selection.isCollapsed) return;

    const rawTarget = event.target;
    const targetElement = rawTarget instanceof Element ? rawTarget : rawTarget?.parentElement;
    if (!targetElement) return;

    const annotationElement = targetElement.closest('.annotation-content-term');
    if (!annotationElement) return;

    const rect = annotationElement.getBoundingClientRect();
    onAnnotationClick({
      term: annotationElement.dataset?.term || annotationElement.textContent || '',
      definition: annotationElement.dataset?.definition || '',
      dictionaryId: annotationElement.dataset?.dictionaryId || '',
      startIndex: Number(annotationElement.dataset?.startIndex),
      endIndex: Number(annotationElement.dataset?.endIndex),
      rect,
    });
  }, [onClick, onAnnotationClick]);

  const resolvedClassName = className || 'form-control modern-input annotation-content-editable';

  return (
    <div
      ref={editorRef}
      className={`${resolvedClassName} ${isInvalid ? 'is-invalid' : ''}`.trim()}
      contentEditable
      role="textbox"
      aria-multiline="true"
      // Gắn chỉ số đáp án để các thao tác đồng bộ text không bị lệch thứ tự theo DOM.
      data-option-index={Number.isInteger(Number(dataOptionIndex)) ? Number(dataOptionIndex) : undefined}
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
