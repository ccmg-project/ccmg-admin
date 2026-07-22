import React from 'react';
import { Card, Descriptions, List, Modal, Space, Tag, Typography, Flex, theme, Tabs } from 'antd';
import { CheckCircleOutlined } from '@ant-design/icons';
import AnnotatedText, { type TextAnnotation } from './AnnotatedText';
import { ANNOTATION_FIELD } from './annotatedTextUtils';

type QuestionPreviewOption = {
  id?: string | number;
  key?: string;
  label?: string;
  text?: string;
  isCorrect?: boolean;
  optionIndex: number;
  [key: string]: unknown;
};

type QuestionPreviewTranslation = {
  content?: string;
  explanation?: string;
  answers?: unknown[];
  annotations?: TextAnnotation[];
  [key: string]: unknown;
};

type QuestionPreviewQuestion = {
  content?: string;
  annotations?: TextAnnotation[];
  category?: string;
  topicNumber?: string | number;
  type?: string;
  translations?: Record<string, QuestionPreviewTranslation>;
  [key: string]: unknown;
};

type QuestionPreviewModalProps = {
  question?: QuestionPreviewQuestion | null;
  onClose: () => void;
};

// Kiểm tra biến có phải là object thuần túy không (không phải mảng hoặc null)
const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const getAnnotations = (value: unknown): TextAnnotation[] => (
  Array.isArray(value) ? value.filter(isRecord).map((item) => item as TextAnnotation) : []
);

// Lấy nhãn của đáp án (ưu tiên cấu trúc từ API, fallback theo thứ tự ABC)
const getOptionLabel = (option: QuestionPreviewOption, index: number): string => {
  if (typeof option.label === 'string' && option.label.trim()) return option.label;
  if (typeof option.key === 'string' && option.key.trim()) return option.key;
  return String.fromCharCode(65 + index);
};

const getOptionsFromData = (question: QuestionPreviewQuestion, langKey: string = 'vi'): QuestionPreviewOption[] => {
  const langObj = question.translations?.[langKey] || {};
  const answers = langObj.answers || [];

  if (Array.isArray(answers) && answers.length > 0) {
    return answers.map((answer, index) => {
      const isRecordAnswer = isRecord(answer);
      const ansId = isRecordAnswer ? answer.id : undefined;
      const ansKey = isRecordAnswer ? answer.key : undefined;
      const computedCorrect = question.correctAnswerId
        ? (ansId === question.correctAnswerId) || (ansKey === question.correctAnswerId) || (String.fromCharCode(65 + index) === question.correctAnswerId)
        : Boolean(isRecordAnswer ? answer.isCorrect : false);
      
      return {
        ...(isRecordAnswer ? answer : { text: String(answer ?? '') }),
        text: isRecordAnswer && typeof answer.text === 'string' ? answer.text : String(answer ?? ''),
        isCorrect: computedCorrect,
        optionIndex: index,
      };
    });
  }

  return [];
};

// Chuẩn hóa từ khóa tự luận
const getKeywords = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item ?? '').trim()).filter(Boolean);
};

const QuestionPreviewModal: React.FC<QuestionPreviewModalProps> = ({ question, onClose }) => {
  const { token } = theme.useToken();
  const keywords = getKeywords(question?.keywords);
  const topicNumber = question?.topicNumber ? `Chuyên đề ${question.topicNumber}` : '---';

  // Tự động phân tích danh sách ngôn ngữ hiện có trong question
  const translations = question?.translations || { vi: {} };
  const languages = Object.keys(translations);
  if (!languages.includes('vi')) languages.unshift('vi'); // Luôn đảm bảo tab Tiếng Việt có mặt

  const tabItems = languages.map((lang) => {
    const langData = translations[lang] || {};
    const contentText = langData.content || '';
    const explanationText = langData.explanation || '';
    const options = question ? getOptionsFromData(question, lang) : [];

    let tabLabel = lang.toUpperCase();
    if (lang === 'vi') tabLabel = 'Tiếng Việt';
    if (lang === 'en') tabLabel = 'Tiếng Anh';

    const langAnnotations = getAnnotations(langData.annotations);
    const rootAnnotations = getAnnotations(question?.annotations);
    const annotationsWithDefs = langAnnotations.map((ann) => {
      const matchingDef = rootAnnotations.find((record) => record.dictionaryId === ann.dictionaryId)?.definition;
      return { ...ann, definition: matchingDef || ann.definition };
    });

    return {
      key: lang,
      label: tabLabel,
      children: (
        <Space direction="vertical" size={16} style={{ width: '100%', marginTop: 8 }}>
          {/* Card hiển thị nội dung câu hỏi chính */}
          <Card size="small" title="Câu hỏi" bordered>
            <Typography.Paragraph style={{ fontSize: 16, marginBottom: 0, fontWeight: 500 }}>
              <AnnotatedText
                text={contentText}
                annotations={annotationsWithDefs}
                field={ANNOTATION_FIELD.CONTENT}
              />
            </Typography.Paragraph>
          </Card>

          {/* Render danh sách các đáp án cho câu hỏi trắc nghiệm */}
          {question?.type === 'multiple-choice' && options.length > 0 && (
            <Card size="small" title="Các đáp án" bordered>
              <List
                dataSource={options}
                split={false}
                renderItem={(option, index) => (
                  <List.Item
                    style={{
                      padding: '12px 16px',
                      marginBottom: 8,
                      borderRadius: 8,
                      backgroundColor: option.isCorrect ? token.colorSuccessBg : 'transparent',
                      border: `1px solid ${option.isCorrect ? token.colorSuccessBorder : token.colorBorderSecondary}`,
                    }}
                  >
                    <Flex justify="space-between" align="flex-start" style={{ width: '100%' }}>
                      <Space align="start" size="middle">
                        <Typography.Text strong style={{ color: option.isCorrect ? token.colorSuccessText : 'inherit' }}>
                          {getOptionLabel(option, index)}.
                        </Typography.Text>
                        <Typography.Text style={{ color: option.isCorrect ? token.colorSuccessText : 'inherit' }}>
                          <AnnotatedText
                            text={option.text}
                            annotations={annotationsWithDefs}
                            field={ANNOTATION_FIELD.OPTION}
                            optionIndex={option.optionIndex}
                          />
                        </Typography.Text>
                      </Space>
                      {option.isCorrect && (
                        <CheckCircleOutlined style={{ color: token.colorSuccess, fontSize: 18, marginTop: 2 }} />
                      )}
                    </Flex>
                  </List.Item>
                )}
              />
            </Card>
          )}

          {/* Card hiển thị giải thích đáp án (nếu có) */}
          {explanationText && (
            <Card size="small" title="Giải thích" bordered>
              <Typography.Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>
                <AnnotatedText
                  text={explanationText}
                  annotations={annotationsWithDefs}
                  field={ANNOTATION_FIELD.EXPLANATION}
                />
              </Typography.Paragraph>
            </Card>
          )}
        </Space>
      ),
    };
  });

  return (
    <Modal
      open={Boolean(question)}
      title="Xem trước câu hỏi"
      onCancel={onClose}
      footer={null}
      width={920}
      destroyOnClose
      zIndex={1050}
      centered
      bodyStyle={{ maxHeight: 'calc(100vh - 120px)', overflowY: 'auto' }}
    >
      {question && (
        <Space direction="vertical" size={16} style={{ width: '100%', marginTop: 8 }}>
          {/* Thông tin metadata chung (áp dụng cho mọi ngôn ngữ) */}
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Card size="small" title="Thông tin chung" bordered>
              <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
                <Descriptions.Item label="Lĩnh vực">
                  <Typography.Text strong>{question.category || '---'}</Typography.Text>
                </Descriptions.Item>
                <Descriptions.Item label="Chuyên đề">
                  <Typography.Text strong>{topicNumber}</Typography.Text>
                </Descriptions.Item>
              </Descriptions>
            </Card>

            {/* Hiển thị metadata bổ sung nếu là câu hỏi tự luận */}
            {question.type === 'essay' && (
              <Card size="small" title="Thông tin chi tiết" bordered>
                <Descriptions bordered size="small" column={1}>
                  <Descriptions.Item label="Từ khóa">
                    {keywords.length > 0 ? (
                      <Space size={[6, 6]} wrap>
                        {keywords.map((keyword) => (
                          <Tag key={keyword} color="blue">{keyword}</Tag>
                        ))}
                      </Space>
                    ) : (
                      <Typography.Text type="secondary">Không có từ khóa</Typography.Text>
                    )}
                  </Descriptions.Item>
                  <Descriptions.Item label="Trạng thái">
                    {question.isVerified ? (
                      <Tag color="success" icon={<CheckCircleOutlined />}>
                        Đã kiểm duyệt
                      </Tag>
                    ) : (
                      <Tag color="default">Draft / Chưa duyệt</Tag>
                    )}
                  </Descriptions.Item>
                </Descriptions>
              </Card>
            )}
          </Space>

          {/* Render các Tab phân tách theo từng ngôn ngữ */}
          <Tabs type="card" items={tabItems} style={{ marginTop: 8 }} />
        </Space>
      )}
    </Modal>
  );
};

export default QuestionPreviewModal;
