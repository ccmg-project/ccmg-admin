import React, { useState, useEffect, useMemo } from 'react';
import { Typography, Tag, Space, Flex, Button, Tooltip, Divider, Card } from 'antd';
import { EyeOutlined, EditOutlined, DeleteOutlined, CheckCircleOutlined, WarningOutlined, StarOutlined } from '@ant-design/icons';
import BaseAnnotatedText, { type TextAnnotation } from './AnnotatedText';
import { ANNOTATION_FIELD } from './annotatedTextUtils';
import { getQuestionById } from 'features/questions/api/questionApi';
import { getDictionary } from 'features/dictionaries/api/dictionaryApi';
import type { QuestionListItemModel } from '../../hooks/useQuestionListState';

const { Text, Paragraph } = Typography;
const AnnotatedText = BaseAnnotatedText as React.ElementType;

const QUESTION_CATEGORY_VALUES = ['CO_SO', 'CHUYEN_MON'];
const dictionaryDefinitionCache = new Map<string, string>();
const dictionaryDefinitionPending = new Map<string, Promise<string>>();

type QuestionOptionPreview = {
  id: string | number;
  text: string;
  label: string;
  isCorrect: boolean;
  optionIndex: number;
};

type QuestionListItemProps = {
  question: QuestionListItemModel;
  index?: number;
  onEdit: (question: QuestionListItemModel) => void;
  onDelete: (questionId: string) => void | Promise<void>;
  onPreview?: (question: QuestionListItemModel) => void;
  isBusy?: boolean;
};

const isRecord = (value: unknown): value is Record<string, unknown> => (
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)
);

const getAnnotationsFromValue = (value: unknown): TextAnnotation[] => (
  Array.isArray(value) ? value.filter(isRecord).map((item) => item as TextAnnotation) : []
);

const getTranslationAnnotations = (translation: unknown): TextAnnotation[] => (
  isRecord(translation) ? getAnnotationsFromValue(translation.annotations) : []
);

const getCategoryCandidates = (question: QuestionListItemModel) => {
  const category = String(question?.category || '').trim();
  if (QUESTION_CATEGORY_VALUES.includes(category)) return [category];
  return QUESTION_CATEGORY_VALUES;
};

const getDictionaryDefinitionById = async (dictionaryId: string) => {
  const normalizedId = String(dictionaryId || '').trim();
  if (!normalizedId) return '';

  if (dictionaryDefinitionCache.has(normalizedId)) {
    return dictionaryDefinitionCache.get(normalizedId) || '';
  }

  if (dictionaryDefinitionPending.has(normalizedId)) {
    return dictionaryDefinitionPending.get(normalizedId);
  }

  const pendingPromise = (async () => {
    try {
      const payload = await getDictionary(normalizedId);
      const definition = String(payload?.data?.translations?.['vi']?.definition || Object.values(payload?.data?.translations || {})[0]?.definition || '').trim();
      dictionaryDefinitionCache.set(normalizedId, definition);
      return definition;
    } catch {
      dictionaryDefinitionCache.set(normalizedId, '');
      return '';
    } finally {
      dictionaryDefinitionPending.delete(normalizedId);
    }
  })();

  dictionaryDefinitionPending.set(normalizedId, pendingPromise as Promise<string>);
  return pendingPromise;
};

const QuestionListItem: React.FC<QuestionListItemProps> = ({ question, index, onEdit, onDelete, onPreview, isBusy = false }) => {
  const viAnnotations = getTranslationAnnotations(question?.translations?.vi);
  const rawViTranslation = question.translations?.vi;
  const viTranslation = useMemo(() => rawViTranslation || {}, [rawViTranslation]);
  const [resolvedAnnotations, setResolvedAnnotations] = useState<TextAnnotation[]>(() =>
    viAnnotations.length > 0 ? viAnnotations : getAnnotationsFromValue(question?.annotations)
  );

  const questionType = question?.type || 'multiple-choice';
  const categoryCandidates = useMemo(() => getCategoryCandidates(question), [question]);
  const questionId = question?.id || '';

  useEffect(() => {
    const viAnns = getTranslationAnnotations(viTranslation);
    const incomingAnnotations = viAnns.length > 0 ? viAnns : getAnnotationsFromValue(question?.annotations);
    if (incomingAnnotations.length > 0) {
      setResolvedAnnotations(incomingAnnotations);
      return;
    }

    if (!questionId) {
      setResolvedAnnotations([]);
      return;
    }

    let isMounted = true;
    const fetchQuestionDetails = async () => {
      let fetchedAnnotations: TextAnnotation[] = [];
      for (const category of categoryCandidates) {
        try {
          const detail = await getQuestionById(String(questionId), category, questionType);
          const detailViAnns = getTranslationAnnotations(detail?.translations?.vi);
          const candidateAnnotations = detailViAnns.length > 0 ? detailViAnns : getAnnotationsFromValue(detail?.annotations);
          fetchedAnnotations = candidateAnnotations;
          if (candidateAnnotations.length > 0) break;
        } catch {
          // Continue with the next category candidate when a detail lookup misses.
        }
      }
      if (isMounted) setResolvedAnnotations(fetchedAnnotations);
    };

    fetchQuestionDetails();
    return () => { isMounted = false; };
  }, [viTranslation, question?.annotations, questionId, questionType, categoryCandidates]);

  useEffect(() => {
    const missingDefinitionIds = Array.from(
      new Set(
        resolvedAnnotations
          .filter((item) => !String(item?.definition || '').trim())
          .map((item) => String(item?.dictionaryId || '').trim())
          .filter(Boolean)
      )
    );

    if (missingDefinitionIds.length === 0) return;

    let isMounted = true;
    const fillDefinitions = async () => {
      const definitionEntries = await Promise.all(
        missingDefinitionIds.map(async (dictId) => {
          const definition = await getDictionaryDefinitionById(dictId);
          return [dictId, definition];
        })
      );

      if (!isMounted) return;
      const definitionMap = Object.fromEntries(definitionEntries);

      setResolvedAnnotations((prev) => {
        if (!Array.isArray(prev) || prev.length === 0) return prev;
        let changed = false;
        const next = prev.map((item) => {
          const dictId = String(item?.dictionaryId || '').trim();
          const nextDef = String(definitionMap[dictId] || '').trim();
          if (!item.definition && nextDef) {
            changed = true;
            return { ...item, definition: nextDef };
          }
          return item;
        });
        return changed ? next : prev;
      });
    };

    fillDefinitions();
    return () => { isMounted = false; };
  }, [resolvedAnnotations]);

  const formatDate = (date: unknown) => {
    if (!date) return null;
    try {
      let d: Date;
      if (isRecord(date) && typeof date.seconds === 'number') d = new Date(date.seconds * 1000);
      else if (typeof date === 'string' || typeof date === 'number' || date instanceof Date) d = new Date(date);
      else return null;
      if (!Number.isNaN(d.getTime())) {
        return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')} ${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
      }
      return null;
    } catch {
      return null;
    }
  };

  const getOptionsFromData = (q: QuestionListItemModel): QuestionOptionPreview[] => {
    const viTranslation = q.translations?.vi;
    const answers = viTranslation?.answers || [];

    if (Array.isArray(answers) && answers.length > 0) {
      return answers.map((ans, idx) => {
        const answerRecord = isRecord(ans) ? ans : {};
        const answerId = answerRecord.id;
        const answerKey = answerRecord.key;
        const answerText = typeof ans === 'string' ? ans : String(answerRecord.text || answerRecord.label || '');
        return {
        id: idx,
        text: answerText,
        label: String.fromCharCode(65 + idx),
        isCorrect: q.correctAnswerId 
          ? (answerId === q.correctAnswerId || answerKey === q.correctAnswerId || String.fromCharCode(65 + idx) === q.correctAnswerId)
          : Boolean(answerRecord.isCorrect),
        optionIndex: idx,
      };
      });
    }
    if (q.answers && typeof q.answers === 'object' && !Array.isArray(q.answers)) {
      const answersObj = q.answers as Record<string, unknown>;
      const keys = ['A', 'B', 'C', 'D', 'E', 'F'];
      let correctKey = null;
      if (q.correctIndex !== undefined) {
        const idxStr = String(q.correctIndex);
        if (['0', '1', '2', '3', '4', '5'].includes(idxStr)) correctKey = keys[parseInt(idxStr, 10)];
        else correctKey = idxStr;
      }
      return keys.map((key, idx) => {
        const val = answersObj[key];
        if (!val) return null;
        return {
          id: key,
          text: String(val),
          label: key,
          isCorrect: key === correctKey,
          optionIndex: idx,
        };
      }).filter(Boolean) as QuestionOptionPreview[];
    }
    return [];
  };

  const options = getOptionsFromData(question);
  const contentText = typeof viTranslation.content === 'string' ? viTranslation.content.trim() : '';
  const explanationText = typeof viTranslation.explanation === 'string' ? viTranslation.explanation.trim() : '';
  const lastEditedBy = isRecord(question.lastEditedBy) ? question.lastEditedBy : null;
  const lastEditedName = String(lastEditedBy?.displayName || lastEditedBy?.username || '').trim();
  const isUsed = Array.isArray(question.usedInExams) && question.usedInExams.length > 0;
  
  const availableLanguages = Object.keys(question?.translations || {}).filter(
    (lang) => question?.translations?.[lang] && question?.translations?.[lang]?.content
  ).map((lang) => lang.toUpperCase());

  return (
    <Card
      hoverable
      style={{ marginBottom: 16, borderRadius: 12, overflow: 'hidden', border: 'none' }}
      bodyStyle={{ padding: '20px 24px' }}
    >
      <Flex justify="space-between" align="flex-start" wrap="wrap" gap={16}>
        {/* Header Tags */}
        <Space wrap size={[8, 8]}>
          {typeof index === 'number' && <Text strong type="secondary">#{index + 1}</Text>}
          
          <Tag color={questionType === 'multiple-choice' ? 'blue' : 'purple'}>
            {questionType === 'multiple-choice' ? 'Trắc nghiệm' : 'Tự luận'}
          </Tag>
          
          {question.category && (
            <Tag color="cyan">
              {question.category === 'CO_SO' ? 'Cơ sở' : question.category === 'CHUYEN_MON' ? 'Chuyên môn' : question.category}
            </Tag>
          )}
          
          {question.topicNumber && <Tag color="geekblue">Chuyên đề {question.topicNumber}</Tag>}
          
          <Tag color={question.status === 'inactive' ? 'default' : question.status === 'outDate' ? 'error' : 'success'}>
            {question.status === 'inactive' ? 'Inactive' : question.status === 'outDate' ? 'OutDate' : 'Active'}
          </Tag>

          {question.isVerified && <Tag icon={<CheckCircleOutlined />} color="success">Đã duyệt</Tag>}
          {question.isLawUpdating && <Tag icon={<WarningOutlined />} color="warning">Sắp cập nhật</Tag>}
          {question.isPriority && <Tag icon={<StarOutlined />} color="gold">Ưu tiên</Tag>}

          {availableLanguages.map((lang) => (
            <Tag key={lang} color="volcano" style={{ fontWeight: 'bold' }}>{lang}</Tag>
          ))}
        </Space>

        {/* Action Buttons */}
        <Space>
          {onPreview && (
            <Tooltip title="Xem chi tiết">
              <Button type="text" icon={<EyeOutlined />} disabled={isBusy} onClick={() => onPreview({ ...question, annotations: resolvedAnnotations })} />
            </Tooltip>
          )}
          <Tooltip title="Chỉnh sửa">
            <Button type="text" icon={<EditOutlined />} disabled={isBusy} onClick={() => onEdit(question)} />
          </Tooltip>
          <Tooltip title="Xóa">
            <Button type="text" danger icon={<DeleteOutlined />} disabled={isBusy} onClick={() => onDelete(String(question.id || ''))} />
          </Tooltip>
        </Space>
      </Flex>

      {/* Content */}
      <div style={{ margin: '16px 0', fontSize: 16 }}>
        <Paragraph>
          <AnnotatedText
            text={contentText}
            annotations={resolvedAnnotations}
            field={ANNOTATION_FIELD.CONTENT}
          />
        </Paragraph>
        
        {questionType === 'essay' && Array.isArray(question.keywords) && question.keywords.length > 0 && (
          <Space wrap size={[0, 8]} style={{ marginTop: 8 }}>
            {question.keywords.slice(0, 5).map((kw, idx) => <Tag key={idx} color="default">{kw}</Tag>)}
            {question.keywords.length > 5 && <Tag color="default">+{question.keywords.length - 5}</Tag>}
          </Space>
        )}
      </div>

      {/* Options Preview for Multiple Choice */}
      {questionType === 'multiple-choice' && options.length > 0 && (
        <Flex vertical gap={12} style={{ marginBottom: 16 }}>
          {options.map((opt) => (
            <Flex 
              key={opt.id} 
              gap={12} 
              align="flex-start" 
              style={{ 
                border: opt.isCorrect ? '1px solid var(--semantic-success-border, #b7eb8f)' : 'none',
                backgroundColor: opt.isCorrect ? 'var(--semantic-success-bg)' : 'var(--bg-surface)',
                padding: '12px 16px',
                borderRadius: '8px',
                color: opt.isCorrect ? '#389e0d' : 'inherit', 
                fontWeight: opt.isCorrect ? 600 : 400,
                transition: 'all 0.2s'
              }}
            >
              <Text strong style={{ color: opt.isCorrect ? '#389e0d' : 'inherit' }}>{opt.label}.</Text>
              <div style={{ flex: 1 }}>
                <AnnotatedText
                  text={opt.text}
                  annotations={resolvedAnnotations}
                  field={ANNOTATION_FIELD.OPTION}
                  optionIndex={opt.optionIndex}
                />
              </div>
              {opt.isCorrect && <CheckCircleOutlined style={{ color: '#52c41a', fontSize: '16px' }} />}
            </Flex>
          ))}
        </Flex>
      )}

      {/* Explanation */}
      {explanationText && (
        <div style={{ backgroundColor: 'rgba(var(--color-primary-rgb), 0.1)', padding: '12px 16px', borderRadius: 8, marginBottom: 16 }}>
          <Text strong style={{ color: '#2f54eb', display: 'block', marginBottom: 4 }}>Giải thích:</Text>
          <div style={{ whiteSpace: 'pre-wrap', color: 'inherit' }}>
            <AnnotatedText
              text={explanationText}
              annotations={resolvedAnnotations}
              field={ANNOTATION_FIELD.EXPLANATION}
            />
          </div>
        </div>
      )}

      <Divider style={{ margin: '16px 0' }} />

      {/* Meta Footer */}
      <Flex justify="space-between" align="center" wrap="wrap" gap={16}>
        <Space size="large" wrap>
          {formatDate(question.createdAt) && <Text type="secondary" style={{ fontSize: 13 }}>Tạo: {formatDate(question.createdAt)}</Text>}
          {formatDate(question.updatedAt) && <Text type="secondary" style={{ fontSize: 13 }}>Cập nhật: {formatDate(question.updatedAt)}</Text>}
          {lastEditedName && <Text type="secondary" style={{ fontSize: 13 }}>Bởi: {lastEditedName}</Text>}
        </Space>
        
        {isUsed ? (
          <Tooltip title={`Sử dụng trong: ${question.usedInExams?.map((examId) => String(examId)).join(', ')}`}>
            <Tag color="processing">Đã dùng trong {question.usedInExams?.length} đề</Tag>
          </Tooltip>
        ) : (
          <Tag>Chưa sử dụng</Tag>
        )}
      </Flex>
    </Card>
  );
};

export default QuestionListItem;
