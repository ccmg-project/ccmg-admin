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
import { Button, Empty, Form, Input, Modal, Space, Table, Tooltip, Typography, type TableProps } from 'antd';
import { toast } from 'react-toastify';
import SearchInput from '../../../../components/common/SearchInput';
import Pagination from '../../../../components/common/Pagination';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import PageHeader from '../../../../components/common/PageHeader';
import { PageAddButton, PageRefreshButton } from '../../../../components/common/PageActionButton';
import useSearch from '../../../../hooks/useSearch';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import useClampedPagination from '../../../../hooks/useClampedPagination';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import ttsAbbreviationApi from '../../../../services/ttsAbbreviationApi';
import { normalizeMultilineContent, normalizeQuestionContent } from '../../../../utils/stringUtils';
import type {
  TtsAbbreviationItem,
  TtsAbbreviationPayload,
  TtsAbbreviationViewRow,
} from '../../types';
import '../DictionaryList/DictionaryListPage.css';
import './TtsAbbreviationPage.css';

const { Text, Paragraph } = Typography;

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

  // Đồng bộ form theo dữ liệu đang chọn mỗi khi mở modal.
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

  // Validate và chuẩn hóa payload trước khi đẩy ra ngoài modal.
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
      {/* Form chỉ quản lý dữ liệu nhập, footer submit đặt ngoài để modal kiểm soát trạng thái loading rõ ràng. */}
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

  // Thông báo lỗi tải dữ liệu theo trạng thái query để phù hợp React Query v5.
  useEffect(() => {
    if (isError) {
      toast.error('Không thể tải danh sách từ viết tắt.');
    }
  }, [isError]);

  const viewRows = useMemo(() => ttsAbbreviations.map(toViewRow), [ttsAbbreviations]);

  // Tìm kiếm trên cả từ viết tắt và định nghĩa để đồng nhất trải nghiệm với trang từ điển.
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

  // Làm mới dữ liệu qua hook dùng chung để đồng bộ cache với các màn hình khác.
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

  // Payload gửi backend dùng field `expansion`, còn UI giữ nhãn nghiệp vụ là `definition`.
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
        <Space className="tts-abbreviation-page__term" title={value || '--'}>
          <SoundOutlined className="tts-abbreviation-page__term-icon" />
          <Text strong>{value || '--'}</Text>
        </Space>
      ),
    },
    {
      title: 'Định nghĩa',
      dataIndex: 'definition',
      render: (value: string) => (
        <Paragraph className="tts-abbreviation-page__definition" ellipsis={{ rows: 2 }} title={value || '--'}>
          {value || '--'}
        </Paragraph>
      ),
    },
    {
      title: 'Cập nhật',
      dataIndex: 'updatedAt',
      align: 'center',
      width: 180,
      render: (value?: string | null) => formatDateTime(value),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'center',
      width: 160,
      render: (_, item) => (
        <Space size={8}>
          <Tooltip title="Xem chi tiết">
            <Button icon={<EyeOutlined />} onClick={() => openModal('view', item)} />
          </Tooltip>
          <Tooltip title="Chỉnh sửa">
            <Button icon={<EditOutlined />} onClick={() => openModal('edit', item)} />
          </Tooltip>
          <Tooltip title="Xóa">
            <Button danger icon={<DeleteOutlined />} onClick={() => handleDelete(item)} />
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <div className="dictionary-list-page tts-abbreviation-page">
      <PageHeader
        className="dictionary-header"
        title="Quản Lý Từ Viết Tắt"
        description="Quản lý từ viết tắt và định nghĩa dùng cho tạo giọng đọc tự động."
        search={(
          <div className="dictionary-search-box">
            <SearchInput
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Tìm kiếm từ viết tắt hoặc định nghĩa..."
            />
          </div>
        )}
        summary={(
          <div className="dictionary-summary">
            <span>Tổng: {filteredRows.length} mục từ</span>
          </div>
        )}
        actions={(
          <>
            <PageRefreshButton
              icon={<ReloadOutlined />}
              onClick={handleRefresh}
              disabled={isRefetching}
              isLoading={isRefetching}
              title="Làm mới danh sách"
            />
            <PageAddButton icon={<PlusOutlined />} onClick={() => openModal('create')}>
              Thêm mục từ
            </PageAddButton>
          </>
        )}
      />

      <div className="dictionary-table-container">
        <Table<TtsAbbreviationViewRow>
          rowKey="id"
          columns={columns}
          dataSource={paginatedRows}
          loading={isLoading}
          pagination={false}
          locale={{
            emptyText: (
              <Empty
                image={<FileTextOutlined className="tts-abbreviation-page__empty-icon" />}
                description="Chưa có mục từ viết tắt phù hợp"
              />
            ),
          }}
        />
      </div>

      <Pagination
        total={filteredRows.length}
        page={currentPage}
        limit={ITEMS_PER_PAGE}
        onPageChange={(page) => setCurrentPage(page)}
      />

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
