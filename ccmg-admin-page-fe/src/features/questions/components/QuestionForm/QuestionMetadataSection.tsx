import React from 'react';
import { Card, Form, Select, Switch, Space, Typography, Flex } from 'antd';
import { WarningOutlined, StarOutlined, BookOutlined } from '@ant-design/icons';
import { useFormContext, Controller } from 'react-hook-form';
import { QUESTION_CATEGORY_OPTIONS, QUESTION_STATUS_OPTIONS, getTopicOptionsByCategory } from '../../constants';

const { Text } = Typography;

const QuestionMetadataSection: React.FC = () => {
  const { control, watch, formState: { errors } } = useFormContext();
  const category = watch('category');
  const topicOptions = React.useMemo(() => getTopicOptionsByCategory(category), [category]);

  return (
    <Card title="Phân loại & Thuộc tính" size="small">
      <Flex vertical gap={16}>
        <Form.Item 
          label="Lĩnh vực kiến thức" 
          style={{ marginBottom: 0 }}
          required
          validateStatus={errors.category ? 'error' : ''}
          help={errors.category?.message as string}
        >
          <Controller
            name="category"
            control={control}
            rules={{ required: 'Vui lòng chọn lĩnh vực kiến thức' }}
            render={({ field }) => (
              <Select 
                {...field} 
                options={QUESTION_CATEGORY_OPTIONS} 
                placeholder="Chọn lĩnh vực"
              />
            )}
          />
        </Form.Item>

        <Form.Item 
          label="Chuyên đề" 
          style={{ marginBottom: 0 }}
          required
          validateStatus={errors.topicNumber ? 'error' : ''}
          help={errors.topicNumber?.message as string}
        >
          <Controller
            name="topicNumber"
            control={control}
            rules={{ required: 'Vui lòng chọn chuyên đề' }}
            render={({ field }) => (
              <Select 
                {...field} 
                options={topicOptions} 
                placeholder={category ? "Chọn chuyên đề" : "Vui lòng chọn lĩnh vực trước"}
                disabled={!category}
              />
            )}
          />
        </Form.Item>

        {watch('type') === 'essay' && (
          <Form.Item label="Từ khóa (Keywords)" style={{ marginBottom: 0 }}>
            <Controller
              name="keywords"
              control={control}
              render={({ field }) => (
                <Select 
                  {...field} 
                  mode="tags" 
                  placeholder="Nhập từ khóa và Enter..."
                  style={{ width: '100%' }}
                />
              )}
            />
          </Form.Item>
        )}

        <Form.Item 
          label="Trạng thái" 
          style={{ marginBottom: 0 }}
          required
          validateStatus={errors.status ? 'error' : ''}
          help={errors.status?.message as string}
        >
          <Controller
            name="status"
            control={control}
            rules={{ required: 'Vui lòng chọn trạng thái' }}
            render={({ field }) => (
              <Select {...field} options={QUESTION_STATUS_OPTIONS} />
            )}
          />
        </Form.Item>

        <div style={{ backgroundColor: 'var(--bg-surface-soft)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Controller
              name="isLawUpdating"
              control={control}
              render={({ field }) => (
                <Flex justify="space-between" align="center">
                  <Space>
                    <WarningOutlined style={{ color: '#faad14' }} />
                    <Text>Đánh dấu câu hỏi Luật sắp thay đổi</Text>
                  </Space>
                  <Switch checked={field.value} onChange={field.onChange} />
                </Flex>
              )}
            />
            
            <Controller
              name="isPriority"
              control={control}
              render={({ field }) => (
                <Flex justify="space-between" align="center">
                  <Space>
                    <StarOutlined style={{ color: '#1677ff' }} />
                    <Text>Đánh dấu câu hỏi ưu tiên</Text>
                  </Space>
                  <Switch checked={field.value} onChange={field.onChange} />
                </Flex>
              )}
            />
          </Space>
        </div>
      </Flex>
    </Card>
  );
};

export default QuestionMetadataSection;
