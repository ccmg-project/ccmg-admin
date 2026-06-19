import React from 'react';
import { Card, Descriptions, List, Modal, Space, Tag, Typography, Flex } from 'antd';
import { CheckCircleOutlined } from '@ant-design/icons';
import AnnotatedText, { ANNOTATION_FIELD, type TextAnnotation } from './AnnotatedText';

type QuestionPreviewOption = {
  id?: string | number;
  key?: string;
  label?: string;
  text?: string;
  isCorrect?: boolean;
  optionIndex: number;
  [key: string]: unknown;
};

type QuestionPreviewQuestion = {
  content?: string;
  annotations?: TextAnnotation[];
  category?: string;
  topicNumber?: string | number;
  type?: string;
  options?: Array<Record<string, unknown>>;
  answers?: unknown;
  correctIndex?: unknown;
  keywords?: unknown;
  isVerified?: boolean;
  explanation?: string;
  [key: string]: unknown;
};

type QuestionPreviewModalProps = {
  question?: QuestionPreviewQuestion | null;
  onClose: () => void;
};

const optionLabels = ['A', 'B', 'C', 'D', 'E', 'F'];

// Kiểm tra biến có phải là object thuần túy không (không phải mảng hoặc null)
const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// Lấy nhãn của đáp án (ưu tiên cấu trúc từ API, fallback theo thứ tự ABC)
const getOptionLabel = (option: QuestionPreviewOption, index: number): string => {
  if (typeof option.label === 'string' && option.label.trim()) return option.label;
  if (typeof option.key === 'string' && option.key.trim()) return option.key;
  return String.fromCharCode(65 + index);
};

// Chuẩn hóa cấu trúc options từ nhiều định dạng API cũ/mới về chung một chuẩn
const getOptionsFromData = (question: QuestionPreviewQuestion): QuestionPreviewOption[] => {
  if (Array.isArray(question.options) && question.options.length > 0) {
    return question.options.map((option, index) => ({
      ...option,
      text: typeof option.text === 'string' ? option.text : '',
      optionIndex: index,
    }));
  }

  if (Array.isArray(question.answers) && question.answers.length > 0) {
    return question.answers.map((answer, index) => ({
      ...(isRecord(answer) ? answer : { text: String(answer ?? '') }),
      text: isRecord(answer) && typeof answer.text === 'string' ? answer.text : String(answer ?? ''),
      optionIndex: index,
    }));
  }

  if (isRecord(question.answers)) {
    const answerMap = question.answers;
    let correctKey: string | null = null;
    
    // Ánh xạ đáp án đúng nếu API trả về dạng object key-value
    if (question.correctIndex !== undefined && question.correctIndex !== null) {
      const correctIndex = String(question.correctIndex);
      correctKey = ['0', '1', '2', '3'].includes(correctIndex)
        ? optionLabels[Number(correctIndex)]
        : correctIndex;
    }

    return optionLabels.reduce<QuestionPreviewOption[]>((items, key, index) => {
      const value = answerMap[key];
      if (!value) return items;

      items.push({
        id: key,
        text: String(value),
        label: key,
        isCorrect: key === correctKey,
        optionIndex: index,
      });

      return items;
    }, []);
  }

  return [];
};

// Chuẩn hóa từ khóa tự luận
const getKeywords = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item ?? '').trim()).filter(Boolean);
};

const QuestionPreviewModal: React.FC<QuestionPreviewModalProps> = ({ question, onClose }) => {
  const options = question ? getOptionsFromData(question) : [];
  const keywords = getKeywords(question?.keywords);
  const topicNumber = question?.topicNumber ? `Chuyên đề ${question.topicNumber}` : '---';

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
        <Space direction="vertical" size={16} style={{ width: '100%', marginTop: 16 }}>
          {/* Card hiển thị nội dung câu hỏi chính */}
          <Card size="small" title="Câu hỏi" style={{ backgroundColor: '#f0f5ff', border: '1px solid #d6e4ff' }}>
            <Typography.Paragraph style={{ fontSize: 16, marginBottom: 0, fontWeight: 500 }}>
              <AnnotatedText
                text={question.content}
                annotations={question.annotations}
                field={ANNOTATION_FIELD.CONTENT}
              />
            </Typography.Paragraph>
          </Card>

          {/* Phân loại và chuyên đề */}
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

          {/* Render danh sách các đáp án cho câu hỏi trắc nghiệm */}
          {question.type === 'multiple-choice' && options.length > 0 && (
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
                      backgroundColor: option.isCorrect ? '#f6ffed' : '#fafafa',
                      border: `1px solid ${option.isCorrect ? '#b7eb8f' : '#f0f0f0'}`,
                    }}
                  >
                    <Flex justify="space-between" align="flex-start" style={{ width: '100%' }}>
                      <Space align="start" size="middle">
                        <Typography.Text strong style={{ color: option.isCorrect ? '#52c41a' : 'inherit' }}>
                          {getOptionLabel(option, index)}.
                        </Typography.Text>
                        <Typography.Text style={{ color: option.isCorrect ? '#52c41a' : 'inherit' }}>
                          <AnnotatedText
                            text={option.text}
                            annotations={question.annotations}
                            field={ANNOTATION_FIELD.OPTION}
                            optionIndex={option.optionIndex}
                          />
                        </Typography.Text>
                      </Space>
                      {option.isCorrect && (
                        <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 18, marginTop: 2 }} />
                      )}
                    </Flex>
                  </List.Item>
                )}
              />
            </Card>
          )}

          {/* Card hiển thị giải thích đáp án (nếu có) */}
          {question.explanation && (
            <Card size="small" title="Giải thích" bordered style={{ backgroundColor: '#fffbe6', border: '1px solid #ffe58f' }}>
              <Typography.Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>
                <AnnotatedText
                  text={question.explanation}
                  annotations={question.annotations}
                  field={ANNOTATION_FIELD.EXPLANATION}
                />
              </Typography.Paragraph>
            </Card>
          )}
        </Space>
      )}
    </Modal>
  );
};

export default QuestionPreviewModal;
