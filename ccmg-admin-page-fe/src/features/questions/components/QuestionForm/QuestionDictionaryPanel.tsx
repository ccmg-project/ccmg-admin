import React from 'react';
import { Card, Button, Input, List, Typography, Space, Flex, Empty, Modal, Form } from 'antd';
import { SearchOutlined, BookOutlined, PlusOutlined, CloseOutlined } from '@ant-design/icons';
import { useQuestionFormContext } from './QuestionFormContext';
import { useQuery } from '@tanstack/react-query';
import { fetchDictionaries, createDictionary } from 'features/dictionaries/api/dictionaryApi';
import { toast } from 'react-toastify';
import useDebounce from '../../../../hooks/useDebounce';

const { Text, Paragraph } = Typography;

const QuestionDictionaryPanel: React.FC = () => {
  const { 
    dictionaryPanelState, 
    setDictionaryPanelState,
    isDictionaryModalOpen,
    setIsDictionaryModalOpen,
    selectedDictionaryRange,
    setSelectedDictionaryRange,
    handleAnnotationTermClick
  } = useQuestionFormContext();

  const [searchTerm, setSearchTerm] = React.useState('');
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const [form] = Form.useForm();

  // Fetch dictionary suggestions
  const { data: suggestions = [], isLoading } = useQuery({
    queryKey: ['dictionary-suggestions', debouncedSearchTerm],
    queryFn: async () => {
      const response = await fetchDictionaries({ search: debouncedSearchTerm });
      return Array.isArray(response?.data) ? response.data : [];
    },
    enabled: dictionaryPanelState.visible,
  });

  const handleClosePanel = () => {
    setDictionaryPanelState((prev: any) => ({ ...prev, visible: false }));
    setSearchTerm('');
  };

  const handleUseDictionary = (item: any) => {
    // TODO: implement upsert annotation in Context
    toast.success(`Đã gán chú thích "${item.term}"`);
    handleClosePanel();
  };

  const handleCreateNew = async (values: any) => {
    try {
      const payload = {
        translations: {
          vi: {
            term: values.term,
            definition: values.definition,
          }
        }
      };
      await createDictionary(payload);
      toast.success('Đã tạo chú thích mới thành công!');
      setIsDictionaryModalOpen(false);
      handleClosePanel();
      form.resetFields();
    } catch (error: any) {
      toast.error(error?.message || 'Không thể tạo chú thích từ điển.');
    }
  };

  // Nếu panel không hiển thị thì không render gì cả
  if (!dictionaryPanelState.visible && !isDictionaryModalOpen) {
    return null;
  }

  return (
    <>
      {/* Floating Panel cho thao tác chọn từ điển nhanh */}
      {dictionaryPanelState.visible && (
        <Card
          size="small"
          title={<><BookOutlined /> Chọn chú thích cho "{dictionaryPanelState.text}"</>}
          extra={<Button type="text" icon={<CloseOutlined />} onClick={handleClosePanel} size="small" />}
          style={{
            position: 'fixed',
            left: dictionaryPanelState.x,
            top: dictionaryPanelState.y,
            width: 360,
            zIndex: 1000,
            boxShadow: '0 6px 16px 0 rgba(0,0,0,0.08), 0 3px 6px -4px rgba(0,0,0,0.12), 0 9px 28px 8px rgba(0,0,0,0.05)',
          }}
        >
          <Flex vertical gap={12}>
            <Input
              placeholder="Tìm kiếm chú thích..."
              prefix={<SearchOutlined />}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              allowClear
            />
            
            <List
              size="small"
              loading={isLoading}
              dataSource={suggestions}
              style={{ maxHeight: 250, overflowY: 'auto' }}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không tìm thấy từ điển phù hợp" /> }}
              renderItem={(item: any) => (
                <List.Item
                  actions={[<Button type="link" size="small" onClick={() => handleUseDictionary(item)}>Chọn</Button>]}
                >
                  <List.Item.Meta
                    title={<Text strong>{item.term}</Text>}
                    description={<Paragraph ellipsis={{ rows: 2 }} style={{ margin: 0 }}>{item.definition}</Paragraph>}
                  />
                </List.Item>
              )}
            />

            <Button 
              type="dashed" 
              icon={<PlusOutlined />} 
              block 
              onClick={() => {
                form.setFieldsValue({ term: dictionaryPanelState.text });
                setIsDictionaryModalOpen(true);
              }}
            >
              Tạo chú thích mới
            </Button>
          </Flex>
        </Card>
      )}

      {/* Modal tạo mới từ điển */}
      <Modal
        title="Thêm từ vựng vào hệ thống"
        open={isDictionaryModalOpen}
        onCancel={() => setIsDictionaryModalOpen(false)}
        onOk={() => form.submit()}
        destroyOnClose
      >
        <Form form={form} layout="vertical" onFinish={handleCreateNew}>
          <Form.Item
            name="term"
            label="Cụm từ / Ký hiệu"
            rules={[{ required: true, message: 'Vui lòng nhập cụm từ' }]}
          >
            <Input placeholder="Nhập cụm từ cần giải nghĩa" />
          </Form.Item>
          <Form.Item
            name="definition"
            label="Nghĩa tóm tắt (hiển thị khi hover)"
            rules={[{ required: true, message: 'Vui lòng nhập nghĩa tóm tắt' }]}
          >
            <Input.TextArea rows={3} placeholder="Ví dụ: Là một loại tài sản..." />
          </Form.Item>
          <Form.Item
            name="description"
            label="Giải nghĩa chi tiết (tùy chọn)"
          >
            <Input.TextArea rows={4} placeholder="Nhập thêm thông tin chi tiết về cụm từ này..." />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};

export default QuestionDictionaryPanel;
