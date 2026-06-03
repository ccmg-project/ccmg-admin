// Form tạo/chỉnh sửa câu hỏi - hỗ trợ cả trắc nghiệm và tự luận
import React, { useState } from 'react';
import { useForm, useFieldArray, Controller } from 'react-hook-form';
import { toast } from 'react-toastify';
import 'bootstrap/dist/css/bootstrap.min.css';
import { FiSave, FiCheck, FiBook, FiZap, FiAlertCircle, FiPlus, FiBookOpen, FiVolume2, FiUpload } from 'react-icons/fi';
import './QuestionForm.css';

import QuestionPreviewModal from '../QuestionList/QuestionPreviewModal';
import TagInput from '../../../../components/common/TagInput';
import EditModeBadge from '../../../../components/common/EditModeBadge';
import { checkDuplicate, generateQuestionVoiceFromText, uploadQuestionVoiceFile } from '../../../../services/questionApi';
import { createDictionary, fetchDictionaries, getDictionary } from '../../../../services/dictionaryApi';
import useDebounce from '../../../../hooks/useDebounce';
import DraggableOption from './DraggableOption';
import {
  capitalizeFirstCharacter,
  normalizeMultilineContent,
  normalizeOptionText,
  normalizeQuestionContent
} from '../../../../utils/stringUtils';
import { QUESTION_STATUS_OPTIONS, getTopicOptionsByCategory } from '../../constants';
import DictionaryModal from '../../../dictionaries/components/DictionaryList/DictionaryModal';
import AnnotatedContentEditor, { getSelectionOffsetsInElement, normalizeEditorText } from './AnnotatedContentEditor';

const QUESTION_AUDIO_CDN_BASE = String(process.env.REACT_APP_AWS_S3_CDN_URL || '').trim().replace(/\/+$/g, '');
const normalizeAudioKey = (value) => {
  const rawValue = String(value || '').trim();
  if (!rawValue) return '';

  if (/^https?:\/\//i.test(rawValue)) {
    try {
      const parsedUrl = new URL(rawValue);
      return String(parsedUrl.pathname || '').trim().replace(/^\/+/, '');
    } catch (_) {
      return '';
    }
  }

  return rawValue.replace(/^\/+/, '');
};

// Chuẩn hóa fingerprint phục vụ so khớp trạng thái voice giữa các lần render.
// Mục tiêu: bỏ khác biệt dấu câu kết thúc câu để tránh báo "đã cũ" giả.
const normalizeVoiceSyncFingerprint = (value) => normalizeQuestionContent(value || '')
  .replace(/[.!?…]+$/u, '')
  .trim();

const buildAudioUrlFromKey = (audioKey) => {
  const normalizedAudioKey = normalizeAudioKey(audioKey);
  if (!normalizedAudioKey || !QUESTION_AUDIO_CDN_BASE) return '';
  return `${QUESTION_AUDIO_CDN_BASE}/${normalizedAudioKey}`;
};

const DEFAULT_TTS_SPEED_RATE = 1;
const TTS_SPEED_OPTIONS = [0.6, 0.8, 0.9, 1.0, 1.1, 1.2, 1.4, 1.6];

// Chuẩn hóa tốc độ đọc để luôn nằm trong khoảng backend hỗ trợ.
const normalizeTtsSpeedRate = (value) => {
  const parsed = Number.parseFloat(String(value ?? '').trim());
  if (!Number.isFinite(parsed)) return DEFAULT_TTS_SPEED_RATE;
  return Math.min(2, Math.max(0.5, Number(parsed.toFixed(2))));
};

// Luôn tạo object mới để tránh mutate default dùng chung giữa các lần render.
const createDefaultValues = () => ({
  type: 'multiple-choice',
  content: '',
  options: [
    { text: '', isCorrect: false },
    { text: '', isCorrect: false },
    { text: '', isCorrect: false },
    { text: '', isCorrect: false }
  ],
  explanation: '',
  youtubeUrl: '',
  audioKey: '',
  category: '',
  topicNumber: '',
  status: 'active',
  keywords: [],
  isVerified: false,
  isLawUpdating: false,
  isPriority: false,
  annotations: [],
});

const ANNOTATION_FIELD = {
  CONTENT: 'content',
  OPTION: 'option',
  EXPLANATION: 'explanation',
};

const normalizeAnnotationField = (value) => {
  if (value === ANNOTATION_FIELD.OPTION) return ANNOTATION_FIELD.OPTION;
  if (value === ANNOTATION_FIELD.EXPLANATION) return ANNOTATION_FIELD.EXPLANATION;
  return ANNOTATION_FIELD.CONTENT;
};

const normalizeOptionIndex = (value) => {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) return null;
  return parsed;
};

// Chuẩn hóa ID đáp án để dùng ổn định cho khóa lưu audio theo từng option.
const normalizeOptionDocumentId = (value) => {
  const normalizedValue = String(value || '').trim();
  return normalizedValue || '';
};

// Chỉ nhận ID đáp án bền vững từ dữ liệu Mongo, bỏ qua ID tạm tạo ở client.
const extractPersistedOptionId = (option = {}) => {
  const normalizedId = normalizeOptionDocumentId(option?._id || option?.optionId || option?.id);
  if (!normalizedId) return '';
  if (/^(new|opt)-\d+$/i.test(normalizedId)) return '';
  return normalizedId;
};

// Lấy nhãn các đáp án đã có nội dung nhưng chưa có ID thật để tránh tạo audio sai khóa S3.
const buildMissingOptionVoiceIdLabels = (targets = []) => (
  (Array.isArray(targets) ? targets : [])
    .filter((item) => !item?.optionId && String(item?.normalizedText || '').trim())
    .map((item) => String.fromCharCode(65 + item.optionIndex))
);

const isValidAnnotationRange = (startIndex, endIndex, textLength) => {
  if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex)) return false;
  if (startIndex < 0 || endIndex <= startIndex) return false;
  if (!Number.isInteger(textLength) || textLength < 0) return false;
  return endIndex <= textLength;
};

const findUnusedRangeByTerm = (source, term, usedRanges) => {
  if (!source || !term) return null;

  const sourceLower = source.toLowerCase();
  const termLower = term.toLowerCase();
  let searchFrom = 0;

  while (searchFrom < source.length) {
    const foundAt = sourceLower.indexOf(termLower, searchFrom);
    if (foundAt < 0) return null;

    const startIndex = foundAt;
    const endIndex = foundAt + term.length;
    const rangeKey = `${startIndex}:${endIndex}`;

    if (!usedRanges.has(rangeKey)) {
      return { startIndex, endIndex };
    }

    searchFrom = foundAt + 1;
  }

  return null;
};

// Chuẩn hóa 1 phần tử chú thích để dùng đồng nhất trong state UI.
const normalizeAnnotationItem = (
  item,
  content = '',
  options = {}
) => {
  const source = typeof content === 'string' ? content : '';
  const sourceLength = source.length;
  const usedRanges = options?.usedRanges instanceof Set ? options.usedRanges : new Set();
  const allowInferRange = Boolean(options?.allowInferRange);
  let term = normalizeQuestionContent(item?.term);

  let startIndex = Number(item?.startIndex);
  let endIndex = Number(item?.endIndex);

  const hasValidRange = isValidAnnotationRange(startIndex, endIndex, sourceLength);
  if (!hasValidRange && allowInferRange) {
    const inferredRange = findUnusedRangeByTerm(source, term, usedRanges);
    if (inferredRange) {
      startIndex = inferredRange.startIndex;
      endIndex = inferredRange.endIndex;
    }
  }

  if (!isValidAnnotationRange(startIndex, endIndex, sourceLength)) {
    return null;
  }

  // Ưu tiên term theo đúng đoạn đã chọn để luôn bám theo occurrence cụ thể.
  const termFromRange = normalizeQuestionContent(source.slice(startIndex, endIndex));
  if (termFromRange) {
    term = termFromRange;
  }

  if (!term) return null;

  return {
    term,
    dictionaryId: typeof item?.dictionaryId === 'string' ? item.dictionaryId.trim() : '',
    startIndex,
    endIndex,
  };
};

// Chuẩn hóa toàn bộ danh sách chú thích theo nội dung hiện tại.
const normalizeAnnotationList = (annotations, content = '', options = {}) => {
  const source = typeof content === 'string' ? content : '';
  const normalizedList = [];
  const usedRanges = new Set();
  const allowInferRange = Boolean(options?.allowInferRange);

  (Array.isArray(annotations) ? annotations : []).forEach((item) => {
    const normalized = normalizeAnnotationItem(item, source, {
      allowInferRange,
      usedRanges,
    });
    if (!normalized) return;

    const rangeKey = `${normalized.startIndex}:${normalized.endIndex}`;
    if (usedRanges.has(rangeKey)) return;
    usedRanges.add(rangeKey);
    normalizedList.push(normalized);
  });

  return normalizedList.sort((a, b) => {
    if (a.startIndex !== b.startIndex) return a.startIndex - b.startIndex;
    return a.endIndex - b.endIndex;
  });
};

const areAnnotationListsEqual = (left, right) => {
  if (!Array.isArray(left) || !Array.isArray(right)) return false;
  if (left.length !== right.length) return false;

  for (let i = 0; i < left.length; i += 1) {
    const a = left[i];
    const b = right[i];
    if (
      a?.term !== b?.term ||
      a?.dictionaryId !== b?.dictionaryId ||
      a?.startIndex !== b?.startIndex ||
      a?.endIndex !== b?.endIndex
    ) {
      return false;
    }
  }

  return true;
};

const splitAnnotationsByField = (annotations = [], values = {}) => {
  const content = typeof values?.content === 'string' ? values.content : '';
  const explanation = typeof values?.explanation === 'string' ? values.explanation : '';
  const optionTexts = Array.isArray(values?.options)
    ? values.options.map((option) => (typeof option?.text === 'string' ? option.text : ''))
    : [];

  const contentAnnotations = [];
  const explanationAnnotations = [];
  const optionAnnotations = {};

  (Array.isArray(annotations) ? annotations : []).forEach((item) => {
    const field = normalizeAnnotationField(item?.field);
    if (field === ANNOTATION_FIELD.EXPLANATION) {
      const normalized = normalizeAnnotationItem(item, explanation, { allowInferRange: true });
      if (!normalized) return;
      explanationAnnotations.push(normalized);
      return;
    }

    if (field === ANNOTATION_FIELD.OPTION) {
      const optionIndex = normalizeOptionIndex(item?.optionIndex);
      if (optionIndex === null) return;

      const normalized = normalizeAnnotationItem(item, optionTexts[optionIndex] || '', { allowInferRange: true });
      if (!normalized) return;

      if (!Array.isArray(optionAnnotations[optionIndex])) {
        optionAnnotations[optionIndex] = [];
      }
      optionAnnotations[optionIndex].push(normalized);
      return;
    }

    const normalized = normalizeAnnotationItem(item, content, { allowInferRange: true });
    if (!normalized) return;
    contentAnnotations.push(normalized);
  });

  const normalizedOptions = Object.fromEntries(
    Object.entries(optionAnnotations).map(([key, list]) => [
      key,
      normalizeAnnotationList(list, optionTexts[Number(key)] || ''),
    ])
  );

  return {
    content: normalizeAnnotationList(contentAnnotations, content),
    explanation: normalizeAnnotationList(explanationAnnotations, explanation),
    options: normalizedOptions,
  };
};

const buildNormalizationTokens = (rawContent = '') => {
  const raw = typeof rawContent === 'string' ? rawContent : '';
  const rawTokens = [];

  for (let index = 0; index < raw.length; index += 1) {
    const current = raw[index];
    const next = raw[index + 1];

    // Đồng bộ với normalizeQuestionContent: \n, \r, \t dạng escape -> khoảng trắng.
    if (current === '\\' && next && /[nrt]/i.test(next)) {
      rawTokens.push({ char: ' ', rawStart: index, rawEnd: index + 2 });
      index += 1;
      continue;
    }

    const isHiddenChar = /[\u200B-\u200D\uFEFF]/.test(current);
    const char = current === '*' || isHiddenChar ? ' ' : current;
    rawTokens.push({ char, rawStart: index, rawEnd: index + 1 });
  }

  const compactTokens = [];
  rawTokens.forEach((token) => {
    const isWhitespace = /\s/.test(token.char);
    const lastToken = compactTokens[compactTokens.length - 1];

    if (isWhitespace) {
      if (lastToken && /\s/.test(lastToken.char)) {
        lastToken.rawEnd = token.rawEnd;
      } else {
        compactTokens.push({ char: ' ', rawStart: token.rawStart, rawEnd: token.rawEnd });
      }
      return;
    }

    compactTokens.push({ ...token });
  });

  while (compactTokens.length > 0 && /\s/.test(compactTokens[0].char)) compactTokens.shift();
  while (compactTokens.length > 0 && /\s/.test(compactTokens[compactTokens.length - 1].char)) compactTokens.pop();

  return compactTokens;
};

const mapRawRangeToNormalizedRange = (tokens, rawStart, rawEnd) => {
  if (!Array.isArray(tokens)) return null;
  if (!Number.isInteger(rawStart) || !Number.isInteger(rawEnd)) return null;
  if (rawStart < 0 || rawEnd <= rawStart) return null;

  let startIndex = null;
  let endIndex = null;

  tokens.forEach((token, index) => {
    if (startIndex === null && token.rawEnd > rawStart) {
      startIndex = index;
    }
    if (token.rawStart < rawEnd) {
      endIndex = index + 1;
    }
  });

  if (startIndex === null) startIndex = tokens.length;
  if (endIndex === null) endIndex = startIndex;
  if (endIndex <= startIndex) return null;

  return { startIndex, endIndex };
};

// Quy đổi range theo content gốc sang range của content đã chuẩn hóa trước khi gửi API.
const mapAnnotationsToNormalizedContent = (annotations, rawContent = '', normalizedContent = '') => {
  const normalizedSource = normalizeQuestionContent(rawContent);
  const source = typeof normalizedContent === 'string' && normalizedContent
    ? normalizedContent
    : normalizedSource;
  if (!source) return [];

  const tokens = buildNormalizationTokens(rawContent);
  const normalizedAnnotations = normalizeAnnotationList(annotations, rawContent, {
    allowInferRange: false,
  });
  const usedRanges = new Set();

  return normalizedAnnotations
    .map((item) => {
      const mappedRange = mapRawRangeToNormalizedRange(tokens, item.startIndex, item.endIndex);
      if (!mappedRange) return null;
      if (!isValidAnnotationRange(mappedRange.startIndex, mappedRange.endIndex, source.length)) return null;

      const rangeKey = `${mappedRange.startIndex}:${mappedRange.endIndex}`;
      if (usedRanges.has(rangeKey)) return null;
      usedRanges.add(rangeKey);

      const term = normalizeQuestionContent(source.slice(mappedRange.startIndex, mappedRange.endIndex))
        || normalizeQuestionContent(item.term);
      if (!term) return null;

      return {
        term,
        dictionaryId: item.dictionaryId || '',
        startIndex: mappedRange.startIndex,
        endIndex: mappedRange.endIndex,
      };
    })
    .filter((item) => item?.term)
    .sort((a, b) => (a.startIndex - b.startIndex) || (a.endIndex - b.endIndex));
};


const trimSelectionRangeByWhitespace = (source, startIndex, endIndex) => {
  if (typeof source !== 'string') return null;
  let nextStart = Number(startIndex);
  let nextEnd = Number(endIndex);

  if (!Number.isInteger(nextStart) || !Number.isInteger(nextEnd)) return null;
  if (nextStart < 0 || nextEnd > source.length || nextEnd <= nextStart) return null;

  while (nextStart < nextEnd && /\s/.test(source[nextStart])) {
    nextStart += 1;
  }
  while (nextEnd > nextStart && /\s/.test(source[nextEnd - 1])) {
    nextEnd -= 1;
  }

  if (nextEnd <= nextStart) return null;
  return { startIndex: nextStart, endIndex: nextEnd };
};

const QuestionForm = ({
  draft,
  onSave,
  isEditing,
  onCancel,
  isSaving,
  examHistoryUsage = null,
  isExamHistoryUsageLoading = false,
  onSyncExamHistories = null,
  isSyncingExamHistories = false,
}) => {
  // Memo hóa để tránh reset lặp khi render lại ở mode chỉnh sửa.
  const initialValues = React.useMemo(() => {
    const defaults = createDefaultValues();
    if (!draft) return defaults;

    return {
      ...defaults,
      ...draft,
      options: (draft.options && draft.options.length > 0)
        ? draft.options.map((option) => ({
          ...option,
          isCorrect: Boolean(option?.isCorrect),
          text: option?.text || '',
        }))
        : defaults.options,
      youtubeUrl: draft.youtubeUrl || draft.explanationUrl || '',
      audioKey: normalizeAudioKey(draft.audioKey),
      keywords: Array.isArray(draft.keywords) ? draft.keywords : [],
      isVerified: Boolean(draft.isVerified),
      isLawUpdating: Boolean(draft.isLawUpdating),
      isPriority: Boolean(draft.isPriority),
      topicNumber: draft.topicNumber ?? '',
      status: String(draft.status || 'active').trim() || 'active',
      annotations: Array.isArray(draft.annotations) ? draft.annotations : [],
    };
  }, [draft]);

  const { control, handleSubmit, watch, setValue, setError, clearErrors, reset, formState: { errors, isDirty } } = useForm({
    defaultValues: initialValues,
    mode: 'onSubmit',
    reValidateMode: 'onChange'
  });

  // Reset form khi draft thay đổi
  React.useEffect(() => {
    if (draft) {
      reset(initialValues);
    }
  }, [draft, reset, initialValues]);

  // Field array cho đáp án
  const { fields, move, append, remove } = useFieldArray({
    control,
    name: 'options',
    // Giữ nguyên trường `id` nghiệp vụ của đáp án, tránh bị react-hook-form ghi đè.
    keyName: 'fieldKey',
  });

  // Di chuyển đáp án khi kéo thả
  const moveOption = (dragIndex, hoverIndex) => {
    // Xóa cache text live theo index trước khi reorder để tránh lệch text sau khi đổi vị trí đáp án.
    setLiveOptionTextByIndex({});
    move(dragIndex, hoverIndex);
  };

  // Thêm đáp án mới
  const handleAddOption = () => {
    append({ _id: '', id: '', text: '', isCorrect: false, audioKey: '', audioUrl: '' });
  };

  // Xóa đáp án
  const handleRemoveOption = (index) => {
    if (fields.length <= 2) {
      // Ngăn chặn xóa nếu chỉ còn 2 đáp án
      return;
    }
    // Xóa cache text live theo index để tránh giữ text của đáp án vừa xóa đè lên đáp án dịch chuyển.
    setLiveOptionTextByIndex({});
    remove(index);
  };

  const [showPreview, setShowPreview] = useState(false);
  const [selectionAction, setSelectionAction] = useState({
    visible: false,
    text: '',
    field: ANNOTATION_FIELD.CONTENT,
    optionIndex: null,
    startIndex: null,
    endIndex: null,
    x: 0,
    y: 0,
  });
  const [dictionaryPanelState, setDictionaryPanelState] = useState({
    visible: false,
    text: '',
    field: ANNOTATION_FIELD.CONTENT,
    optionIndex: null,
    startIndex: null,
    endIndex: null,
    selectedDictionaryId: '',
    x: 0,
    y: 0,
  });
  const [selectedDictionaryTerm, setSelectedDictionaryTerm] = useState('');
  const [selectedDictionaryRange, setSelectedDictionaryRange] = useState({
    startIndex: null,
    endIndex: null,
    text: '',
    field: ANNOTATION_FIELD.CONTENT,
    optionIndex: null,
  });
  const [isDictionaryModalOpen, setIsDictionaryModalOpen] = useState(false);
  const [dictionarySuggestions, setDictionarySuggestions] = useState([]);
  const [dictionarySearchTerm, setDictionarySearchTerm] = useState('');
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [dictionarySuggestionError, setDictionarySuggestionError] = useState('');
  const [dictionaryDefinitionMap, setDictionaryDefinitionMap] = useState({});
  const fetchedDictionaryIdsRef = React.useRef(new Set());
  const dictionarySuggestionCacheRef = React.useRef(new Map());
  const annotationHydrationLockRef = React.useRef(false);
  const annotationHydrationTimerRef = React.useRef(null);
  const startAnnotationHydrationLock = React.useCallback((delayMs = 250) => {
    annotationHydrationLockRef.current = true;
    if (annotationHydrationTimerRef.current) {
      clearTimeout(annotationHydrationTimerRef.current);
    }

    annotationHydrationTimerRef.current = setTimeout(() => {
      annotationHydrationLockRef.current = false;
      annotationHydrationTimerRef.current = null;
    }, delayMs);
  }, []);

  React.useEffect(() => () => {
    if (annotationHydrationTimerRef.current) {
      clearTimeout(annotationHydrationTimerRef.current);
    }
  }, []);

  const initialAnnotationsByField = React.useMemo(
    () => splitAnnotationsByField(initialValues.annotations, initialValues),
    [initialValues.annotations, initialValues]
  );
  const [contentAnnotatedTerms, setContentAnnotatedTerms] = useState(() => initialAnnotationsByField.content);
  const [explanationAnnotatedTerms, setExplanationAnnotatedTerms] = useState(() => initialAnnotationsByField.explanation);
  const [optionAnnotatedTerms, setOptionAnnotatedTerms] = useState(() => initialAnnotationsByField.options);
  const actionMenuRef = React.useRef(null);
  const selectedScopeAnnotations = React.useMemo(() => {
    if (dictionaryPanelState.field === ANNOTATION_FIELD.EXPLANATION) {
      return explanationAnnotatedTerms;
    }
    if (dictionaryPanelState.field === ANNOTATION_FIELD.OPTION) {
      const optionIndex = normalizeOptionIndex(dictionaryPanelState.optionIndex);
      if (optionIndex === null) return [];
      return Array.isArray(optionAnnotatedTerms[optionIndex]) ? optionAnnotatedTerms[optionIndex] : [];
    }
    return contentAnnotatedTerms;
  }, [
    dictionaryPanelState.field,
    dictionaryPanelState.optionIndex,
    contentAnnotatedTerms,
    explanationAnnotatedTerms,
    optionAnnotatedTerms,
  ]);
  const currentSelectionAnnotation = React.useMemo(() => {
    if (!dictionaryPanelState.visible) return null;
    return selectedScopeAnnotations.find(
      (item) =>
        item.startIndex === dictionaryPanelState.startIndex &&
        item.endIndex === dictionaryPanelState.endIndex
    ) || null;
  }, [selectedScopeAnnotations, dictionaryPanelState.visible, dictionaryPanelState.startIndex, dictionaryPanelState.endIndex]);
  // Ưu tiên dictionaryId tìm theo vùng bôi đen; nếu không khớp thì dùng dictionaryId từ payload click.
  const selectedDictionaryIdForPanel = React.useMemo(() => {
    const fromSelectionRange = String(currentSelectionAnnotation?.dictionaryId || '').trim();
    if (fromSelectionRange) return fromSelectionRange;
    return String(dictionaryPanelState.selectedDictionaryId || '').trim();
  }, [currentSelectionAnnotation?.dictionaryId, dictionaryPanelState.selectedDictionaryId]);
  const normalizedSelectedTermForPanel = React.useMemo(
    () => normalizeQuestionContent(dictionaryPanelState.text).toLowerCase(),
    [dictionaryPanelState.text]
  );
  const orderedDictionarySuggestions = React.useMemo(() => {
    if (!Array.isArray(dictionarySuggestions) || dictionarySuggestions.length === 0) return [];

    const selectedDictionaryId = selectedDictionaryIdForPanel;
    return dictionarySuggestions
      .map((item, index) => ({
        item,
        index,
        isSelectedById: selectedDictionaryId !== '' && String(item?.id || '').trim() === selectedDictionaryId,
        // Khi chưa xác định được dictionaryId, ưu tiên mục có thuật ngữ trùng đúng cụm đang mở panel.
        isSelectedByTerm: selectedDictionaryId === ''
          && normalizedSelectedTermForPanel !== ''
          && normalizeQuestionContent(item?.term || '').toLowerCase() === normalizedSelectedTermForPanel,
      }))
      .sort((a, b) => {
        if (a.isSelectedById !== b.isSelectedById) return a.isSelectedById ? -1 : 1;
        if (a.isSelectedByTerm !== b.isSelectedByTerm) return a.isSelectedByTerm ? -1 : 1;
        return a.index - b.index;
      })
      .map((entry) => entry.item);
  }, [dictionarySuggestions, selectedDictionaryIdForPanel, normalizedSelectedTermForPanel]);
  const optionAnnotationSummary = React.useMemo(() => {
    const entries = Object.entries(optionAnnotatedTerms)
      .map(([key, list]) => {
        const optionIndex = normalizeOptionIndex(key);
        const count = Array.isArray(list) ? list.length : 0;
        if (optionIndex === null || count === 0) return null;
        return `${String.fromCharCode(65 + optionIndex)}: ${count}`;
      })
      .filter(Boolean);
    return entries.join(', ');
  }, [optionAnnotatedTerms]);

  const totalOptionAnnotationCount = React.useMemo(
    () => Object.values(optionAnnotatedTerms).reduce(
      (total, list) => total + (Array.isArray(list) ? list.length : 0),
      0
    ),
    [optionAnnotatedTerms]
  );
  const hasOptionAnnotationChanges = React.useMemo(() => {
    const initialOptions = initialAnnotationsByField.options || {};
    const currentOptions = optionAnnotatedTerms || {};
    const allOptionKeys = new Set([
      ...Object.keys(initialOptions),
      ...Object.keys(currentOptions),
    ]);

    for (const key of allOptionKeys) {
      const initialList = Array.isArray(initialOptions[key]) ? initialOptions[key] : [];
      const currentList = Array.isArray(currentOptions[key]) ? currentOptions[key] : [];
      if (!areAnnotationListsEqual(initialList, currentList)) {
        return true;
      }
    }

    return false;
  }, [initialAnnotationsByField.options, optionAnnotatedTerms]);
  // Dùng chung cho chế độ chỉnh sửa để tránh gửi yêu cầu lưu khi không có thay đổi nghiệp vụ.
  const hasBusinessChanges = React.useMemo(() => {
    const hasContentAnnotationChanges = !areAnnotationListsEqual(
      initialAnnotationsByField.content,
      contentAnnotatedTerms
    );
    const hasExplanationAnnotationChanges = !areAnnotationListsEqual(
      initialAnnotationsByField.explanation,
      explanationAnnotatedTerms
    );

    return isDirty || hasContentAnnotationChanges || hasExplanationAnnotationChanges || hasOptionAnnotationChanges;
  }, [
    isDirty,
    initialAnnotationsByField.content,
    contentAnnotatedTerms,
    initialAnnotationsByField.explanation,
    explanationAnnotatedTerms,
    hasOptionAnnotationChanges,
  ]);
  // State validation
  const [isCheckingContent, setIsCheckingContent] = useState(false);
  const [contentError, setContentError] = useState('');
  const [isGeneratingVoice, setIsGeneratingVoice] = useState(false);
  const [isGeneratingOptionVoiceById, setIsGeneratingOptionVoiceById] = useState({});
  const [isUploadingQuestionVoice, setIsUploadingQuestionVoice] = useState(false);
  const [isUploadingOptionVoiceById, setIsUploadingOptionVoiceById] = useState({});
  const [lastGeneratedVoiceContent, setLastGeneratedVoiceContent] = useState('');
  const [lastGeneratedOptionVoiceContentById, setLastGeneratedOptionVoiceContentById] = useState({});
  // Lưu thêm baseline theo optionIndex để cảnh báo bám trực tiếp theo đáp án đang hiển thị trên UI.
  const [lastGeneratedOptionVoiceContentByIndex, setLastGeneratedOptionVoiceContentByIndex] = useState({});
  // Lưu text live của editor đáp án để cảnh báo cập nhật ngay cả khi người dùng chưa blur ô nhập.
  const [liveOptionTextByIndex, setLiveOptionTextByIndex] = useState({});
  const [audioPreviewState, setAudioPreviewState] = useState({ audioKey: '', audioUrl: '' });
  // Lưu tốc độ đọc người dùng chọn để áp dụng thống nhất cho toàn bộ thao tác TTS.
  const [ttsSpeedRate, setTtsSpeedRate] = useState(DEFAULT_TTS_SPEED_RATE);
  const [pendingVoiceJobId, setPendingVoiceJobId] = useState('');
  const [pendingVoicePreviewUrl, setPendingVoicePreviewUrl] = useState('');
  const [pendingVoiceContent, setPendingVoiceContent] = useState('');
  const [pendingOptionVoiceById, setPendingOptionVoiceById] = useState({});

  const hasExamHistoryUsage = Boolean(examHistoryUsage?.hasExamHistories);
  const outdatedExamHistoryAnswers = Number(examHistoryUsage?.outdatedAnswers || 0);
  // Chỉ cho phép đồng bộ khi thật sự còn bản ghi lịch sử thi chưa khớp snapshot hiện tại.
  const canSyncByUsage = hasExamHistoryUsage
    && (
      typeof examHistoryUsage?.canSyncExamHistories === 'boolean'
        ? examHistoryUsage.canSyncExamHistories
        : outdatedExamHistoryAnswers > 0
    );
  const canSyncExamHistories = (
    isEditing
    && canSyncByUsage
    && !isSaving
    && !isSyncingExamHistories
    && !isDirty
    && !contentError
    && typeof onSyncExamHistories === 'function'
  );
  const syncExamHistoryTooltip = React.useMemo(() => {
    if (!isEditing) return 'Chỉ hỗ trợ khi chỉnh sửa câu hỏi.';
    if (isExamHistoryUsageLoading) return 'Đang kiểm tra dữ liệu lịch sử thi.';
    if (!hasExamHistoryUsage) return 'Câu hỏi chưa có trong examhistories.';
    if (!canSyncByUsage) return 'Lịch sử thi đã đồng bộ với phiên bản câu hỏi hiện tại.';
    if (isDirty) return 'Vui lòng lưu câu hỏi trước khi đồng bộ lịch sử thi.';
    if (contentError) return 'Vui lòng xử lý lỗi nội dung trước khi đồng bộ.';
    return 'Đồng bộ snapshot câu hỏi hiện tại vào examhistories.';
  }, [isEditing, isExamHistoryUsageLoading, hasExamHistoryUsage, canSyncByUsage, isDirty, contentError]);
  const questionType = watch('type');
  const content = watch('content');
  const audioKeyValue = watch('audioKey');
  const watchedOptions = watch('options');
  const explanationValue = watch('explanation');
  const isLawUpdating = watch('isLawUpdating');
  const isPriority = watch('isPriority');
  const questionFlags = [
    {
      name: 'isLawUpdating',
      id: 'isLawUpdatingSwitch',
      label: 'Đánh dấu câu hỏi Luật sắp thay đổi',
      isActive: isLawUpdating,
      activeText: 'Sắp thay đổi/cập nhật',
      activeClass: 'text-warning',
    },
    {
      name: 'isPriority',
      id: 'isPrioritySwitch',
      label: 'Đánh dấu câu hỏi ưu tiên',
      isActive: isPriority,
      activeText: 'Ưu tiên',
      activeClass: 'text-primary',
    },
  ];

  // Chuẩn hóa nội dung câu hỏi trước khi dùng cho tác vụ TTS.
  const normalizeQuestionTextForVoice = React.useCallback(
    (rawValue) => capitalizeFirstCharacter(normalizeQuestionContent(rawValue || '')),
    []
  );

  // Chuẩn hóa nội dung đáp án theo cùng quy tắc lưu dữ liệu để tránh lệch text khi commit.
  const normalizeOptionTextForVoice = React.useCallback(
    (rawValue, optionIndex) => normalizeOptionText(rawValue || '', String.fromCharCode(65 + optionIndex)),
    []
  );

  // Đồng bộ preview audio từ dữ liệu câu hỏi hiện có khi mở form chỉnh sửa.
  React.useEffect(() => {
    const normalizedDraftAudioKey = normalizeAudioKey(draft?.audioKey);
    const draftAudioUrl = String(draft?.audioUrl || '').trim();
    setAudioPreviewState({
      audioKey: normalizedDraftAudioKey,
      audioUrl: draftAudioUrl,
    });
    setPendingVoiceJobId('');
    setPendingVoicePreviewUrl('');
    setPendingVoiceContent('');
    setPendingOptionVoiceById({});
    setIsGeneratingOptionVoiceById({});
    setIsUploadingOptionVoiceById({});
    setIsUploadingQuestionVoice(false);
    setLiveOptionTextByIndex({});

    // Ghi nhận baseline nội dung đáp án đang gắn audio để theo dõi trạng thái "đã cũ".
    const nextLastGeneratedOptionVoiceById = {};
    const nextLastGeneratedOptionVoiceByIndex = {};
    (Array.isArray(draft?.options) ? draft.options : []).forEach((option, index) => {
      const optionId = extractPersistedOptionId(option);
      const hasAudioKey = Boolean(normalizeAudioKey(option?.audioKey));
      if (!hasAudioKey) return;
      const normalizedOptionText = normalizeOptionTextForVoice(option?.text || '', index);
      nextLastGeneratedOptionVoiceByIndex[index] = normalizedOptionText;
      if (optionId) {
        nextLastGeneratedOptionVoiceById[optionId] = normalizedOptionText;
      }
    });
    setLastGeneratedOptionVoiceContentById(nextLastGeneratedOptionVoiceById);
    setLastGeneratedOptionVoiceContentByIndex(nextLastGeneratedOptionVoiceByIndex);
  }, [draft?.id, draft?.audioKey, draft?.audioUrl, draft?.options, normalizeOptionTextForVoice]);

  // Nếu câu hỏi đã có audio thì xem như đã đồng bộ với nội dung ban đầu khi mở form.
  React.useEffect(() => {
    const normalizedDraftAudioKey = normalizeAudioKey(draft?.audioKey);
    if (!normalizedDraftAudioKey) {
      setLastGeneratedVoiceContent('');
      return;
    }
    setLastGeneratedVoiceContent(normalizeQuestionContent(draft?.content || ''));
  }, [draft?.audioKey, draft?.content]);

  // Luôn ưu tiên dựng URL từ audioKey để không phụ thuộc domain cũ lưu trong dữ liệu.
  const audioPreviewUrl = React.useMemo(() => {
    if (pendingVoiceJobId && pendingVoicePreviewUrl) {
      return pendingVoicePreviewUrl;
    }

    const normalizedAudioKey = normalizeAudioKey(audioKeyValue);
    if (!normalizedAudioKey) return '';

    const resolvedByCdn = buildAudioUrlFromKey(normalizedAudioKey);
    if (resolvedByCdn) return resolvedByCdn;

    if (normalizeAudioKey(audioPreviewState.audioKey) === normalizedAudioKey) {
      return String(audioPreviewState.audioUrl || '').trim();
    }
    return '';
  }, [
    pendingVoiceJobId,
    pendingVoicePreviewUrl,
    audioKeyValue,
    audioPreviewState.audioKey,
    audioPreviewState.audioUrl
  ]);
  // Hiển thị audioKey theo nguồn hiện tại để người dùng theo dõi, nhưng không cho nhập tay.
  const resolvedAudioKeyForDisplay = React.useMemo(
    () => normalizeAudioKey(audioKeyValue),
    [audioKeyValue]
  );

  const canGenerateVoiceByQuestionId = Boolean(String(draft?.id || '').trim());
  const isVoiceOutdated = Boolean(lastGeneratedVoiceContent)
    && normalizeQuestionContent(content || '') !== lastGeneratedVoiceContent;
  const normalizedQuestionVoiceText = React.useMemo(
    () => normalizeQuestionContent(normalizeQuestionTextForVoice(content || '')),
    [content, normalizeQuestionTextForVoice]
  );

  // Chuẩn hóa dữ liệu đáp án để xử lý voice theo optionId ổn định.
  // Chuẩn hóa danh sách đáp án thành cấu trúc ổn định cho pipeline tạo voice.
  const buildNormalizedOptionVoiceTargets = React.useCallback((sourceOptions = []) => (
    Array.isArray(sourceOptions)
      ? sourceOptions.map((option, optionIndex) => ({
        optionIndex,
        optionId: extractPersistedOptionId(option),
        normalizedText: normalizeOptionTextForVoice(
          Object.prototype.hasOwnProperty.call(liveOptionTextByIndex, optionIndex)
            ? liveOptionTextByIndex[optionIndex]
            : (option?.text || ''),
          optionIndex
        ),
      }))
      : []
  ), [liveOptionTextByIndex, normalizeOptionTextForVoice]);

  // Dữ liệu hiển thị theo render hiện tại, phục vụ badge trạng thái và preview.
  const normalizedOptionVoiceTargets = React.useMemo(
    () => buildNormalizedOptionVoiceTargets(watchedOptions),
    [watchedOptions, buildNormalizedOptionVoiceTargets]
  );

  // Theo dõi các đáp án mới/chưa lưu để nhắc người dùng lưu trước khi tạo audio.
  const optionVoiceTargetsMissingIdLabels = React.useMemo(
    () => buildMissingOptionVoiceIdLabels(normalizedOptionVoiceTargets),
    [normalizedOptionVoiceTargets]
  );

  React.useEffect(() => {
    // Chỉ giữ text live cho các option còn tồn tại để tránh mang dữ liệu cũ sau khi xóa/reorder.
    const optionCount = Array.isArray(watchedOptions) ? watchedOptions.length : 0;
    if (optionCount <= 0) {
      setLiveOptionTextByIndex({});
      return;
    }

    setLiveOptionTextByIndex((prev = {}) => {
      const next = {};
      Object.entries(prev).forEach(([key, value]) => {
        const optionIndex = Number.parseInt(String(key || '').trim(), 10);
        if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= optionCount) return;
        next[optionIndex] = value;
      });
      return Object.keys(next).length === Object.keys(prev || {}).length ? prev : next;
    });
  }, [watchedOptions]);

  const handleOptionLiveTextChange = React.useCallback((optionIndex, nextValue) => {
    const resolvedIndex = Number.parseInt(String(optionIndex ?? '').trim(), 10);
    if (!Number.isInteger(resolvedIndex) || resolvedIndex < 0) return;

    const normalizedLiveText = normalizeEditorText(nextValue || '');
    setLiveOptionTextByIndex((prev = {}) => {
      const currentValue = String(prev[resolvedIndex] || '');
      if (currentValue === normalizedLiveText) return prev;
      return {
        ...prev,
        [resolvedIndex]: normalizedLiveText,
      };
    });
  }, []);

  React.useEffect(() => {
    // Khi form vừa hydrate hoặc reorder, optionId có thể rỗng tạm thời trong 1-2 nhịp render.
    // Không prune ở thời điểm này để tránh làm mất trạng thái pending voice vừa tạo.
    const hasTransientMissingOptionId = normalizedOptionVoiceTargets.some((item) => (
      !item.optionId && String(item.normalizedText || '').trim()
    ));
    if (hasTransientMissingOptionId) {
      return;
    }

    const aliveOptionIds = new Set(
      normalizedOptionVoiceTargets.map((item) => item.optionId).filter(Boolean)
    );
    // Nếu chưa xác định được bất kỳ optionId nào thì chưa đủ điều kiện prune an toàn.
    if (aliveOptionIds.size === 0) {
      return;
    }

    const pruneByAliveIds = (prevMap = {}) => Object.fromEntries(
      Object.entries(prevMap).filter(([optionId]) => aliveOptionIds.has(optionId))
    );

    // Chỉ prune các map trạng thái loading để UI không giữ spinner của option đã xóa.
    // Không prune các map baseline/pending tại đây vì render trung gian có thể làm mất optionId tạm thời.
    // Nếu xóa nhầm state voice ở nhịp này sẽ gây cảnh báo giả ngay sau khi vừa generate thành công.
    setIsGeneratingOptionVoiceById((prev) => pruneByAliveIds(prev));
    setIsUploadingOptionVoiceById((prev) => pruneByAliveIds(prev));
  }, [normalizedOptionVoiceTargets]);

  // Xây dựng danh sách commit voice từ snapshot dữ liệu hiện tại.
  // Hàm này dùng chung cho cả UI-state (render) và snapshot submit để tránh lệch trạng thái.
  const buildPendingVoiceCommitsBySnapshot = React.useCallback(({
    questionVoiceText = '',
    optionVoiceTargets = [],
  } = {}) => {
    const commits = [];
    if (questionType !== 'multiple-choice') return commits;

    // Với voice câu hỏi: chỉ commit khi fingerprint text hiện tại khớp fingerprint text đã tạo preview.
    if (
      pendingVoiceJobId
      && pendingVoiceContent
      && normalizeVoiceSyncFingerprint(pendingVoiceContent) === normalizeVoiceSyncFingerprint(questionVoiceText)
    ) {
      commits.push({
        jobId: pendingVoiceJobId,
        targetType: 'question',
        optionId: '',
      });
    }

    optionVoiceTargets.forEach((target) => {
      if (!target.optionId) return;
      const pendingOptionVoice = pendingOptionVoiceById[target.optionId];
      if (!pendingOptionVoice?.jobId) return;
      // Với voice đáp án: so khớp theo fingerprint để bỏ khác biệt dấu câu cuối câu.
      if (
        normalizeVoiceSyncFingerprint(pendingOptionVoice.normalizedText)
        !== normalizeVoiceSyncFingerprint(target.normalizedText)
      ) {
        return;
      }
      commits.push({
        jobId: pendingOptionVoice.jobId,
        targetType: 'option',
        optionId: target.optionId,
      });
    });

    return commits;
  }, [
    questionType,
    pendingVoiceJobId,
    pendingVoiceContent,
    pendingOptionVoiceById,
  ]);

  // Danh sách commit theo state render hiện tại, phục vụ hiển thị trạng thái nút/lưu ý trên UI.
  const pendingVoiceCommitsReady = React.useMemo(() => (
    buildPendingVoiceCommitsBySnapshot({
      questionVoiceText: normalizedQuestionVoiceText,
      optionVoiceTargets: normalizedOptionVoiceTargets,
    })
  ), [
    buildPendingVoiceCommitsBySnapshot,
    normalizedQuestionVoiceText,
    normalizedOptionVoiceTargets,
  ]);

  const hasPendingVoiceReadyToCommit = pendingVoiceCommitsReady.length > 0;
  const isGeneratingAnyOptionVoice = React.useMemo(
    () => Object.values(isGeneratingOptionVoiceById).some(Boolean),
    [isGeneratingOptionVoiceById]
  );
  const isUploadingAnyOptionVoice = React.useMemo(
    () => Object.values(isUploadingOptionVoiceById).some(Boolean),
    [isUploadingOptionVoiceById]
  );

  const getSourceByScope = React.useCallback((field, optionIndex = null) => {
    const resolvedField = normalizeAnnotationField(field);
    if (resolvedField === ANNOTATION_FIELD.EXPLANATION) {
      return typeof explanationValue === 'string' ? explanationValue : '';
    }
    if (resolvedField === ANNOTATION_FIELD.OPTION) {
      const resolvedOptionIndex = normalizeOptionIndex(optionIndex);
      if (resolvedOptionIndex === null) return '';
      return typeof watchedOptions?.[resolvedOptionIndex]?.text === 'string'
        ? watchedOptions[resolvedOptionIndex].text
        : '';
    }
    return typeof content === 'string' ? content : '';
  }, [content, explanationValue, watchedOptions]);

  const getScopeLabel = React.useCallback((field, optionIndex = null) => {
    const resolvedField = normalizeAnnotationField(field);
    if (resolvedField === ANNOTATION_FIELD.EXPLANATION) {
      return 'Giải thích';
    }
    if (resolvedField === ANNOTATION_FIELD.OPTION) {
      const resolvedOptionIndex = normalizeOptionIndex(optionIndex);
      if (resolvedOptionIndex === null) return 'Đáp án';
      return `Đáp án ${String.fromCharCode(65 + resolvedOptionIndex)}`;
    }
    return 'Nội dung câu hỏi';
  }, []);

  // Đánh dấu đáp án đúng
  const handleMarkCorrect = (index) => {
    const updatedOptions = watchedOptions.map((opt, i) => ({
      ...opt,
      isCorrect: i === index
    }));
    setValue('options', updatedOptions, { shouldValidate: true });
    if (errors.root?.correctOption) {
      clearErrors('root.correctOption');
    }
  };

  // Scroll đến lỗi đầu tiên
  const scrollToFirstError = (errors) => {
    const errorIds = Object.keys(errors);
    if (errorIds.length > 0) {
      const errorField = document.querySelector('.is-invalid, .error-scroll-target, .group-error-target');
      if (errorField) {
        errorField.scrollIntoView({ behavior: 'smooth', block: 'center' });
        errorField.focus({ preventScroll: true });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const onInvalid = (errors) => {
    scrollToFirstError(errors);
  };

  // Cập nhật tốc độ đọc từ UI và khóa trong ngưỡng hợp lệ trước khi gọi API.
  const handleChangeTtsSpeedRate = React.useCallback((event) => {
    setTtsSpeedRate(normalizeTtsSpeedRate(event?.target?.value));
  }, []);

  const handleGenerateVoiceFromContent = React.useCallback(async () => {
    // Chuẩn hóa nội dung trước khi gửi TTS để âm thanh khớp dữ liệu lưu.
    const normalizedContent = normalizeQuestionTextForVoice(content || '');

    if (!normalizedContent) {
      toast.error('Vui lòng nhập nội dung câu hỏi trước khi tạo giọng đọc.');
      return;
    }
    if (normalizedContent.length < 5) {
      toast.error('Nội dung câu hỏi quá ngắn để tạo giọng đọc.');
      return;
    }
    if (!canGenerateVoiceByQuestionId) {
      toast.error('Vui lòng lưu câu hỏi trước khi tạo giọng đọc để dùng ID câu hỏi làm tên file audio.');
      return;
    }

    setIsGeneratingVoice(true);
    try {
      const generated = await generateQuestionVoiceFromText({
        text: normalizedContent,
        questionId: String(draft.id).trim(),
        speedRate: ttsSpeedRate,
      });
      const nextJobId = String(generated?.jobId || '').trim();
      const nextPreviewAudioUrl = String(generated?.previewAudioUrl || '').trim();
      if (!nextJobId) {
        throw new Error('Không nhận được job tạo giọng đọc từ hệ thống.');
      }
      if (!nextPreviewAudioUrl) {
        throw new Error('Không nhận được dữ liệu preview audio từ hệ thống.');
      }

      const normalizedVoiceContent = normalizeQuestionContent(normalizedContent);
      setPendingVoiceJobId(nextJobId);
      setPendingVoicePreviewUrl(nextPreviewAudioUrl);
      setPendingVoiceContent(normalizedVoiceContent);
      setLastGeneratedVoiceContent(normalizedVoiceContent);
      toast.success('Đã tạo preview giọng đọc. File audio sẽ chỉ upload lên S3 khi bấm Lưu câu hỏi.');
    } catch (error) {
      toast.error(error?.message || 'Không thể tạo giọng đọc từ nội dung câu hỏi.');
    } finally {
      setIsGeneratingVoice(false);
    }
  }, [canGenerateVoiceByQuestionId, content, draft?.id, normalizeQuestionTextForVoice, ttsSpeedRate]);

  // Upload audio thủ công cho nội dung câu hỏi, dùng khi có file ghi âm sẵn thay vì tạo TTS.
  const handleUploadVoiceForQuestion = React.useCallback(async (event) => {
    const pickedFile = event?.target?.files?.[0] || null;
    if (!pickedFile) return;

    if (!canGenerateVoiceByQuestionId) {
      toast.error('Vui lòng lưu câu hỏi trước để có ID ổn định khi upload audio.');
      if (event?.target) event.target.value = '';
      return;
    }

    setIsUploadingQuestionVoice(true);
    try {
      const uploaded = await uploadQuestionVoiceFile({
        file: pickedFile,
        questionId: String(draft?.id || '').trim(),
        targetType: 'question',
      });
      setValue('audioKey', uploaded.audioKey, { shouldDirty: true, shouldValidate: false });
      setAudioPreviewState({ audioKey: uploaded.audioKey, audioUrl: uploaded.audioUrl || '' });
      setPendingVoiceJobId('');
      setPendingVoicePreviewUrl('');
      setPendingVoiceContent('');
      setLastGeneratedVoiceContent(normalizedQuestionVoiceText);
      toast.success('Đã upload audio câu hỏi thành công. Hệ thống sẽ lưu audio key khi bấm Lưu câu hỏi.');
    } catch (error) {
      toast.error(error?.message || 'Không thể upload audio câu hỏi.');
    } finally {
      setIsUploadingQuestionVoice(false);
      if (event?.target) event.target.value = '';
    }
  }, [canGenerateVoiceByQuestionId, draft?.id, normalizedQuestionVoiceText, setValue]);

  // Upload audio thủ công cho một đáp án theo optionId để lưu đúng vào trường audioKey của đáp án đó.
  const handleUploadVoiceForOption = React.useCallback(async (optionIndex, event) => {
    const pickedFile = event?.target?.files?.[0] || null;
    if (!pickedFile) return;

    if (!canGenerateVoiceByQuestionId) {
      toast.error('Vui lòng lưu câu hỏi trước để có ID ổn định khi upload audio đáp án.');
      if (event?.target) event.target.value = '';
      return;
    }

    // Dùng snapshot đã chuẩn hóa theo text live hiện tại để tránh lệch khi người dùng vừa chỉnh sửa.
    const latestTargets = normalizedOptionVoiceTargets;
    const target = latestTargets.find((item) => item.optionIndex === optionIndex);
    if (!target?.optionId) {
      toast.error('Không tìm thấy ID đáp án để upload audio.');
      if (event?.target) event.target.value = '';
      return;
    }

    setIsUploadingOptionVoiceById((prev) => ({ ...prev, [target.optionId]: true }));
    try {
      const uploaded = await uploadQuestionVoiceFile({
        file: pickedFile,
        questionId: String(draft?.id || '').trim(),
        targetType: 'option',
        optionId: target.optionId,
      });
      setValue(`options.${optionIndex}.audioKey`, uploaded.audioKey, { shouldDirty: true, shouldValidate: false });
      setValue(`options.${optionIndex}.audioUrl`, uploaded.audioUrl || '', { shouldDirty: false, shouldValidate: false });
      setPendingOptionVoiceById((prev = {}) => {
        const next = { ...prev };
        delete next[target.optionId];
        return next;
      });
      setLastGeneratedOptionVoiceContentById((prev = {}) => ({
        ...prev,
        [target.optionId]: target.normalizedText,
      }));
      setLastGeneratedOptionVoiceContentByIndex((prev = {}) => ({
        ...prev,
        [optionIndex]: target.normalizedText,
      }));
      toast.success(`Đã upload audio cho đáp án ${String.fromCharCode(65 + optionIndex)}.`);
    } catch (error) {
      toast.error(error?.message || 'Không thể upload audio đáp án.');
    } finally {
      setIsUploadingOptionVoiceById((prev = {}) => ({
        ...prev,
        [target.optionId]: false,
      }));
      if (event?.target) event.target.value = '';
    }
  }, [canGenerateVoiceByQuestionId, draft?.id, normalizedOptionVoiceTargets, setValue]);

  // Trả về URL preview phù hợp cho từng đáp án (ưu tiên preview chưa commit).
  // Gắn tham số phiên bản vào URL để buộc browser tải đúng bản audio mới nhất.
  const appendVersionToAudioUrl = React.useCallback((rawUrl, versionToken) => {
    const normalizedUrl = String(rawUrl || '').trim();
    const normalizedVersion = String(versionToken || '').trim();
    if (!normalizedUrl || !normalizedVersion) return normalizedUrl;
    const separator = normalizedUrl.includes('?') ? '&' : '?';
    return `${normalizedUrl}${separator}v=${encodeURIComponent(normalizedVersion)}`;
  }, []);

  // Trả về URL preview phù hợp cho từng đáp án (ưu tiên preview chưa commit).
  const getOptionVoicePreviewUrl = React.useCallback((optionIndex) => {
    const option = watchedOptions?.[optionIndex];
    const optionId = extractPersistedOptionId(option);
    if (!optionId) return '';

    const pendingVoice = pendingOptionVoiceById[optionId];
    if (pendingVoice?.jobId && pendingVoice?.previewAudioUrl) {
      return appendVersionToAudioUrl(pendingVoice.previewAudioUrl, pendingVoice.jobId);
    }

    const optionAudioKey = normalizeAudioKey(option?.audioKey);
    if (!optionAudioKey) return '';
    const resolvedByCdn = buildAudioUrlFromKey(optionAudioKey);
    if (resolvedByCdn) return resolvedByCdn;

    return String(option?.audioUrl || '').trim();
  }, [watchedOptions, pendingOptionVoiceById, appendVersionToAudioUrl]);

  // Kiểm tra preview đáp án có bị cũ do người dùng sửa text sau khi tạo voice hay không.
  const isOptionVoiceOutdatedByIndex = React.useCallback((optionIndex) => {
    const target = normalizedOptionVoiceTargets.find((item) => item.optionIndex === optionIndex);
    if (!target?.optionId) return false;
    const normalizedCurrentText = normalizeVoiceSyncFingerprint(target.normalizedText);
    if (!normalizedCurrentText) return false;
    // Nếu đã có preview pending và text pending khớp text hiện tại, coi như bản mới nhất.
    const pendingVoice = pendingOptionVoiceById[target.optionId];
    if (
      pendingVoice?.jobId
      && normalizeVoiceSyncFingerprint(pendingVoice.normalizedText) === normalizedCurrentText
    ) {
      return false;
    }
    // Ưu tiên baseline theo optionId, fallback sang optionIndex để tránh lệch khi ID tạm thời chưa đồng bộ.
    const lastGeneratedTextById = String(lastGeneratedOptionVoiceContentById[target.optionId] || '').trim();
    const lastGeneratedTextByIndex = String(lastGeneratedOptionVoiceContentByIndex[optionIndex] || '').trim();
    const resolvedLastGeneratedText = lastGeneratedTextById || lastGeneratedTextByIndex;
    if (!resolvedLastGeneratedText) return false;
    // So sánh theo fingerprint để tránh cảnh báo giả do khác biệt dấu câu cuối câu.
    return normalizedCurrentText !== normalizeVoiceSyncFingerprint(resolvedLastGeneratedText);
  }, [
    normalizedOptionVoiceTargets,
    lastGeneratedOptionVoiceContentById,
    lastGeneratedOptionVoiceContentByIndex,
    pendingOptionVoiceById,
  ]);

  // Tạo preview voice cho toàn bộ đáp án hiện có, mỗi đáp án một job riêng theo optionId.
  const handleGenerateVoiceFromAllOptions = React.useCallback(async () => {
    if (!canGenerateVoiceByQuestionId) {
      toast.error('Vui lòng lưu câu hỏi trước để tạo giọng đọc đáp án theo ID ổn định.');
      return;
    }

    // Chỉ xử lý đáp án có optionId bền vững để bảo đảm key S3 đúng cấu trúc.
    // Dùng snapshot đã chuẩn hóa theo text live hiện tại để tránh lệch 1 nhịp trạng thái.
    const latestTargets = normalizedOptionVoiceTargets;
    const missingOptionIdLabels = buildMissingOptionVoiceIdLabels(latestTargets);
    if (missingOptionIdLabels.length > 0) {
      toast.error(`Đáp án ${missingOptionIdLabels.join(', ')} mới thêm hoặc chưa lưu nên chưa có ID để tạo audio. Vui lòng lưu câu hỏi trước rồi tạo giọng đọc lại.`);
      return;
    }

    const optionTargets = latestTargets.filter((item) => item.optionId);
    if (optionTargets.length === 0) {
      toast.error('Không tìm thấy đáp án hợp lệ để tạo giọng đọc.');
      return;
    }

    // Bỏ qua đáp án trống để tránh gọi API không cần thiết.
    const validTargets = optionTargets.filter((item) => String(item.normalizedText || '').trim());
    if (validTargets.length === 0) {
      toast.error('Vui lòng nhập nội dung đáp án trước khi tạo giọng đọc.');
      return;
    }

    const generatingState = {};
    const targetOptionIdSet = new Set(optionTargets.map((item) => item.optionId));
    validTargets.forEach((item) => {
      generatingState[item.optionId] = true;
    });
    setIsGeneratingOptionVoiceById((prev) => ({ ...prev, ...generatingState }));
    // Xóa preview pending cũ của các đáp án đang regenerate để không phát nhầm audio cũ.
    setPendingOptionVoiceById((prev = {}) => Object.fromEntries(
      Object.entries(prev).filter(([optionId]) => !targetOptionIdSet.has(optionId))
    ));

    const nextPendingVoices = {};
    const generatedOptionIds = [];
    const generatedOptionIndexes = [];
    const failedLabels = [];

    // Xử lý tuần tự để hạn chế dồn request TTS trong cùng một thời điểm.
    for (const target of validTargets) {
      try {
        const generated = await generateQuestionVoiceFromText({
          text: target.normalizedText,
          questionId: String(draft.id).trim(),
          targetType: 'option',
          optionId: target.optionId,
          speedRate: ttsSpeedRate,
        });
        const nextJobId = String(generated?.jobId || '').trim();
        const nextPreviewAudioUrl = String(generated?.previewAudioUrl || '').trim();
        if (!nextJobId) {
          throw new Error('Không nhận được job tạo giọng đọc cho đáp án.');
        }
        if (!nextPreviewAudioUrl) {
          throw new Error('Không nhận được dữ liệu preview audio cho đáp án.');
        }

        nextPendingVoices[target.optionId] = {
          jobId: nextJobId,
          previewAudioUrl: nextPreviewAudioUrl,
          normalizedText: target.normalizedText,
        };
        generatedOptionIds.push(target.optionId);
        generatedOptionIndexes.push(target.optionIndex);
      } catch (_) {
        failedLabels.push(String.fromCharCode(65 + target.optionIndex));
      }
    }

    // Chốt baseline theo đúng text đã gửi đi tạo voice ở lần bấm hiện tại.
    // Cách này giúp trạng thái cảnh báo bám chặt theo thao tác người dùng, không lệch do nhịp render trung gian.
    const requestedTextByOptionId = validTargets.reduce((acc, item) => {
      acc[item.optionId] = String(item.normalizedText || '').trim();
      return acc;
    }, {});
    const requestedTextByOptionIndex = validTargets.reduce((acc, item) => {
      acc[item.optionIndex] = String(item.normalizedText || '').trim();
      return acc;
    }, {});

    setPendingOptionVoiceById((prev = {}) => ({ ...prev, ...nextPendingVoices }));
    setLastGeneratedOptionVoiceContentById((prev) => {
      const next = { ...prev };
      generatedOptionIds.forEach((optionId) => {
        next[optionId] = String(requestedTextByOptionId[optionId] || '').trim();
      });
      return next;
    });
    setLastGeneratedOptionVoiceContentByIndex((prev = {}) => {
      const next = { ...prev };
      generatedOptionIndexes.forEach((currentOptionIndex) => {
        next[currentOptionIndex] = String(requestedTextByOptionIndex[currentOptionIndex] || '').trim();
      });
      return next;
    });
    setIsGeneratingOptionVoiceById((prev) => {
      const nextState = { ...prev };
      validTargets.forEach((item) => {
        nextState[item.optionId] = false;
      });
      return nextState;
    });

    const successCount = Object.keys(nextPendingVoices).length;
    const skippedCount = optionTargets.length - validTargets.length;
    if (successCount > 0) {
      const skippedMessage = skippedCount > 0 ? `, bỏ qua ${skippedCount} đáp án trống` : '';
      toast.success(`Đã tạo preview giọng đọc cho ${successCount} đáp án${skippedMessage}.`);
    }
    if (failedLabels.length > 0) {
      toast.error(`Không thể tạo giọng đọc cho đáp án: ${failedLabels.join(', ')}.`);
    }
  }, [canGenerateVoiceByQuestionId, normalizedOptionVoiceTargets, draft?.id, ttsSpeedRate]);

  // Tổng hợp preview đáp án để hiển thị thành một khối riêng ngoài từng hàng đáp án.
  const optionVoicePreviewEntries = React.useMemo(() => (
    normalizedOptionVoiceTargets
      .map((target) => {
        const previewUrl = getOptionVoicePreviewUrl(target.optionIndex);
        if (!previewUrl) return null;

        return {
          optionIndex: target.optionIndex,
          optionLabel: String.fromCharCode(65 + target.optionIndex),
          previewUrl,
          isOutdated: isOptionVoiceOutdatedByIndex(target.optionIndex),
        };
      })
      .filter(Boolean)
  ), [normalizedOptionVoiceTargets, getOptionVoicePreviewUrl, isOptionVoiceOutdatedByIndex]);

  // Lấy đúng element nội dung câu hỏi theo cấu trúc hiện tại.
  const getContentFieldElement = React.useCallback(
    () => document.querySelector('.annotation-content-editable'),
    []
  );

  // Debounce nội dung để kiểm tra trùng lặp
  const category = watch('category');
  const topicNumber = watch('topicNumber');
  const allowedTopicOptions = React.useMemo(
    () => getTopicOptionsByCategory(category),
    [category]
  );
  const allowedTopicValues = React.useMemo(
    () => new Set(allowedTopicOptions.map((topic) => topic.value)),
    [allowedTopicOptions]
  );

  React.useEffect(() => {
    const parsedTopicNumber = Number.parseInt(topicNumber, 10);
    if (!Number.isInteger(parsedTopicNumber)) {
      clearErrors('topicNumber');
      return;
    }

    // Chuyên đề phải nằm trong phạm vi hợp lệ theo lĩnh vực kiến thức đã chọn.
    if (!allowedTopicValues.has(parsedTopicNumber)) {
      setValue('topicNumber', '', { shouldDirty: false, shouldValidate: true });
      setError('topicNumber', {
        type: 'manual',
        message: 'Chuyên đề không phù hợp với lĩnh vực đã chọn.',
      });
      return;
    }

    clearErrors('topicNumber');
  }, [topicNumber, allowedTopicValues, setValue, setError, clearErrors]);
  const debouncedContent = useDebounce(content, 500);
  const debouncedDictionarySearchTerm = useDebounce(dictionarySearchTerm, 300);

  React.useEffect(() => {
    // Khóa tạm để các effect prune không chạy trước khi form hydrate xong.
    startAnnotationHydrationLock();
    setContentAnnotatedTerms(initialAnnotationsByField.content);
    setExplanationAnnotatedTerms(initialAnnotationsByField.explanation);
    setOptionAnnotatedTerms(initialAnnotationsByField.options);
  }, [initialAnnotationsByField, startAnnotationHydrationLock]);

  // Đồng bộ chú thích theo từng vùng nội dung để tránh lệch range sau khi người dùng sửa text.
  React.useEffect(() => {
    setContentAnnotatedTerms((prev) => {
      if (annotationHydrationLockRef.current) return prev;
      const source = typeof content === 'string' ? content : '';
      const next = normalizeAnnotationList(prev, source).filter((item) => {
        const selectedSegment = source.slice(item.startIndex, item.endIndex);
        return normalizeQuestionContent(selectedSegment).toLowerCase() === normalizeQuestionContent(item.term).toLowerCase();
      });
      if (areAnnotationListsEqual(prev, next)) return prev;
      return next;
    });
  }, [content]);

  React.useEffect(() => {
    setExplanationAnnotatedTerms((prev) => {
      if (annotationHydrationLockRef.current) return prev;
      const source = typeof explanationValue === 'string' ? explanationValue : '';
      const next = normalizeAnnotationList(prev, source).filter((item) => {
        const selectedSegment = source.slice(item.startIndex, item.endIndex);
        return normalizeQuestionContent(selectedSegment).toLowerCase() === normalizeQuestionContent(item.term).toLowerCase();
      });
      if (areAnnotationListsEqual(prev, next)) return prev;
      return next;
    });
  }, [explanationValue]);

  React.useEffect(() => {
    setOptionAnnotatedTerms((prev) => {
      if (annotationHydrationLockRef.current) return prev;
      const next = {};
      const optionList = Array.isArray(watchedOptions) ? watchedOptions : [];

      Object.entries(prev).forEach(([key, list]) => {
        const optionIndex = normalizeOptionIndex(key);
        if (optionIndex === null) return;
        const source = typeof optionList[optionIndex]?.text === 'string' ? optionList[optionIndex].text : '';
        const normalized = normalizeAnnotationList(list, source).filter((item) => {
          const selectedSegment = source.slice(item.startIndex, item.endIndex);
          return normalizeQuestionContent(selectedSegment).toLowerCase() === normalizeQuestionContent(item.term).toLowerCase();
        });
        if (normalized.length > 0) {
          next[optionIndex] = normalized;
        }
      });

      const prevKeys = Object.keys(prev);
      const nextKeys = Object.keys(next);
      if (prevKeys.length !== nextKeys.length) return next;
      const hasDiff = nextKeys.some((key) => !areAnnotationListsEqual(prev[key] || [], next[key] || []));
      return hasDiff ? next : prev;
    });
  }, [watchedOptions]);

  // Tải định nghĩa từ điển để hiển thị khi hover lên cụm từ đã chú thích.
  React.useEffect(() => {
    const dictionaryIds = Array.from(
      new Set(
        [
          ...contentAnnotatedTerms,
          ...explanationAnnotatedTerms,
          ...Object.values(optionAnnotatedTerms).flatMap((list) => (Array.isArray(list) ? list : [])),
        ]
          .map((item) => String(item?.dictionaryId || '').trim())
          .filter(Boolean)
      )
    );
    const missingIds = dictionaryIds.filter((id) => !fetchedDictionaryIdsRef.current.has(id));
    if (missingIds.length === 0) return undefined;

    missingIds.forEach((id) => fetchedDictionaryIdsRef.current.add(id));
    let isActive = true;

    Promise.all(
      missingIds.map(async (id) => {
        try {
          const response = await getDictionary(id);
          const payload = response?.data || response || {};
          return {
            id,
            definition: normalizeMultilineContent(payload?.definition || ''),
          };
        } catch (error) {
          return { id, definition: '' };
        }
      })
    ).then((items) => {
      if (!isActive) return;
      setDictionaryDefinitionMap((prev) => {
        const next = { ...prev };
        items.forEach((item) => {
          next[item.id] = item.definition || '';
        });
        return next;
      });
    });

    return () => {
      isActive = false;
    };
  }, [contentAnnotatedTerms, explanationAnnotatedTerms, optionAnnotatedTerms]);

  // Effect kiểm tra trùng lặp
  React.useEffect(() => {
    const checkContent = async () => {
      const normalizedContent = normalizeQuestionContent(debouncedContent);
      const duplicateKey = normalizedContent.toLowerCase();

      // Xóa lỗi ngay lập tức khi bắt đầu gõ
      if (content !== debouncedContent) {
        return;
      }

      // Không check nếu chưa chọn lĩnh vực
      if (!category) {
        return;
      }

      // Chỉ check khi có nội dung đủ dài
      if (!normalizedContent || normalizedContent.length < 5) {
        setContentError('');
        return;
      }

      const toDuplicateOptions = (rawOptions = []) => (
        (Array.isArray(rawOptions) ? rawOptions : [])
          .map((option, index) => {
            const key = option?.key || option?.label || String.fromCharCode(65 + index);
            return {
              key,
              text: normalizeOptionText(option?.text || '', key),
              isCorrect: Boolean(option?.isCorrect),
            };
          })
          .filter((option) => option.text)
      );

      const toOptionFingerprint = (rawOptions = []) => (
        toDuplicateOptions(rawOptions)
          .map((option) => option.text.toLowerCase() + '::' + (option.isCorrect ? '1' : '0'))
          .sort((a, b) => a.localeCompare(b, 'vi'))
          .join('||')
      );

      const currentOptions = questionType === 'multiple-choice' ? toDuplicateOptions(watchedOptions) : [];
      const currentOptionFingerprint = questionType === 'multiple-choice'
        ? toOptionFingerprint(watchedOptions)
        : '';
      const draftDuplicateKey = normalizeQuestionContent(draft?.content || '').toLowerCase();
      const draftOptionFingerprint = questionType === 'multiple-choice'
        ? toOptionFingerprint(draft?.options || [])
        : '';

      // Không check nếu đang edit và dữ liệu so trùng không đổi
      if (
        draft
        && draftDuplicateKey === duplicateKey
        && (questionType !== 'multiple-choice' || draftOptionFingerprint === currentOptionFingerprint)
      ) {
        setContentError('');
        return;
      }

      setIsCheckingContent(true);
      try {
        const excludeId = draft?.id;
        const result = await checkDuplicate(
          normalizedContent,
          questionType,
          category,
          excludeId,
          currentOptions
        );

        if (questionType === 'essay') {
          setContentError(result.exists ? (result.message || 'Câu hỏi này đã tồn tại trong hệ thống.') : '');
        } else {
          // Với trắc nghiệm: kết quả exists=update/exact chỉ là gợi ý gộp, không chặn submit.
          setContentError('');
        }
      } catch (err) {
        console.error('Duplicate check failed', err);
      } finally {
        setIsCheckingContent(false);
      }
    };

    checkContent();
  }, [debouncedContent, questionType, category, draft, content, watchedOptions]);

  // Submit form
  const onSubmit = (data) => {
    // Chuẩn hóa giống backend để dữ liệu hiển thị nhất quán ngay sau khi lưu.
    const normalizedContent = capitalizeFirstCharacter(normalizeQuestionContent(data.content));
    // Dựng lại snapshot text tại đúng thời điểm submit để tránh lệch 1 nhịp state từ contentEditable.
    const normalizedQuestionVoiceTextForSubmit = normalizeQuestionContent(
      normalizeQuestionTextForVoice(data.content || '')
    );
    // Dùng trực tiếp data.options từ submit để xác định commit audio đáp án, không phụ thuộc watch hiện tại.
    const normalizedOptionVoiceTargetsForSubmit = buildNormalizedOptionVoiceTargets(data.options || []);
    const pendingVoiceCommitsForSubmit = data.type === 'multiple-choice'
      ? buildPendingVoiceCommitsBySnapshot({
        questionVoiceText: normalizedQuestionVoiceTextForSubmit,
        optionVoiceTargets: normalizedOptionVoiceTargetsForSubmit,
      })
      : [];
    const canCommitPendingVoice = data.type === 'multiple-choice' && pendingVoiceCommitsForSubmit.length > 0;

    if (isEditing && !hasBusinessChanges && !canCommitPendingVoice) {
      toast.info('Không phát hiện thay đổi để lưu.');
      return;
    }

    if (isCheckingContent) {
      return toast.info('Đang kiểm tra trùng lặp, vui lòng đợi...');
    }

    // Validate đáp án đúng cho trắc nghiệm
    if (data.type === 'multiple-choice') {
      const hasCorrect = data.options.some(o => o.isCorrect);
      if (!hasCorrect) {
        setError('root.correctOption', {
          type: 'manual',
          message: 'Vui lòng chọn một đáp án đúng.'
        });
        const optionsSection = document.getElementById('options-section');
        if (optionsSection) optionsSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }

      const parsedTopicNumber = Number.parseInt(data.topicNumber, 10);
      if (!Number.isInteger(parsedTopicNumber) || !allowedTopicValues.has(parsedTopicNumber)) {
        setError('topicNumber', {
          type: 'manual',
          message: 'Chuyên đề không phù hợp với lĩnh vực đã chọn.',
        });
        return;
      }
    }

    // Validate từ khóa cho tự luận
    if (data.type === 'essay') {
      if (!data.keywords || data.keywords.length === 0) {
        setError('keywords', {
          type: 'manual',
          message: 'Cần ít nhất một từ khóa cho câu hỏi tự luận.'
        });
        const keywordsField = document.querySelector('.tag-list, .tag-input-container');
        if (keywordsField) keywordsField.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }

    // Validate nội dung
    if (!normalizedContent || normalizedContent.length < 10) {
      setError('content', {
        type: 'manual',
        message: 'Nội dung câu hỏi phải có ít nhất 10 ký tự.'
      });
      const contentField = getContentFieldElement();
      if (contentField) contentField.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    // Kiểm tra lỗi nội dung từ trạng thái cục bộ
    if (contentError) {
      const contentField = getContentFieldElement();
      if (contentField) contentField.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const contentAnnotationsForSave = mapAnnotationsToNormalizedContent(
      contentAnnotatedTerms,
      data.content || '',
      normalizedContent
    ).map((item) => ({
      ...item,
      field: ANNOTATION_FIELD.CONTENT,
    }));

    const explanationAnnotationsForSave = data.type === 'multiple-choice'
      ? (() => {
        const explanationSource = typeof data.explanation === 'string' ? data.explanation : '';
        return mapAnnotationsToNormalizedContent(
          explanationAnnotatedTerms,
          explanationSource,
          explanationSource
        ).map((item) => ({
          ...item,
          field: ANNOTATION_FIELD.EXPLANATION,
        }));
      })()
      : [];

    const optionAnnotationsForSave = data.type === 'multiple-choice'
      ? (() => {
        const optionsSource = Array.isArray(data.options) ? data.options : [];
        return Object.entries(optionAnnotatedTerms).flatMap(([key, list]) => {
          const optionIndex = normalizeOptionIndex(key);
          if (optionIndex === null || !Array.isArray(list) || list.length === 0) return [];

          const rawOptionText = typeof optionsSource[optionIndex]?.text === 'string'
            ? optionsSource[optionIndex].text
            : '';
          const normalizedOptionText = normalizeOptionText(
            rawOptionText,
            String.fromCharCode(65 + optionIndex)
          );

          return mapAnnotationsToNormalizedContent(list, rawOptionText, normalizedOptionText).map((item) => ({
            ...item,
            field: ANNOTATION_FIELD.OPTION,
            optionIndex,
          }));
        });
      })()
      : [];

    const annotationsForSave = [
      ...contentAnnotationsForSave,
      ...explanationAnnotationsForSave,
      ...optionAnnotationsForSave,
    ];
    const shouldCommitPendingVoice = data.type === 'multiple-choice' && canCommitPendingVoice;
    const pendingVoiceCommits = shouldCommitPendingVoice ? pendingVoiceCommitsForSubmit : [];
    // Marker nghiệp vụ cho lần commit voice: dùng để backend nhận biết đây là lần tái tạo audio hợp lệ.
    // Marker không phục vụ hiển thị UI, chỉ truyền kèm payload submit để vượt qua guard "không thay đổi".
    const voiceCommitMarker = shouldCommitPendingVoice
      ? pendingVoiceCommits
        .map((item) => `${item.targetType}:${item.optionId || 'question'}:${item.jobId}`)
        .join('|')
      : '';
    const hasQuestionCommit = pendingVoiceCommits.some((item) => item.targetType === 'question');

    if (pendingVoiceJobId && !hasQuestionCommit) {
      toast.info('Nội dung câu hỏi đã thay đổi sau khi tạo giọng đọc, hệ thống sẽ bỏ preview audio này.');
    }
    const droppedOptionVoiceCount = Object.entries(pendingOptionVoiceById || {}).reduce((count, [optionId, pendingItem]) => {
      if (!pendingItem?.jobId) return count;
      const foundCommit = pendingVoiceCommits.some(
        (commitItem) =>
          commitItem.targetType === 'option'
          && commitItem.optionId === String(optionId || '').trim()
      );
      return foundCommit ? count : count + 1;
    }, 0);
    if (droppedOptionVoiceCount > 0) {
      toast.info(`Có ${droppedOptionVoiceCount} preview giọng đọc đáp án đã cũ và sẽ không được lưu.`);
    }

    onSave({
      ...data,
      content: normalizedContent,
      annotations: annotationsForSave,
      pendingVoiceJobId: shouldCommitPendingVoice ? pendingVoiceJobId : '',
      pendingVoiceCommits,
      voiceCommitMarker,
    }, {
      setError,
      resetForm: () => {
        const defaults = createDefaultValues();
        reset({
          ...defaults,
          type: data.type,
            category: data.category,
            topicNumber: data.topicNumber,
            status: data.status,
            isLawUpdating: data.isLawUpdating,
            isPriority: data.isPriority
          });
        setContentAnnotatedTerms([]);
        setExplanationAnnotatedTerms([]);
        setOptionAnnotatedTerms({});
        setPendingVoiceJobId('');
        setPendingVoicePreviewUrl('');
        setPendingVoiceContent('');
        setPendingOptionVoiceById({});
        setIsGeneratingOptionVoiceById({});
        setIsUploadingOptionVoiceById({});
        setIsUploadingQuestionVoice(false);
        setAudioPreviewState({ audioKey: '', audioUrl: '' });
        setLastGeneratedVoiceContent('');
        setLastGeneratedOptionVoiceContentById({});
        setLastGeneratedOptionVoiceContentByIndex({});
        setLiveOptionTextByIndex({});
      }
    });
  };

  // Label cho đáp án A, B, C, D
  const getOptionLabel = (index) => String.fromCharCode(65 + index);

  // Xử lý bôi đen trong các ô contentEditable để gán chú thích theo đúng vùng chọn.
  const handleContentEditableSelection = React.useCallback((event, field = ANNOTATION_FIELD.CONTENT, optionIndex = null) => {
    const container = event.currentTarget;
    const selection = window.getSelection?.();
    if (!container || !selection || selection.rangeCount === 0) {
      setSelectionAction((prev) => ({ ...prev, visible: false }));
      setDictionaryPanelState((prev) => ({ ...prev, visible: false }));
      return;
    }

    const range = selection.getRangeAt(0);
    if (range.collapsed || !container.contains(range.commonAncestorContainer)) {
      setSelectionAction((prev) => ({ ...prev, visible: false }));
      setDictionaryPanelState((prev) => ({ ...prev, visible: false }));
      return;
    }

    const offsets = getSelectionOffsetsInElement(container, range);
    if (!offsets) {
      setSelectionAction((prev) => ({ ...prev, visible: false }));
      setDictionaryPanelState((prev) => ({ ...prev, visible: false }));
      return;
    }

    const contentValue = normalizeEditorText(container.innerText || '');
    const trimmedOffsets = trimSelectionRangeByWhitespace(contentValue, offsets.startIndex, offsets.endIndex);
    if (!trimmedOffsets) {
      setSelectionAction((prev) => ({ ...prev, visible: false }));
      setDictionaryPanelState((prev) => ({ ...prev, visible: false }));
      return;
    }

    const selectedRawText = contentValue.slice(trimmedOffsets.startIndex, trimmedOffsets.endIndex);
    const selectedText = normalizeQuestionContent(selectedRawText);
    if (!selectedText || selectedText.length < 2) {
      setSelectionAction((prev) => ({ ...prev, visible: false }));
      setDictionaryPanelState((prev) => ({ ...prev, visible: false }));
      return;
    }

    const safeWidth = 380;
    const rect = range.getBoundingClientRect();
    const x = Math.max(12, Math.min(rect.right + 8, window.innerWidth - safeWidth));
    const y = Math.max(12, rect.top - 16);

    const normalizedField = normalizeAnnotationField(field);
    setSelectionAction({
      visible: true,
      text: selectedText,
      field: normalizedField,
      optionIndex: normalizedField === ANNOTATION_FIELD.OPTION ? normalizeOptionIndex(optionIndex) : null,
      startIndex: trimmedOffsets.startIndex,
      endIndex: trimmedOffsets.endIndex,
      x,
      y,
    });
    setDictionaryPanelState((prev) => ({ ...prev, visible: false }));
  }, []);

  const handleQuestionContentSelection = React.useCallback((event) => {
    handleContentEditableSelection(event, ANNOTATION_FIELD.CONTENT, null);
  }, [handleContentEditableSelection]);

  const handleOptionSelection = React.useCallback((event, optionIndex) => {
    handleContentEditableSelection(event, ANNOTATION_FIELD.OPTION, optionIndex);
  }, [handleContentEditableSelection]);

  const handleExplanationSelection = React.useCallback((event) => {
    handleContentEditableSelection(event, ANNOTATION_FIELD.EXPLANATION, null);
  }, [handleContentEditableSelection]);

  // Click cụm từ đã chú thích để mở ngay popup chọn chú thích như lúc bôi đen.
  const handleAnnotationTermClick = React.useCallback((payload, field = ANNOTATION_FIELD.CONTENT, optionIndex = null) => {
    const term = normalizeQuestionContent(payload?.term || '');
    if (!term) return;

    const rect = payload?.rect;
    const clickedDictionaryId = String(payload?.dictionaryId || '').trim();
    const startIndex = Number.isInteger(payload?.startIndex) ? payload.startIndex : null;
    const endIndex = Number.isInteger(payload?.endIndex) ? payload.endIndex : null;
    const safeWidth = 380;
    const safePanelHeight = 460;
    const x = Math.max(12, Math.min((Number.isFinite(rect?.right) ? rect.right + 8 : 12), window.innerWidth - safeWidth));
    const y = Math.max(12, Math.min((Number.isFinite(rect?.top) ? rect.top - 16 : 12), window.innerHeight - safePanelHeight));

    setDictionarySearchTerm('');
    setSelectionAction((prev) => ({ ...prev, visible: false }));
    const normalizedField = normalizeAnnotationField(field);
    setDictionaryPanelState({
      visible: true,
      text: term,
      field: normalizedField,
      optionIndex: normalizedField === ANNOTATION_FIELD.OPTION
        ? normalizeOptionIndex(optionIndex)
        : null,
      startIndex,
      endIndex,
      selectedDictionaryId: clickedDictionaryId,
      x,
      y,
    });
  }, []);

  // Mở panel chọn chú thích sau khi người dùng bấm nút nhỏ từ vùng bôi đen.
  const handleOpenDictionarySelectionPanel = React.useCallback(() => {
    if (
      !selectionAction.text ||
      !Number.isInteger(selectionAction.startIndex) ||
      !Number.isInteger(selectionAction.endIndex)
    ) {
      return;
    }

    const safePanelHeight = 460;
    const panelY = Math.max(12, Math.min(selectionAction.y + 36, window.innerHeight - safePanelHeight));

    setDictionarySearchTerm('');
    setDictionaryPanelState({
      visible: true,
      text: selectionAction.text,
      field: selectionAction.field,
      optionIndex: selectionAction.optionIndex,
      startIndex: selectionAction.startIndex,
      endIndex: selectionAction.endIndex,
      selectedDictionaryId: '',
      x: selectionAction.x,
      y: panelY,
    });
    setSelectionAction((prev) => ({ ...prev, visible: false }));
  }, [
    selectionAction.text,
    selectionAction.field,
    selectionAction.optionIndex,
    selectionAction.startIndex,
    selectionAction.endIndex,
    selectionAction.x,
    selectionAction.y,
  ]);

  const handleOpenDictionaryModal = React.useCallback(() => {
    const selectedTerm = dictionaryPanelState.text || selectionAction.text;
    if (!selectedTerm) return;

    setSelectedDictionaryTerm(selectedTerm);
    setSelectedDictionaryRange({
      text: selectedTerm,
      field: normalizeAnnotationField(dictionaryPanelState.field),
      optionIndex: normalizeAnnotationField(dictionaryPanelState.field) === ANNOTATION_FIELD.OPTION
        ? normalizeOptionIndex(dictionaryPanelState.optionIndex)
        : null,
      startIndex: Number.isInteger(dictionaryPanelState.startIndex) ? dictionaryPanelState.startIndex : null,
      endIndex: Number.isInteger(dictionaryPanelState.endIndex) ? dictionaryPanelState.endIndex : null,
    });
    setIsDictionaryModalOpen(true);
    setSelectionAction((prev) => ({ ...prev, visible: false }));
    setDictionaryPanelState((prev) => ({ ...prev, visible: false }));
  }, [
    dictionaryPanelState.text,
    dictionaryPanelState.field,
    dictionaryPanelState.optionIndex,
    dictionaryPanelState.startIndex,
    dictionaryPanelState.endIndex,
    selectionAction.text,
  ]);

  const handleCloseDictionaryModal = React.useCallback(() => {
    setIsDictionaryModalOpen(false);
    setSelectedDictionaryRange({
      startIndex: null,
      endIndex: null,
      text: '',
      field: ANNOTATION_FIELD.CONTENT,
      optionIndex: null,
    });
  }, []);

  // Quản lý danh sách cụm đã chú thích theo từng vùng nội dung.
  const upsertAnnotation = React.useCallback((input) => {
    const field = normalizeAnnotationField(input?.field);
    const optionIndex = field === ANNOTATION_FIELD.OPTION ? normalizeOptionIndex(input?.optionIndex) : null;
    const source = getSourceByScope(field, optionIndex);
    const normalized = normalizeAnnotationItem(input, source);
    if (!normalized) return;

    const upsertInList = (list) => {
      const index = list.findIndex(
        (item) =>
          item.startIndex === normalized.startIndex &&
          item.endIndex === normalized.endIndex
      );

      if (index >= 0) {
        const next = [...list];
        next[index] = {
          ...next[index],
          term: normalized.term,
          dictionaryId: normalized.dictionaryId || next[index]?.dictionaryId || '',
          startIndex: normalized.startIndex,
          endIndex: normalized.endIndex,
        };
        return next.sort((a, b) => (a.startIndex - b.startIndex) || (a.endIndex - b.endIndex));
      }

      return [...list, normalized].sort((a, b) => (a.startIndex - b.startIndex) || (a.endIndex - b.endIndex));
    };

    if (field === ANNOTATION_FIELD.EXPLANATION) {
      setExplanationAnnotatedTerms((prev) => upsertInList(prev));
      return;
    }

    if (field === ANNOTATION_FIELD.OPTION) {
      if (optionIndex === null) return;
      setOptionAnnotatedTerms((prev) => {
        const current = Array.isArray(prev[optionIndex]) ? prev[optionIndex] : [];
        return {
          ...prev,
          [optionIndex]: upsertInList(current),
        };
      });
      return;
    }

    setContentAnnotatedTerms((prev) => upsertInList(prev));
  }, [getSourceByScope]);

  // Xóa chú thích theo đúng vùng đã chọn hiện tại (field + option + range).
  const removeAnnotation = React.useCallback((input) => {
    const field = normalizeAnnotationField(input?.field);
    const optionIndex = field === ANNOTATION_FIELD.OPTION ? normalizeOptionIndex(input?.optionIndex) : null;
    const startIndex = Number.isInteger(input?.startIndex) ? input.startIndex : null;
    const endIndex = Number.isInteger(input?.endIndex) ? input.endIndex : null;
    if (startIndex === null || endIndex === null) return;

    const removeInList = (list) =>
      (Array.isArray(list) ? list : []).filter(
        (item) => !(item.startIndex === startIndex && item.endIndex === endIndex)
      );

    if (field === ANNOTATION_FIELD.EXPLANATION) {
      setExplanationAnnotatedTerms((prev) => removeInList(prev));
      return;
    }

    if (field === ANNOTATION_FIELD.OPTION) {
      if (optionIndex === null) return;
      setOptionAnnotatedTerms((prev) => {
        const current = Array.isArray(prev[optionIndex]) ? prev[optionIndex] : [];
        return {
          ...prev,
          [optionIndex]: removeInList(current),
        };
      });
      return;
    }

    setContentAnnotatedTerms((prev) => removeInList(prev));
  }, []);

  const handleCreateDictionary = React.useCallback(async (payload) => {
    try {
      const response = await createDictionary(payload);
      const created = response?.data || null;
      const queuedApprovalRequestId = String(response?.approvalRequest?.requestId || '').trim();
      const createdId = String(created?.id || '').trim();
      const createdDefinition = normalizeMultilineContent(created?.definition || payload?.definition || '');
      if (createdId) {
        fetchedDictionaryIdsRef.current.add(createdId);
        setDictionaryDefinitionMap((prev) => ({
          ...prev,
          [createdId]: createdDefinition,
        }));
      }
      const selectedText = normalizeQuestionContent(selectedDictionaryRange.text || payload.term);
      const hasValidRange = Number.isInteger(selectedDictionaryRange.startIndex) && Number.isInteger(selectedDictionaryRange.endIndex);

      if (hasValidRange) {
        upsertAnnotation({
          term: selectedText,
          dictionaryId: created?.id || '',
          field: selectedDictionaryRange.field,
          optionIndex: selectedDictionaryRange.optionIndex,
          startIndex: selectedDictionaryRange.startIndex,
          endIndex: selectedDictionaryRange.endIndex,
        });
        if (queuedApprovalRequestId) {
          toast.success(`Đã tạo chú thích cho cụm từ "${selectedText}" trên test và gửi duyệt production.`);
        } else {
          toast.success(`Đã tạo chú thích cho cụm từ "${selectedText}".`);
        }
      } else {
        if (queuedApprovalRequestId) {
          toast.success(`Đã tạo mục từ "${created?.term || payload.term}" trên test và gửi duyệt production.`);
        } else {
          toast.success(`Đã tạo mục từ "${created?.term || payload.term}".`);
        }
      }

      setIsDictionaryModalOpen(false);
      setSelectedDictionaryRange({
        startIndex: null,
        endIndex: null,
        text: '',
        field: ANNOTATION_FIELD.CONTENT,
        optionIndex: null,
      });
    } catch (error) {
      toast.error(error.message || 'Không thể tạo chú thích từ điển.');
    }
  }, [
    selectedDictionaryRange.text,
    selectedDictionaryRange.field,
    selectedDictionaryRange.optionIndex,
    selectedDictionaryRange.startIndex,
    selectedDictionaryRange.endIndex,
    upsertAnnotation,
  ]);

  const getSuggestionScore = React.useCallback((item, selectedText) => {
    const normalizedSelected = normalizeQuestionContent(selectedText).toLowerCase();
    const normalizedTerm = normalizeQuestionContent(item?.term || '').toLowerCase();
    const normalizedDefinition = normalizeQuestionContent(item?.definition || '').toLowerCase();

    if (!normalizedSelected || !normalizedTerm) return 99;
    if (normalizedTerm === normalizedSelected) return 0;
    if (normalizedTerm.startsWith(normalizedSelected)) return 1;
    if (normalizedTerm.includes(normalizedSelected)) return 2;
    if (normalizedDefinition.includes(normalizedSelected)) return 3;
    return 10;
  }, []);
  const ensureSelectedSuggestionVisible = React.useCallback(async (items = []) => {
    const selectedDictionaryId = String(selectedDictionaryIdForPanel || '').trim();
    const selectedTerm = normalizedSelectedTermForPanel;
    const sourceItems = Array.isArray(items) ? items : [];
    let pinnedItem = null;

    if (selectedDictionaryId) {
      pinnedItem = sourceItems.find((item) => String(item?.id || '').trim() === selectedDictionaryId) || null;
      if (!pinnedItem) {
        pinnedItem = dictionarySuggestionCacheRef.current.get(selectedDictionaryId) || null;
      }

      if (!pinnedItem) {
        try {
          const response = await getDictionary(selectedDictionaryId);
          const payload = response?.data || response || {};
          const normalizedId = String(payload?.id || payload?._id || '').trim();
          if (normalizedId) {
            pinnedItem = {
              ...payload,
              id: normalizedId,
              term: normalizeQuestionContent(payload?.term || ''),
              definition: normalizeMultilineContent(payload?.definition || ''),
            };
            dictionarySuggestionCacheRef.current.set(normalizedId, pinnedItem);
          }
        } catch (error) {
          pinnedItem = null;
        }
      }
    } else if (selectedTerm) {
      pinnedItem = sourceItems.find(
        (item) => normalizeQuestionContent(item?.term || '').toLowerCase() === selectedTerm
      ) || null;
    }

    if (!pinnedItem) return sourceItems.slice(0, 40);
    const pinnedId = String(pinnedItem?.id || '').trim();
    const orderedItems = [
      pinnedItem,
      ...sourceItems.filter((item) => {
        if (pinnedId) return String(item?.id || '').trim() !== pinnedId;
        return normalizeQuestionContent(item?.term || '').toLowerCase() !== selectedTerm;
      }),
    ];
    return orderedItems.slice(0, 40);
  }, [selectedDictionaryIdForPanel, normalizedSelectedTermForPanel]);

  const handleUseExistingDictionary = React.useCallback((item) => {
    if (
      !item?.id ||
      !dictionaryPanelState.text ||
      !Number.isInteger(dictionaryPanelState.startIndex) ||
      !Number.isInteger(dictionaryPanelState.endIndex)
    ) {
      return;
    }

    const clickedDictionaryId = String(item?.id || '').trim();
    const currentDictionaryId = selectedDictionaryIdForPanel;
    if (clickedDictionaryId && currentDictionaryId && clickedDictionaryId === currentDictionaryId) {
      removeAnnotation({
        field: dictionaryPanelState.field,
        optionIndex: dictionaryPanelState.optionIndex,
        startIndex: dictionaryPanelState.startIndex,
        endIndex: dictionaryPanelState.endIndex,
      });
      toast.success(`Đã bỏ chú thích cho cụm từ "${dictionaryPanelState.text}".`);
      setSelectionAction((prev) => ({ ...prev, visible: false }));
      setDictionaryPanelState((prev) => ({ ...prev, visible: false }));
      return;
    }

    upsertAnnotation({
      term: dictionaryPanelState.text,
      dictionaryId: item.id,
      field: dictionaryPanelState.field,
      optionIndex: dictionaryPanelState.optionIndex,
      startIndex: dictionaryPanelState.startIndex,
      endIndex: dictionaryPanelState.endIndex,
    });
    const dictionaryId = String(item?.id || '').trim();
    if (dictionaryId) {
      fetchedDictionaryIdsRef.current.add(dictionaryId);
      setDictionaryDefinitionMap((prev) => ({
        ...prev,
        [dictionaryId]: normalizeMultilineContent(item?.definition || ''),
      }));
    }
    toast.success(`Đã gán chú thích cho cụm từ "${dictionaryPanelState.text}".`);
    setSelectionAction((prev) => ({ ...prev, visible: false }));
    setDictionaryPanelState((prev) => ({ ...prev, visible: false }));
  }, [
    dictionaryPanelState.text,
    dictionaryPanelState.field,
    dictionaryPanelState.optionIndex,
    dictionaryPanelState.startIndex,
    dictionaryPanelState.endIndex,
    selectedDictionaryIdForPanel,
    removeAnnotation,
    upsertAnnotation,
  ]);

  // Tải danh sách chú thích có sẵn. Có thể chọn tự do và dùng search theo nhu cầu.
  React.useEffect(() => {
    if (!dictionaryPanelState.visible) {
      setDictionarySuggestions([]);
      setDictionarySuggestionError('');
      setIsLoadingSuggestions(false);
      return undefined;
    }

    let isActive = true;

    const loadDictionarySuggestions = async () => {
      setIsLoadingSuggestions(true);
      setDictionarySuggestionError('');

      try {
        const searchText = normalizeQuestionContent(debouncedDictionarySearchTerm);
        const response = searchText
          ? await fetchDictionaries({ search: searchText })
          : await fetchDictionaries();
        const items = Array.isArray(response?.data) ? response.data : [];

        const rankedItems = searchText
          ? items
            .map((item) => ({
              ...item,
              score: getSuggestionScore(item, searchText),
            }))
            .sort((a, b) => {
              if (a.score !== b.score) return a.score - b.score;
              return String(a.term || '').localeCompare(String(b.term || ''), 'vi');
            })
          : items;

        if (isActive) {
          // Luôn giữ chú thích đang gắn trong danh sách để có thể ưu tiên hiển thị lên đầu.
          const visibleItems = await ensureSelectedSuggestionVisible(rankedItems);
          if (!isActive) return;
          setDictionarySuggestions(visibleItems);
        }
      } catch (error) {
        if (isActive) {
          setDictionarySuggestions([]);
          setDictionarySuggestionError('Không thể tải danh sách chú thích có sẵn.');
        }
      } finally {
        if (isActive) {
          setIsLoadingSuggestions(false);
        }
      }
    };

    loadDictionarySuggestions();

    return () => {
      isActive = false;
    };
  }, [dictionaryPanelState.visible, debouncedDictionarySearchTerm, getSuggestionScore, ensureSelectedSuggestionVisible]);

  // Chỉ ẩn popup khi click ra ngoài popup.
  React.useEffect(() => {
    if (!selectionAction.visible && !dictionaryPanelState.visible) return undefined;

    const handlePointerDown = (event) => {
      if (actionMenuRef.current?.contains(event.target)) return;
      setSelectionAction((prev) => ({ ...prev, visible: false }));
      setDictionaryPanelState((prev) => ({ ...prev, visible: false }));
    };

    document.addEventListener('mousedown', handlePointerDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [selectionAction.visible, dictionaryPanelState.visible]);

  return (
    <form className="question-form-container" onSubmit={handleSubmit(onSubmit, onInvalid)}>
      {/* Header */}
      <div className="question-form-header">
        <div>
          <h2>
            {isEditing ? 'Chỉnh sửa câu hỏi' : 'Tạo câu hỏi mới'}
            {isEditing && <EditModeBadge />}
          </h2>
          <p className="text-muted">Nhập thông tin câu hỏi, đáp án và giải thích chi tiết.</p>
        </div>
        <div className="d-flex gap-2 align-items-center hide-on-mobile">
          <button
            type="button"
            className="btn-preview d-flex align-items-center gap-2"
            onClick={() => setShowPreview(true)}
          >
            Xem trước
          </button>
          {isEditing && (
            <button
              type="button"
              className="btn-preview d-flex align-items-center gap-2"
              disabled={!canSyncExamHistories}
              title={syncExamHistoryTooltip}
              onClick={onSyncExamHistories}
            >
              {isSyncingExamHistories ? 'Đang đồng bộ...' : 'Cập nhật lịch sử thi'}
            </button>
          )}
          <button type="button" className="btn-cancel" onClick={onCancel} disabled={isSaving}>
            Hủy
          </button>
          <button
            type="submit"
            className="btn-save d-flex align-items-center gap-2"
            disabled={isSaving || !!contentError || (isEditing && !hasBusinessChanges && !hasPendingVoiceReadyToCommit)}
          >
            {isSaving ? 'Đang lưu...' : <><FiSave /> Lưu câu hỏi</>}
          </button>
        </div>
      </div>

      {/* Mobile Sticky Actions */}
      <div className="mobile-sticky-actions">
        <button
          type="button"
          className="mobile-action-btn secondary"
          onClick={() => setShowPreview(true)}
          title="Xem trước"
        >
          <FiBook size={20} />
          <span>Xem</span>
        </button>
        <button
          type="button"
          className="mobile-action-btn secondary"
          onClick={onCancel}
          disabled={isSaving}
          title="Hủy bỏ"
        >
          <span>Hủy</span>
        </button>
        <button
          type="submit"
          className="mobile-action-btn primary"
          disabled={isSaving || !!contentError || (isEditing && !hasBusinessChanges && !hasPendingVoiceReadyToCommit)}
        >
          {isSaving ? <span className="spinner-border spinner-border-sm" /> : <FiSave size={20} />}
          <span>{isSaving ? 'Lưu...' : 'Lưu'}</span>
        </button>
      </div>

      {/* 1. Cấu hình loại và lĩnh vực */}
      <div className="question-form-card mb-4 bounce-in">
        <div className="card-section-title">Cấu hình chung</div>
        <div className="row g-4">
          <div className="col-md-5">
            <label className="form-label small fw-bold text-uppercase text-secondary">Loại câu hỏi</label>
            <div className="type-toggle-group">
              <button
                type="button"
                className={`type-btn ${questionType === 'multiple-choice' ? 'active' : ''}`}
                onClick={() => setValue('type', 'multiple-choice')}
              >
                Trắc nghiệm
              </button>
              <button
                type="button"
                className={`type-btn ${questionType === 'essay' ? 'active' : ''}`}
                onClick={() => setValue('type', 'essay')}
              >
                Tự luận
              </button>
            </div>
          </div>
          <div className="col-md-7">
            <label className="form-label small fw-bold text-uppercase text-secondary">Lĩnh vực kiến thức <span className="text-danger">*</span></label>
            <Controller
              name="category"
              control={control}
              rules={{ required: 'Vui lòng chọn lĩnh vực kiến thức' }}
              render={({ field }) => (
                <div className={`category-select-group ${errors.category ? 'group-error-target' : ''}`}>
                  <button
                    type="button"
                    className={`category-card ${field.value === 'CO_SO' ? 'active' : ''} ${errors.category ? 'border-danger' : ''}`}
                    onClick={() => field.onChange('CO_SO')}
                  >
                    <div className="cat-icon-box bg-blue-100 text-blue-600">
                      <FiBook />
                    </div>
                    <div className="cat-info">
                      <span className="cat-title">Cơ sở</span>
                      <span className="cat-desc">Lý thuyết nền tảng</span>
                    </div>
                    {field.value === 'CO_SO' && <div className="check-circle"><FiCheck /></div>}
                  </button>

                  <button
                    type="button"
                    className={`category-card ${field.value === 'CHUYEN_MON' ? 'active' : ''} ${errors.category ? 'border-danger' : ''}`}
                    onClick={() => field.onChange('CHUYEN_MON')}
                  >
                    <div className="cat-icon-box bg-orange-100 text-orange-600">
                      <FiZap />
                    </div>
                    <div className="cat-info">
                      <span className="cat-title">Chuyên môn</span>
                      <span className="cat-desc">Kỹ năng nâng cao</span>
                    </div>
                    {field.value === 'CHUYEN_MON' && <div className="check-circle"><FiCheck /></div>}
                  </button>
                </div>
              )}
            />
            {errors.category && (
              <div className="error-text d-flex align-items-center gap-1 mt-2">
                <FiAlertCircle /> {errors.category.message}
              </div>
            )}
          </div>

          <div className="col-12">
            <label className="form-label small fw-bold text-uppercase text-secondary">Chuyên đề</label>
            <Controller
              name="topicNumber"
              control={control}
              rules={{ required: 'Vui lòng chọn chuyên đề cho câu hỏi.' }}
              render={({ field }) => (
                <select
                  className={`topic-select ${errors.topicNumber ? 'is-invalid' : ''}`}
                  value={field.value ?? ''}
                  onChange={(event) => field.onChange(event.target.value ? Number(event.target.value) : '')}
                >
                  <option value="" disabled>Chọn chuyên đề</option>
                  {allowedTopicOptions.map((topic) => (
                    <option key={topic.value} value={topic.value}>{topic.label}</option>
                  ))}
                </select>
              )}
            />
            {errors.topicNumber && (
              <div className="error-text d-flex align-items-center gap-1 mt-2">
                <FiAlertCircle /> {errors.topicNumber.message}
              </div>
            )}
          </div>

          {/* Cờ đánh dấu câu hỏi */}
          <div className="col-12">
            <label className="form-label small fw-bold text-uppercase text-secondary">Trạng thái</label>
            <Controller
              name="status"
              control={control}
              render={({ field }) => (
                <select
                  className="topic-select"
                  value={field.value || 'active'}
                  onChange={(event) => field.onChange(String(event.target.value || 'active'))}
                >
                  {QUESTION_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              )}
            />
          </div>

          <div className="col-12 mt-3 pt-3 border-top">
            <div className="question-flag-list">
              {questionFlags.map((flag) => (
                <div className="question-flag-row" key={flag.name}>
                  <label className="question-flag-label" htmlFor={flag.id}>
                    {flag.label}
                  </label>
                  <Controller
                    name={flag.name}
                    control={control}
                    render={({ field }) => (
                      <input
                        className="question-flag-switch form-check-input ms-0"
                        type="checkbox"
                        role="switch"
                        id={flag.id}
                        checked={Boolean(field.value)}
                        onChange={(e) => field.onChange(e.target.checked)}
                      />
                    )}
                  />
                  <span className={`question-flag-state ${flag.isActive ? flag.activeClass : 'text-muted'}`}>
                    {flag.isActive ? flag.activeText : 'Bình thường'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Nội dung câu hỏi */}
      <div className="question-form-card mb-4 bounce-in delay-1">
        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
          <div className="card-section-title d-flex align-items-center gap-2 mb-0">
            Nội dung câu hỏi <span className="text-danger">*</span>
          </div>
          {questionType === 'multiple-choice' && (
            <div className="question-tts-action-group">
              <label htmlFor="questionTtsSpeedRate" className="question-tts-speed-label">
                Tốc độ đọc
              </label>
              <select
                id="questionTtsSpeedRate"
                className="form-select form-select-sm question-tts-speed-select"
                value={ttsSpeedRate}
                onChange={handleChangeTtsSpeedRate}
                disabled={isGeneratingVoice || isGeneratingAnyOptionVoice || isUploadingQuestionVoice || isUploadingAnyOptionVoice}
              >
                {TTS_SPEED_OPTIONS.map((speedValue) => (
                  <option key={`tts-speed-${speedValue}`} value={speedValue}>
                    {`${speedValue.toFixed(1)}x`}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-2"
                onClick={handleGenerateVoiceFromContent}
                disabled={isGeneratingVoice || isUploadingQuestionVoice}
              >
                <FiVolume2 />
                {isGeneratingVoice ? 'Đang tạo giọng đọc...' : 'Tạo giọng đọc tự động'}
              </button>
              <label className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-2 mb-0">
                <FiUpload />
                {isUploadingQuestionVoice ? 'Đang upload audio...' : 'Import file voice'}
                <input
                  type="file"
                  accept=".mp3,.wav,.aac,.m4a,.ogg,.webm,audio/*"
                  className="d-none"
                  onChange={handleUploadVoiceForQuestion}
                  disabled={!canGenerateVoiceByQuestionId || isUploadingQuestionVoice}
                />
              </label>
            </div>
          )}
        </div>
        <Controller
          name="content"
          control={control}
          rules={{ required: 'Nội dung câu hỏi là bắt buộc' }}
          render={({ field }) => (
            <AnnotatedContentEditor
              value={field.value || ''}
              annotations={contentAnnotatedTerms}
              dictionaryDefinitions={dictionaryDefinitionMap}
              placeholder="Nhập nội dung câu hỏi..."
              isInvalid={Boolean(errors.content || contentError)}
              onChange={field.onChange}
              onSelect={handleQuestionContentSelection}
              onAnnotationClick={(payload) => handleAnnotationTermClick(payload, ANNOTATION_FIELD.CONTENT, null)}
            />
          )}
        />
        {(errors.content || contentError) && (
          <div className="error-text d-flex align-items-center gap-1 mt-2 text-danger">
            <FiAlertCircle /> {errors.content?.message || contentError}
          </div>
        )}

        {questionType === 'multiple-choice' && !canGenerateVoiceByQuestionId && (
          <div className="form-text small mt-2">
            Hãy lưu câu hỏi trước để hệ thống cấp ID, sau đó mới có thể tạo audio với tên file theo ID câu hỏi.
          </div>
        )}

        {questionType === 'multiple-choice' && canGenerateVoiceByQuestionId && isVoiceOutdated && (
          <div className="form-text small mt-2 text-warning">
            Nội dung câu hỏi đã thay đổi sau lần tạo giọng đọc gần nhất. Bạn nên tạo lại audio để đồng bộ.
          </div>
        )}

        {questionType === 'multiple-choice' && (
          <div className="form-text small mt-2">
            Tốc độ đọc hiện tại là {ttsSpeedRate.toFixed(1)}x và sẽ áp dụng cho cả giọng đọc nội dung lẫn giọng đọc đáp án.
          </div>
        )}

        {questionType === 'multiple-choice' && audioPreviewUrl && (
          <div className="question-voice-preview mt-3">
            <audio controls preload="none" src={audioPreviewUrl} className="question-voice-preview-audio">
              Trình duyệt không hỗ trợ phát audio.
            </audio>
          </div>
        )}
      </div>

      {/* 3. Thông tin chi tiết cho tự luận */}
      {questionType === 'essay' && (
        <div className="question-form-card mb-4 bounce-in delay-2">
          <div className="card-section-title">Thông tin chi tiết</div>
          <div className="row g-4">
            <div className="col-md-6">
              <label className="form-label small fw-bold text-uppercase text-secondary">Từ khóa (Keywords)<span className="text-danger">*</span></label>
              <Controller
                name="keywords"
                control={control}
                render={({ field }) => (
                  <TagInput
                    value={field.value}
                    onChange={field.onChange}
                    placeholder='Nhập từ khóa và nhấn Enter...'
                    isInvalid={!!errors.keywords}
                    className={errors.keywords ? 'is-invalid' : ''}
                  />
                )}
              />
              <div className="form-text small mt-1">Nhập từ khóa và nhấn Enter hoặc dấu phẩy để thêm.</div>
              {errors.keywords && (
                <div className="text-danger small mt-1">
                  <FiAlertCircle className="me-1" />
                  {errors.keywords.message}
                </div>
              )}
            </div>

            {/* Toggle kiểm duyệt */}
            <div className="col-12">
              <div className="form-check form-switch d-flex align-items-center gap-2 ps-0">
                <label className="form-check-label small fw-bold text-uppercase text-secondary mb-0 me-3" htmlFor="verifySwitch">
                  Trạng thái kiểm duyệt
                </label>
                <Controller
                  name="isVerified"
                  control={control}
                  render={({ field }) => (
                    <input
                      className="form-check-input ms-0"
                      type="checkbox"
                      role="switch"
                      id="verifySwitch"
                      checked={field.value}
                      onChange={(e) => field.onChange(e.target.checked)}
                      style={{ width: '3em', height: '1.5em', cursor: 'pointer' }}
                    />
                  )}
                />
                <span className={`ms-2 fw-bold ${watch('isVerified') ? 'text-success' : 'text-muted'}`}>
                  {watch('isVerified') ? 'Đã kiểm duyệt' : 'Chưa kiểm duyệt'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. Đáp án và giải thích cho trắc nghiệm */}
      {questionType === 'multiple-choice' && (
        <>
          <div className="question-form-card mb-4 bounce-in delay-2" id="options-section">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <div className="card-section-title mb-0">Các đáp án lựa chọn</div>
              <div className="d-flex align-items-center gap-2 flex-wrap justify-content-end">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-2"
                  onClick={handleGenerateVoiceFromAllOptions}
                  disabled={!canGenerateVoiceByQuestionId || isGeneratingAnyOptionVoice || isUploadingAnyOptionVoice}
                  title={canGenerateVoiceByQuestionId
                    ? 'Tạo preview giọng đọc cho tất cả đáp án hiện có'
                    : 'Vui lòng lưu câu hỏi trước để có ID ổn định cho file audio đáp án'}
                >
                  <FiVolume2 />
                  {isGeneratingAnyOptionVoice ? 'Đang tạo giọng đáp án...' : 'Tạo giọng đọc tất cả đáp án'}
                </button>
                {errors.root?.correctOption && (
                  <div className="error-text d-flex align-items-center gap-1 text-danger error-scroll-target">
                    <FiAlertCircle /> {errors.root.correctOption.message}
                  </div>
                )}
              </div>
            </div>

            {/* Danh sách đáp án có thể kéo thả */}
            <div className="question-options-stack">
              {fields.map((field, index) => (
                <React.Fragment key={field.fieldKey || field.id}>
                  <Controller
                    name={`options.${index}._id`}
                    control={control}
                    render={({ field: hiddenField }) => (
                      <input {...hiddenField} type="hidden" />
                    )}
                  />
                  <Controller
                    name={`options.${index}.id`}
                    control={control}
                    render={({ field: hiddenField }) => (
                      <input {...hiddenField} type="hidden" />
                    )}
                  />
                  <Controller
                    name={`options.${index}.audioKey`}
                    control={control}
                    render={({ field: hiddenField }) => (
                      <input {...hiddenField} type="hidden" />
                    )}
                  />
                  <Controller
                    name={`options.${index}.audioUrl`}
                    control={control}
                    render={({ field: hiddenField }) => (
                      <input {...hiddenField} type="hidden" />
                    )}
                  />
                  <DraggableOption
                    field={field}
                    index={index}
                    moveOption={moveOption}
                    control={control}
                    errors={errors}
                    watchedOptions={watchedOptions}
                    handleMarkCorrect={handleMarkCorrect}
                    getOptionLabel={getOptionLabel}
                    onRemove={handleRemoveOption}
                    canRemove={fields.length > 2}
                    onTextSelection={handleOptionSelection}
                    annotations={optionAnnotatedTerms[index]}
                    dictionaryDefinitions={dictionaryDefinitionMap}
                    onLiveTextChange={handleOptionLiveTextChange}
                    onAnnotationClick={(payload, optionIndex) => handleAnnotationTermClick(payload, ANNOTATION_FIELD.OPTION, optionIndex)}
                  />
                </React.Fragment>
              ))}
            </div>

            {!canGenerateVoiceByQuestionId && (
              <div className="form-text small mt-2">
                Hãy lưu câu hỏi trước để hệ thống cấp ID, sau đó mới có thể tạo audio đáp án theo ID từng đáp án.
              </div>
            )}

            {canGenerateVoiceByQuestionId && optionVoiceTargetsMissingIdLabels.length > 0 && (
              <div className="form-text small text-warning mt-2">
                Đáp án {optionVoiceTargetsMissingIdLabels.join(', ')} mới thêm hoặc chưa lưu nên chưa thể tạo/import audio. Hãy lưu câu hỏi trước để hệ thống cấp ID cho đáp án.
              </div>
            )}

            {canGenerateVoiceByQuestionId && normalizedOptionVoiceTargets.some((item) => item.optionId) && (
              <div className="option-voice-preview-panel mt-3">
                <div className="option-voice-preview-title">Import file voice đáp án</div>
                <div className="option-voice-preview-list">
                  {normalizedOptionVoiceTargets.map((target) => {
                    if (!target?.optionId) return null;
                    const isUploading = Boolean(isUploadingOptionVoiceById[target.optionId]);
                    return (
                      <div key={`option-upload-${target.optionId}`} className="option-voice-preview-item">
                        <div className="option-voice-preview-item-label">
                          Đáp án {String.fromCharCode(65 + target.optionIndex)}
                        </div>
                        <label className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-2 mb-0">
                          <FiUpload />
                          {isUploading ? 'Đang upload audio...' : 'Import file voice'}
                          <input
                            type="file"
                            accept=".mp3,.wav,.aac,.m4a,.ogg,.webm,audio/*"
                            className="d-none"
                            onChange={(event) => handleUploadVoiceForOption(target.optionIndex, event)}
                            disabled={isUploading}
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {optionVoicePreviewEntries.length > 0 && (
              <div className="option-voice-preview-panel mt-3">
                <div className="option-voice-preview-title">Preview giọng đọc đáp án</div>
                <div className="option-voice-preview-list">
                  {optionVoicePreviewEntries.map((entry) => (
                    <div key={`option-voice-${entry.optionIndex}`} className="option-voice-preview-item">
                      <div className="option-voice-preview-item-label">Đáp án {entry.optionLabel}</div>
                      <audio controls preload="none" src={entry.previewUrl} className="option-voice-preview-audio">
                        Trình duyệt không hỗ trợ phát audio.
                      </audio>
                      {entry.isOutdated && (
                        <div className="form-text small text-warning mt-1">
                          Đáp án đã thay đổi sau lần tạo giọng đọc gần nhất. Bạn nên tạo lại audio.
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {totalOptionAnnotationCount > 0 && (
              <div className="form-text small mt-2">
                Đã chú thích đáp án: {totalOptionAnnotationCount} cụm từ ({optionAnnotationSummary}).
              </div>
            )}

            {/* Nút thêm đáp án */}
            <div className="d-flex justify-content-center mt-3">
              <button
                type="button"
                className="btn-add-option"
                onClick={handleAddOption}
              >
                <FiPlus /> Thêm đáp án khác
              </button>
            </div>
          </div>

          {/* Giải thích */}
          <div className="question-form-card bounce-in delay-3">
            <div className="card-section-title">Giải thích & Tham khảo</div>

            <div className="form-group mb-4">
              <label className="form-label small fw-bold text-secondary">GIẢI THÍCH CHI TIẾT</label>
              <Controller
                name="explanation"
                control={control}
                render={({ field }) => (
                  <AnnotatedContentEditor
                    value={field.value || ''}
                    annotations={explanationAnnotatedTerms}
                    dictionaryDefinitions={dictionaryDefinitionMap}
                    className="form-control modern-input bg-light-blue annotation-content-editable explanation-annotation-editor"
                    placeholder="Giải thích vì sao đáp án này đúng..."
                    isInvalid={false}
                    onChange={field.onChange}
                    onSelect={handleExplanationSelection}
                    onAnnotationClick={(payload) => handleAnnotationTermClick(payload, ANNOTATION_FIELD.EXPLANATION, null)}
                  />
                )}
              />
            </div>

            <div className="form-group">
              <label className="form-label small fw-bold text-secondary">YOUTUBE URL (VIDEO)</label>
              <Controller
                name="youtubeUrl"
                control={control}
                render={({ field }) => (
                  <input {...field} type="text" className="form-control modern-input" placeholder="https://youtube.com/..." />
                )}
              />
            </div>

            <div className="form-group mt-3">
              <label className="form-label small fw-bold text-secondary">AUDIO KEY (S3)</label>
              <Controller
                name="audioKey"
                control={control}
                render={({ field }) => (
                  <>
                    <input
                      {...field}
                      type="text"
                      readOnly
                      className="form-control modern-input"
                      placeholder="voices/questions/<questionId>/<questionId>.mp3"
                    />
                    <div className="form-text small mt-1">
                      {pendingVoiceJobId
                        ? 'Đã có preview giọng đọc. Hệ thống sẽ upload lên S3 và tự cập nhật audio key khi bấm Lưu câu hỏi.'
                        : (resolvedAudioKeyForDisplay
                          ? 'Audio key được hệ thống quản lý tự động.'
                          : 'Chưa có audio key. Hệ thống sẽ tự cập nhật sau khi tạo giọng đọc và lưu câu hỏi.')}
                    </div>
                  </>
                )}
              />
            </div>
          </div>
        </>
      )}

      {/* Modal xem trước */}
      {showPreview && (
        <QuestionPreviewModal
          question={{ ...draft, ...watch() }}
          onClose={() => setShowPreview(false)}
        />
      )}

      {selectionAction.visible && (
        <button
          ref={actionMenuRef}
          type="button"
          className="dictionary-selection-trigger"
          style={{ top: `${selectionAction.y}px`, left: `${selectionAction.x}px` }}
          onClick={handleOpenDictionarySelectionPanel}
        >
          <FiBookOpen />
          <span>Thêm chú thích</span>
        </button>
      )}

      {dictionaryPanelState.visible && (
        <div
          ref={actionMenuRef}
          className="dictionary-selection-panel"
          style={{ top: `${dictionaryPanelState.y}px`, left: `${dictionaryPanelState.x}px` }}
        >
          <div className="dictionary-selection-panel-header">
            <FiBookOpen />
            <span>
              {getScopeLabel(dictionaryPanelState.field, dictionaryPanelState.optionIndex)} - Cụm từ: "{dictionaryPanelState.text}"
            </span>
          </div>

          <div className="dictionary-selection-panel-content">
            <div className="dictionary-selection-search-wrap">
              <input
                type="text"
                className="dictionary-selection-search-input"
                placeholder="Tìm theo thuật ngữ hoặc định nghĩa..."
                value={dictionarySearchTerm}
                onChange={(event) => setDictionarySearchTerm(event.target.value)}
              />
            </div>

            <p className="dictionary-selection-caption">Chú thích có sẵn</p>

            {isLoadingSuggestions && (
              <div className="dictionary-selection-loading">Đang tải chú thích...</div>
            )}

            {!isLoadingSuggestions && dictionarySuggestionError && (
              <div className="dictionary-selection-error">{dictionarySuggestionError}</div>
            )}

            {!isLoadingSuggestions && !dictionarySuggestionError && dictionarySuggestions.length === 0 && (
              <div className="dictionary-selection-empty">Không có chú thích phù hợp. Hãy thử từ khóa khác hoặc tạo mới.</div>
            )}

            {!isLoadingSuggestions && !dictionarySuggestionError && orderedDictionarySuggestions.length > 0 && (
              <div className="dictionary-selection-list">
                {orderedDictionarySuggestions.map((item) => {
                  const isSelectedById = selectedDictionaryIdForPanel !== ''
                    && String(item.id || '').trim() === selectedDictionaryIdForPanel;
                  const isSelectedByTerm = selectedDictionaryIdForPanel === ''
                    && normalizedSelectedTermForPanel !== ''
                    && normalizeQuestionContent(item?.term || '').toLowerCase() === normalizedSelectedTermForPanel;
                  const isSelected = isSelectedById || isSelectedByTerm;
                  return (
                    <button
                      key={item.id || `${item.term}-${item.definition}`}
                      type="button"
                      className={`dictionary-selection-item ${isSelected ? 'selected' : ''}`}
                      title={isSelected ? 'Bấm lại để bỏ chú thích' : 'Bấm để chọn chú thích'}
                      onClick={() => handleUseExistingDictionary(item)}
                    >
                      <span className="dictionary-selection-item-term">{item.term}</span>
                      {isSelected && (
                        <span className="dictionary-selection-item-badge">Đã chọn • Bấm lại để bỏ</span>
                      )}
                      <span className="dictionary-selection-item-definition">{item.definition}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="dictionary-selection-panel-actions">
            <button type="button" className="dictionary-create-new-btn" onClick={handleOpenDictionaryModal}>
              <FiPlus />
              <span>Tạo chú thích mới</span>
            </button>
          </div>
        </div>
      )}

      {isDictionaryModalOpen && (
        <DictionaryModal
          show={isDictionaryModalOpen}
          isEditing={false}
          isViewing={false}
          dictionaryItem={{ term: selectedDictionaryTerm, definition: '' }}
          onClose={handleCloseDictionaryModal}
          onSubmit={handleCreateDictionary}
        />
      )}
    </form>
  );
};

export default QuestionForm;
