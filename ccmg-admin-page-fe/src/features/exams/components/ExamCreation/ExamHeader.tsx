import React from 'react';
import { Row, Col, Button, Typography, Space, Tag, Segmented } from 'antd';
import {
  ArrowLeftOutlined,
  CheckSquareOutlined,
  EditOutlined,
  BookOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import EditModeBadge from '../../../../components/common/EditModeBadge';

const { Title, Text } = Typography;

interface ExamHeaderProps {
  isViewMode: boolean;
  isEditMode: boolean;
  questionType: string;
  category: string;
  onTypeChange: (type: string) => void;
  onCategoryChange: (cat: string) => void;
}

const ExamHeader: React.FC<ExamHeaderProps> = ({
  isViewMode,
  isEditMode,
  questionType,
  category,
  onTypeChange,
  onCategoryChange,
}) => {
  const navigate = useNavigate();
  const categoryLabel = category === 'CO_SO' ? 'Cơ sở' : 'Chuyên môn';
  const typeLabel = questionType === 'multiple-choice' ? 'Trắc nghiệm' : 'Tự luận';

  return (
    <div
      style={{
        // Đồng bộ Dark Theme: Bỏ màu tĩnh #fff
        background: 'var(--bg-surface)',
        padding: '24px 32px',
        borderRadius: 16,
        boxShadow: '0 4px 24px rgba(0,0,0,0.04)',
        marginBottom: 24,
        position: 'sticky',
        top: 16,
        zIndex: 100,
      }}
    >
      <Row justify="space-between" align="middle">
        <Col>
          <Button
            type="text"
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate('/exams')}
            style={{ paddingLeft: 0, color: '#8c8c8c' }}
          >
            Quay lại danh sách
          </Button>
          <Title level={3} style={{ margin: 0, marginTop: 4, fontWeight: 700 }}>
            {isViewMode ? 'Chi Tiết Bộ Đề' : isEditMode ? 'Cập Nhật Bộ Đề' : 'Tạo Bộ Đề Mới'}
            {isEditMode && <EditModeBadge />}
          </Title>
          <Text type="secondary" style={{ fontSize: 15 }}>
            {isViewMode
              ? 'Xem thông tin chi tiết và danh sách câu hỏi'
              : isEditMode
              ? 'Chỉnh sửa thông tin và danh sách câu hỏi'
              : 'Tạo bộ đề từ ngân hàng câu hỏi có sẵn'}
          </Text>
        </Col>
        <Col>
          {isEditMode || isViewMode ? (
            <Space size="middle">
              <Tag
                color="geekblue"
                style={{ padding: '4px 12px', fontSize: 14, borderRadius: 6 }}
                icon={questionType === 'multiple-choice' ? <CheckSquareOutlined /> : <EditOutlined />}
              >
                {typeLabel}
              </Tag>
              <Tag
                color={category === 'CO_SO' ? 'blue' : 'purple'}
                style={{ padding: '4px 12px', fontSize: 14, borderRadius: 6 }}
                icon={category === 'CO_SO' ? <BookOutlined /> : <ThunderboltOutlined />}
              >
                {categoryLabel}
              </Tag>
            </Space>
          ) : (
            <Space direction="vertical" align="end" size={12}>
              <Segmented
                options={[
                  { label: 'Trắc nghiệm', value: 'multiple-choice' },
                  { label: 'Tự luận', value: 'essay' },
                ]}
                value={questionType}
                onChange={(val) => onTypeChange(val as string)}
                size="large"
              />
              <Segmented
                options={[
                  { label: 'Cơ sở', value: 'CO_SO' },
                  { label: 'Chuyên môn', value: 'CHUYEN_MON' },
                ]}
                value={category}
                onChange={(val) => onCategoryChange(val as string)}
                size="large"
              />
            </Space>
          )}
        </Col>
      </Row>
    </div>
  );
};

export default ExamHeader;
