import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  FileTextOutlined,
  PlusOutlined,
  ReloadOutlined,
  SoundOutlined,
} from '@ant-design/icons';
import { Button, Empty, Form, Input, Modal, Space, Table, Tooltip, Typography, type TableProps, Card, Flex } from 'antd';
import { toast } from 'react-toastify';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import useSearch from '../../../../hooks/useSearch';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import useClampedPagination from '../../../../hooks/useClampedPagination';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import ttsAbbreviationApi from 'features/dictionaries/api/ttsAbbreviationApi';
import { normalizeMultilineContent, normalizeQuestionContent } from '../../../../utils/stringUtils';
import type {
  TtsAbbreviationItem,
  TtsAbbreviationPayload,
  TtsAbbreviationViewRow,
} from '../../types';
import { Pagination } from 'antd';

const { Text, Paragraph, Title } = Typography;

const DEFAULT_FORM_DATA = {
  abbreviation: '',
  definition: '',
};

const ITEMS_PER_PAGE = 10;

type TtsAbbreviationFormData = typeof DEFAULT_FORM_DATA;

type TtsAbbreviationModalProps = {
  open: boolean;
  mode: 'create' | 'edit' | 'view';
  initialData: TtsAbbreviationViewRow | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: TtsAbbreviationFormData) => Promise<void>;
};

type DeleteModalState = {
  isOpen: boolean;
  item: TtsAbbreviationViewRow | null;
};

// Chuẩn hóa chuỗi an toàn để tránh lỗi khi backend trả về null hoặc undefined.
const normalizeText = (value: unknown) => String(value || '').trim();

// Chuyển ngày giờ về định dạng Việt Nam, không làm vỡ UI khi dữ liệu không hợp lệ.
const formatDateTime = (value?: string | null) => {
  if (!value) return '--';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '--';

  return date.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

// Chuẩn hóa dữ liệu trả về để UI chỉ phụ thuộc một shape duy nhất.
const toViewRow = (item: TtsAbbreviationItem): TtsAbbreviationViewRow => ({
  id: normalizeText(item.id),
  abbreviation: normalizeText(item.abbreviation),
  definition: normalizeText(item.expansion || item.definition),
  updatedAt: item.updatedAt || item.createdAt || null,
});

// Lấy message lỗi theo kiểu an toàn để không phụ thuộc cấu trúc lỗi của từng request.
const getErrorMessage = (error: unknown, fallback: string) => (
  error instanceof Error && error.message ? error.message : fallback
);

const TtsAbbreviationModal = ({
  open,
  mode,
  initialData,
  isSubmitting,
  onClose,
  onSubmit,
}: TtsAbbreviationModalProps) => {
  const [form] = Form.useForm<TtsAbbreviationFormData>();
  const isViewing = mode === 'view';
  const isEditing = mode === 'edit';

  useEffect(() => {
    if (!open) {
      form.resetFields();
      return;
    }

    form.setFieldsValue({
      abbreviation: normalizeText(initialData?.abbreviation),
      definition: normalizeText(initialData?.definition),
    });
  }, [form, initialData, open]);

  const handleSubmit = async () => {
    const values = await form.validateFields();
    const abbreviation = normalizeQuestionContent(values.abbreviation);
    const definition = normalizeMultilineContent(values.definition);

    await onSubmit({ abbreviation, definition });
  };

  const title = isViewing
    ? 'Chi tiết từ viết tắt'
    : isEditing
      ? 'Cập nhật từ viết tắt'
      : 'Thêm từ viết tắt mới';

  return (
    <Modal
      open={open}
      title={title}
      centered
      destroyOnHidden
      closable={!isSubmitting}
      maskClosable={!isSubmitting}
      onCancel={() => {
        if (!isSubmitting) onClose();
      }}
      footer={[
        <Button key="cancel" onClick={onClose} disabled={isSubmitting}>
          {isViewing ? 'Đóng' : 'Hủy bỏ'}
        </Button>,
        !isViewing && (
          <Button key="submit" type="primary" loading={isSubmitting} onClick={handleSubmit}>
            {isEditing ? 'Lưu thay đổi' : 'Tạo mục từ'}
          </Button>
        ),
      ].filter(Boolean)}
    >
      <Form<TtsAbbreviationFormData>
        form={form}
        layout="vertical"
        initialValues={DEFAULT_FORM_DATA}
        disabled={isSubmitting}
      >
        <Form.Item
          label="Từ viết tắt"
          name="abbreviation"
          rules={[
            { required: true, whitespace: true, message: 'Vui lòng nhập từ viết tắt.' },
          ]}
        >
          <Input
            readOnly={isViewing}
            autoFocus={!isViewing}
            placeholder={isViewing ? undefined : 'VD: BĐS, HTTTL...'}
          />
        </Form.Item>

        <Form.Item
          label="Định nghĩa"
          name="definition"
          rules={[
            { required: true, whitespace: true, message: 'Vui lòng nhập định nghĩa.' },
          ]}
        >
          <Input.TextArea
            rows={5}
            readOnly={isViewing}
            placeholder={isViewing ? undefined : 'Nhập nội dung mở rộng khi đọc giọng...'}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};

const TtsAbbreviationPage = () => {
  const { refresh, invalidate } = useAppRefresh();
  const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentItem, setCurrentItem] = useState<TtsAbbreviationViewRow | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteModal, setDeleteModal] = useState<DeleteModalState>({ isOpen: false, item: null });
  const [isDeleting, setIsDeleting] = useState(false);

  const {
    data: ttsAbbreviations = [],
    isLoading,
    isRefetching,
    isError,
  } = useQuery<TtsAbbreviationItem[]>({
    queryKey: [QUERY_KEYS.TTS_ABBREVIATIONS],
    queryFn: async () => {
      const payload = await ttsAbbreviationApi.fetchTtsAbbreviations({ includeInactive: true });
      return Array.isArray(payload?.data) ? payload.data : [];
    },
  });

  useEffect(() => {
    if (isError) {
      toast.error('Không thể tải danh sách từ viết tắt.');
    }
  }, [isError]);

  const viewRows = useMemo(() => ttsAbbreviations.map(toViewRow), [ttsAbbreviations]);

  const filteredRows = useMemo(() => {
    const keyword = normalizeQuestionContent(debouncedSearchTerm).toLowerCase();
    if (!keyword) return viewRows;

    return viewRows.filter((row) => {
      const abbreviation = normalizeQuestionContent(row.abbreviation).toLowerCase();
      const definition = normalizeQuestionContent(row.definition).toLowerCase();
      return abbreviation.includes(keyword) || definition.includes(keyword);
    });
  }, [debouncedSearchTerm, viewRows]);

  const {
    currentPage,
    setCurrentPage,
    paginatedItems: paginatedRows,
  } = useClampedPagination(filteredRows, {
    pageSize: ITEMS_PER_PAGE,
    resetKey: debouncedSearchTerm,
  });

  const handleRefresh = async () => {
    await refresh([QUERY_KEYS.TTS_ABBREVIATIONS]);
  };

  const openModal = (mode: 'create' | 'edit' | 'view', item: TtsAbbreviationViewRow | null = null) => {
    setModalMode(mode);
    setCurrentItem(item);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setCurrentItem(null);
    setModalMode('create');
  };

  const handleSubmit = async (formPayload: TtsAbbreviationFormData) => {
    setIsSubmitting(true);

    try {
      const payload: TtsAbbreviationPayload = {
        abbreviation: formPayload.abbreviation,
        expansion: formPayload.definition,
      };

      if (modalMode === 'edit' && currentItem?.id) {
        await ttsAbbreviationApi.updateTtsAbbreviation(currentItem.id, payload);
        toast.success('Cập nhật từ viết tắt thành công.');
      } else {
        await ttsAbbreviationApi.createTtsAbbreviation(payload);
        toast.success('Tạo từ viết tắt thành công.');
      }

      await invalidate([QUERY_KEYS.TTS_ABBREVIATIONS]);
      handleCloseModal();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể lưu từ viết tắt.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (item: TtsAbbreviationViewRow) => {
    setDeleteModal({ isOpen: true, item });
  };

  const handleConfirmDelete = async () => {
    if (!deleteModal.item?.id) return;

    setIsDeleting(true);

    try {
      await ttsAbbreviationApi.deleteTtsAbbreviation(deleteModal.item.id);
      await invalidate([QUERY_KEYS.TTS_ABBREVIATIONS]);
      toast.success('Xóa từ viết tắt thành công.');
      setDeleteModal({ isOpen: false, item: null });
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể xóa từ viết tắt.'));
    } finally {
      setIsDeleting(false);
    }
  };

  const columns: TableProps<TtsAbbreviationViewRow>['columns'] = [
    {
      title: 'Từ viết tắt',
      dataIndex: 'abbreviation',
      width: '28%',
      render: (value: string) => (
        <Space title={value || '--'}>
          <SoundOutlined style={{ color: '#1890ff' }} />
          <Text strong style={{ color: '#1890ff' }}>{value || '--'}</Text>
        </Space>
      ),
    },
    {
      title: 'Định nghĩa',
      dataIndex: 'definition',
      render: (value: string) => (
        <Paragraph ellipsis={{ rows: 2 }} title={value || '--'} style={{ marginBottom: 0 }}>
          {value || '--'}
        </Paragraph>
      ),
    },
    {
      title: 'Cập nhật',
      dataIndex: 'updatedAt',
      align: 'center',
      width: 180,
      render: (value?: string | null) => <Text type="secondary">{formatDateTime(value)}</Text>,
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'center',
      width: 160,
      render: (_, item) => (
        <Space size={8}>
          <Tooltip title="Xem chi tiết">
            <Button type="text" icon={<EyeOutlined />} onClick={() => openModal('view', item)} />
          </Tooltip>
          <Tooltip title="Chỉnh sửa">
            <Button type="text" icon={<EditOutlined />} onClick={() => openModal('edit', item)} />
          </Tooltip>
          <Tooltip title="Xóa">
            <Button danger type="text" icon={<DeleteOutlined />} onClick={() => handleDelete(item)} />
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 16px' }}>
      <Card 
        bordered={false} 
        style={{ marginBottom: 24, borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}
        bodyStyle={{ padding: '20px 24px' }}
      >
        <Flex vertical gap={20}>
          <Flex justify="space-between" align="flex-start" wrap="wrap" gap={16}>
            <div>
              <Title level={3} style={{ margin: 0 }}>Quản Lý Từ Viết Tắt</Title>
              <Text type="secondary">Quản lý từ viết tắt và định nghĩa dùng cho tạo giọng đọc tự động</Text>
            </div>
            
            <Space wrap>
              <Button 
                type="primary" 
                icon={<PlusOutlined />} 
                onClick={() => openModal('create')}
              >
                Thêm mục từ
              </Button>

              <Button 
                icon={<ReloadOutlined />} 
                onClick={handleRefresh} 
                loading={isRefetching}
                title="Làm mới danh sách"
              />
            </Space>
          </Flex>

          {/* Đồng bộ Dark Theme: Loại bỏ màu nền cứng #fafafa để hỗ trợ tự đổi màu */}
          <Flex justify="space-between" align="center" wrap="wrap" gap={16} style={{ backgroundColor: 'var(--bg-surface-soft)', padding: 16, borderRadius: 8 }}>
            <Input.Search
              placeholder="Tìm kiếm từ viết tắt hoặc định nghĩa..."
              allowClear
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ width: 350 }}
            />
            <Text type="secondary">Tổng: <Text strong>{filteredRows.length}</Text> mục từ</Text>
          </Flex>
        </Flex>
      </Card>

      <Card bordered={false} style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }} bodyStyle={{ padding: 0 }}>
        <Table<TtsAbbreviationViewRow>
          rowKey="id"
          columns={columns}
          dataSource={paginatedRows}
          loading={isLoading}
          pagination={false}
          locale={{
            emptyText: (
              <Empty
                image={<FileTextOutlined style={{ fontSize: 40, color: '#d9d9d9' }} />}
                description="Chưa có mục từ viết tắt phù hợp"
              />
            ),
          }}
          scroll={{ x: 800 }}
        />
        
        {filteredRows.length > 0 && (
          <Flex justify="center" style={{ padding: '24px 0' }}>
            <Pagination
              current={currentPage}
              pageSize={ITEMS_PER_PAGE}
              total={filteredRows.length}
              onChange={setCurrentPage}
              showSizeChanger={false}
              showTotal={(total) => `Tổng số ${total} mục`}
            />
          </Flex>
        )}
      </Card>

      <TtsAbbreviationModal
        open={isModalOpen}
        mode={modalMode}
        initialData={currentItem}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <ConfirmationModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, item: null })}
        onConfirm={handleConfirmDelete}
        title="Xóa từ viết tắt"
        message={`Bạn có chắc chắn muốn xóa từ viết tắt "${deleteModal.item?.abbreviation || ''}"? Hành động này không thể hoàn tác.`}
        confirmLabel="Xóa mục từ"
        isDanger
        isLoading={isDeleting}
      />
    </div>
  );
};

export default TtsAbbreviationPage;
