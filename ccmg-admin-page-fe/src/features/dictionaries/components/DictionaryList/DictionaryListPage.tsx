import React, { useState, useMemo, useEffect } from 'react';
import { 
  FileSearchOutlined, PlusOutlined, ReloadOutlined, 
  RetweetOutlined, UploadOutlined, ToolOutlined 
} from '@ant-design/icons';
import { Card, Flex, Space, Typography, Button, Input, Dropdown, MenuProps, Drawer, Pagination } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';

import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import useSearch from '../../../../hooks/useSearch';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import useClampedPagination from '../../../../hooks/useClampedPagination';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import dictionaryApi from 'features/dictionaries/api/dictionaryApi';
import DictionaryTable from './DictionaryTable';
import DictionaryModal from './DictionaryModal';
import DictionaryImportModal from './DictionaryImportModal';
import type { ApiResponse } from '../../../../shared/types/api';
import type { DataActionItem } from '../../../../shared/types/ui';
import type {
  DictionaryBulkAutoAnnotateResult,
  DictionaryImportConfirmResult,
  DictionaryImportPreviewResult,
  DictionaryItem,
  DictionaryPayload,
} from '../../types';

const { Title, Text } = Typography;
const ITEMS_PER_PAGE = 10;

// Tiện ích lấy thông báo lỗi an toàn
const getErrorMessage = (error: unknown, fallbackMessage: string) => (
  error instanceof Error ? error.message : fallbackMessage
);

const isRecord = (value: unknown): value is Record<string, unknown> => (
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)
);

// Kiểm tra xem phản hồi có phải là yêu cầu cần duyệt (approval request) không
const hasApprovalRequest = (response: unknown): response is ApiResponse<unknown> => {
  const res = response as ApiResponse<unknown>;
  const data = isRecord(res?.data) ? res.data : null;
  // Kiểm tra cả hai cấu trúc: approval nằm ở root hoặc nằm trong data
  return Boolean(res?.approvalRequest?.requestId) || (data?.mode === 'approval' && Boolean(data?.requestId));
};

// Lấy tin nhắn từ phản hồi API
const getResponseMessage = (response: unknown) => (
  typeof (response as ApiResponse<unknown>)?.message === 'string'
    ? (response as ApiResponse<unknown>).message
    : ''
);

// Bóc tách dữ liệu thực tế từ phản hồi API
const unwrapResponseData = <T,>(response: ApiResponse<T> | T): T => (
  (response as ApiResponse<T>)?.data ?? (response as T)
);

const DictionaryListPage: React.FC = () => {
  const { refresh, invalidate } = useAppRefresh();
  const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

  // State quản lý Modal thêm/sửa từ điển
  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isViewing, setIsViewing] = useState(false);
  const [currentDictionary, setCurrentDictionary] = useState<Partial<DictionaryItem> | null>(null);
  
  // State quản lý xóa
  const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; item: DictionaryItem | null }>({ isOpen: false, item: null });
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState('');
  
  // State quản lý chú thích hàng loạt
  const [bulkAutoAnnotateModal, setBulkAutoAnnotateModal] = useState<{ isOpen: boolean; enabled: boolean }>({ isOpen: false, enabled: true });
  const [isBulkAutoAnnotating, setIsBulkAutoAnnotating] = useState(false);

  // State quản lý import Excel
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importPreviewResult, setImportPreviewResult] = useState<DictionaryImportPreviewResult | null>(null);
  const [importCommitResult, setImportCommitResult] = useState<DictionaryImportConfirmResult | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  // Lấy dữ liệu danh sách từ điển
  const {
    data: dictionaries = [],
    isLoading,
    isRefetching,
    isError,
  } = useQuery<DictionaryItem[]>({
    queryKey: [QUERY_KEYS.DICTIONARIES, debouncedSearchTerm],
    queryFn: async () => {
      return dictionaryApi.fetchAllDictionaries({
        ...(debouncedSearchTerm ? { search: debouncedSearchTerm } : {}),
      });
    },
  });

  useEffect(() => {
    if (isError) {
      toast.error('Không thể tải danh sách từ điển.');
    }
  }, [isError]);

  // Hook phân trang an toàn
  const {
    currentPage,
    setCurrentPage,
    paginatedItems: paginatedDictionaries,
  } = useClampedPagination(dictionaries, {
    pageSize: ITEMS_PER_PAGE,
    resetKey: debouncedSearchTerm,
  });

  // Áp dụng logic mới (Force Sync): Luôn gửi toàn bộ ID để Backend quét lại toàn bộ, tránh kẹt trạng thái
  const bulkCandidateIds = useMemo(
    () => dictionaries.map((item) => item?.id).filter(Boolean),
    [dictionaries]
  );

  // Mặc định là Bật (quét lại toàn bộ). Chỉ chuyển sang Tắt nếu 100% từ điển đều đang ở trạng thái đã bật.
  const allEnabled = dictionaries.length > 0 && dictionaries.every((item) => Boolean(item?.autoAnnotateEnabled));
  const isBulkActionEnableMode = !allEnabled;
  
  const bulkActionCount = bulkCandidateIds.length;
  const bulkActionLabel = isBulkActionEnableMode
    ? `Đồng bộ chú thích (${bulkActionCount})`
    : `Tắt tất cả chú thích (${bulkActionCount})`;

  // Các handlers xử lý logic
  const handleRefresh = async () => await refresh([QUERY_KEYS.DICTIONARIES]);

  const handleOpenModal = (item: DictionaryItem | null = null) => {
    setIsViewing(false);
    if (item) {
      setIsEditing(true);
      setCurrentDictionary(item);
    } else {
      setIsEditing(false);
      setCurrentDictionary({ translations: {} });
    }
    setShowModal(true);
  };

  const handleViewModal = (item: DictionaryItem) => {
    setIsViewing(true);
    setIsEditing(false);
    setCurrentDictionary(item);
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setIsViewing(false);
    setIsEditing(false);
    setCurrentDictionary(null);
  };

  const handleSubmit = async (formData: DictionaryPayload) => {
    try {
      const response = isEditing && currentDictionary?.id
        ? await dictionaryApi.updateDictionary(currentDictionary.id, formData)
        : await dictionaryApi.createDictionary(formData);

      if (hasApprovalRequest(response)) {
        toast.success(getResponseMessage(response) || 'Đã lưu trên server test và gửi duyệt production.');
      } else {
        toast.success(isEditing ? 'Cập nhật từ điển thành công.' : 'Tạo từ điển thành công.');
      }

      await invalidate([QUERY_KEYS.DICTIONARIES]);
      handleCloseModal();
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, 'Có lỗi xảy ra.'));
    }
  };

  const handleToggleAutoAnnotate = async (item: DictionaryItem) => {
    if (!item?.id || togglingId) return;
    const nextEnabled = !item.autoAnnotateEnabled;

    setTogglingId(item.id);
    try {
      const response = await dictionaryApi.toggleDictionaryAutoAnnotate(item.id, nextEnabled);
      await invalidate([QUERY_KEYS.DICTIONARIES]);

      if (hasApprovalRequest(response)) {
        toast.success(getResponseMessage(response) || 'Đã cập nhật trên server test và gửi duyệt production.');
      } else {
        toast.success(nextEnabled ? 'Đã bật tự động chú thích.' : 'Đã tắt tự động chú thích.');
      }
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, 'Không thể cập nhật trạng thái tự động chú thích.'));
    } finally {
      setTogglingId('');
    }
  };

  const handleOpenBulkAutoAnnotate = () => {
    if (!bulkActionCount) {
      toast.info('Không có thuật ngữ nào để cập nhật trạng thái tự động chú thích trong danh sách hiện tại.');
      return;
    }
    setBulkAutoAnnotateModal({ isOpen: true, enabled: isBulkActionEnableMode });
  };

  const handleConfirmBulkAutoAnnotate = async () => {
    if (isBulkAutoAnnotating) return;

    const actionEnabled = Boolean(bulkAutoAnnotateModal.enabled);
    const targetDictionaryIds = bulkCandidateIds;
    if (!targetDictionaryIds.length) return;

    setIsBulkAutoAnnotating(true);
    try {
      const response = await dictionaryApi.bulkToggleDictionaryAutoAnnotate({
        dictionaryIds: targetDictionaryIds,
        enabled: actionEnabled,
      });
      await invalidate([QUERY_KEYS.DICTIONARIES]);

      // Kiểm tra phản hồi có phải là yêu cầu duyệt không
      if (hasApprovalRequest(response)) {
        const unknownResponse: unknown = response;
        const responseRecord = isRecord(unknownResponse) ? unknownResponse : null;
        const responseData = isRecord(responseRecord?.data) ? responseRecord.data : null;
        const summary = typeof responseData?.summary === 'string' ? responseData.summary : '';
        toast.success(summary || getResponseMessage(response) || `Đã gửi yêu cầu duyệt ${actionEnabled ? 'bật' : 'tắt'} tự động chú thích hàng loạt.`);
      } else {
        // Xử lý kết quả trực tiếp khi không cần duyệt
        const result = unwrapResponseData<DictionaryBulkAutoAnnotateResult>(response as ApiResponse<DictionaryBulkAutoAnnotateResult>);
        const syncData = isRecord(result?.autoAnnotationSync) ? result.autoAnnotationSync : null;
        const updatedCount = result?.changedCount || 0;
        const annotatedQuestions = Number(syncData?.updatedQuestions || 0);
        const addedAnnotations = Number(syncData?.addedAnnotations || 0);

        if (updatedCount > 0 || annotatedQuestions > 0) {
          toast.success(`Đã ${actionEnabled ? 'bật' : 'tắt'} tự động chú thích cho ${updatedCount} thuật ngữ. Cập nhật ${annotatedQuestions} câu hỏi, thêm ${addedAnnotations} chú thích mới.`);
        } else {
          toast.success(`Đã hoàn tất đồng bộ chú thích. Tất cả câu hỏi đã được chú thích đầy đủ, không có thay đổi mới.`);
        }
      }
      setBulkAutoAnnotateModal({ isOpen: false, enabled: true });
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, `Không thể ${actionEnabled ? 'bật' : 'tắt'} tự động chú thích hàng loạt.`));
    } finally {
      setIsBulkAutoAnnotating(false);
    }
  };

  const handleDelete = (itemId: string) => {
    const item = dictionaries.find((dictionary) => dictionary.id === itemId);
    if (item) setDeleteModal({ isOpen: true, item });
  };

  const onConfirmDelete = async () => {
    const { item } = deleteModal;
    if (!item) return;

    setIsDeleting(true);
    try {
      const response = await dictionaryApi.deleteDictionary(item.id);
      await invalidate([QUERY_KEYS.DICTIONARIES]);

      if (hasApprovalRequest(response)) {
        toast.success(getResponseMessage(response) || 'Đã xóa trên server test và gửi duyệt production.');
      } else {
        toast.success('Xóa từ điển thành công.');
      }
      setDeleteModal({ isOpen: false, item: null });
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, 'Không thể xóa từ điển.'));
      setDeleteModal({ isOpen: false, item: null });
    } finally {
      setIsDeleting(false);
    }
  };

  // Import Handler
  const handleOpenImport = () => {
    setImportPreviewResult(null);
    setImportCommitResult(null);
    setIsImportOpen(true);
  };

  const handleImportPreview = async (file: File | null, sheetName = '') => {
    if (!file) {
      toast.error('Vui lòng chọn file để import.');
      return;
    }

    setIsImporting(true);
    try {
      const payload = await dictionaryApi.importDictionariesFromSpreadsheet(file, sheetName);
      const data = unwrapResponseData<DictionaryImportPreviewResult>(payload);
      setImportPreviewResult(data);
      setImportCommitResult(null);

      const summary = data?.summary || {};
      const savable = Number(summary.savable ?? summary.valid ?? 0);
      toast.success(`Quét xong: ${savable} có thể lưu, ${summary.warnings || 0} cảnh báo, ${summary.errors || 0} lỗi.`);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể quét file import từ điển.'));
    } finally {
      setIsImporting(false);
    }
  };

  const handleImportConfirm = async (previewId: string) => {
    if (!previewId) {
      toast.error('Thiếu mã phiên quét import.');
      return;
    }

    setIsImporting(true);
    try {
      const payload = await dictionaryApi.confirmDictionariesImport(previewId);
      const data = unwrapResponseData<DictionaryImportConfirmResult>(payload);
      setImportCommitResult(data);
      await invalidate([QUERY_KEYS.DICTIONARIES]);

      const summary = data?.summary || {};
      const queued = Number(summary.queued || 0);
      const imported = Number(summary.imported || 0);
      if (queued > 0) {
        toast.success(`Đã gửi duyệt: ${queued} thuật ngữ, ${summary.warnings || 0} cảnh báo, ${summary.errors || 0} lỗi.`);
      } else {
        toast.success(`Lưu xong: ${imported} thuật ngữ, ${summary.warnings || 0} cảnh báo, ${summary.errors || 0} lỗi.`);
      }
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể lưu dữ liệu import từ điển.'));
    } finally {
      setIsImporting(false);
    }
  };

  const dictionaryDataActions: DataActionItem[] = [
    {
      key: 'import',
      label: 'Import Excel',
      icon: <UploadOutlined />,
      disabled: isImporting,
      onClick: handleOpenImport,
    },
    {
      key: 'bulk-auto-annotate',
      label: bulkActionLabel,
      icon: <RetweetOutlined />,
      disabled: isLoading || isRefetching || !bulkActionCount || isBulkAutoAnnotating,
      onClick: handleOpenBulkAutoAnnotate,
    },
  ];

  const dropdownMenuOptions: MenuProps = {
    items: dictionaryDataActions.map((action) => ({
      key: action.key,
      label: action.label,
      icon: action.icon,
      disabled: action.disabled,
      onClick: () => {
        if (!action.disabled && action.onClick) {
          action.onClick();
        }
      },
    })),
  };

  return (
    <div style={{ padding: '24px 16px' }}>
      <Card 
        bordered={false} 
        style={{ marginBottom: 24, borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}
        bodyStyle={{ padding: '20px 24px' }}
      >
        <Flex vertical gap={20}>
          {/* Header */}
          <Flex justify="space-between" align="flex-start" wrap="wrap" gap={16}>
            <div>
              <Title level={3} style={{ margin: 0 }}>Quản Lý Từ Điển</Title>
              <Text type="secondary">Quản lý thuật ngữ và định nghĩa dùng chung trong hệ thống</Text>
            </div>
            
            <Space wrap>
              <Dropdown menu={dropdownMenuOptions} trigger={['click']}>
                <Button icon={<ToolOutlined />} className="d-none d-md-flex">Công cụ dữ liệu</Button>
              </Dropdown>
              
              <Button 
                type="primary" 
                icon={<PlusOutlined />} 
                onClick={() => handleOpenModal()}
                className="d-none d-md-flex"
              >
                Thêm mục từ
              </Button>

              <Button 
                icon={<ReloadOutlined />} 
                onClick={handleRefresh} 
                loading={isRefetching}
                title="Làm mới danh sách"
                className="d-none d-md-flex"
              />
              
              {/* Nút mở menu filter trên mobile */}
              <Button 
                className="d-md-none" 
                icon={<FileSearchOutlined />} 
                onClick={() => setIsMobileFilterOpen(true)} 
              />
            </Space>
          </Flex>

          {/* Thanh công cụ tìm kiếm */}
          {/* Đồng bộ Dark Theme: Thay vì màu cứng #fafafa, dùng biến CSS để tự đổi màu nền khi sang Dark Mode */}
          <Flex justify="space-between" align="center" wrap="wrap" gap={16} className="d-none d-md-flex" style={{ backgroundColor: 'var(--bg-surface-soft)', padding: 16, borderRadius: 8 }}>
            <Input.Search
              placeholder="Tìm kiếm thuật ngữ hoặc định nghĩa..."
              allowClear
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ width: 350 }}
            />
            <Text type="secondary">Tổng: <Text strong>{dictionaries.length}</Text> mục từ</Text>
          </Flex>
        </Flex>
      </Card>

      {/* Drawer điều khiển trên Mobile */}
      <Drawer
        title="Công cụ Từ Điển"
        placement="right"
        onClose={() => setIsMobileFilterOpen(false)}
        open={isMobileFilterOpen}
        width={300}
      >
        <Flex vertical gap={16}>
          <div>
            <Text strong>Tìm kiếm</Text>
            <Input.Search
              placeholder="Thuật ngữ, định nghĩa..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ marginTop: 8 }}
            />
          </div>

          <Card size="small" title="Công cụ dữ liệu" style={{ marginTop: 16 }}>
            <Flex vertical gap={8}>
              {dictionaryDataActions.map((action) => (
                <Button
                  key={action.key}
                  block
                  disabled={action.disabled}
                  onClick={() => {
                    if (action.onClick) action.onClick();
                    setIsMobileFilterOpen(false);
                  }}
                  icon={action.icon}
                >
                  {action.label}
                </Button>
              ))}
            </Flex>
          </Card>

          <Button 
            type="primary" 
            block 
            icon={<PlusOutlined />} 
            onClick={() => { handleOpenModal(); setIsMobileFilterOpen(false); }}
          >
            Thêm mục từ mới
          </Button>

          <Button 
            block 
            icon={<ReloadOutlined />} 
            loading={isRefetching} 
            onClick={() => { handleRefresh(); setIsMobileFilterOpen(false); }}
            style={{ marginTop: 'auto' }}
          >
            Làm mới danh sách
          </Button>
        </Flex>
      </Drawer>

      {/* Bảng Dữ Liệu */}
      <Card bordered={false} style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }} bodyStyle={{ padding: 0 }}>
        <DictionaryTable
          dictionaries={paginatedDictionaries}
          isLoading={isLoading}
          onView={handleViewModal}
          onEdit={handleOpenModal}
          onDelete={handleDelete}
          onToggleAutoAnnotate={handleToggleAutoAnnotate}
          togglingId={togglingId}
        />
        
        {/* Phân trang */}
        {dictionaries.length > 0 && (
          <Flex justify="center" style={{ padding: '24px 0' }}>
            <Pagination
              current={currentPage}
              pageSize={ITEMS_PER_PAGE}
              total={dictionaries.length}
              onChange={setCurrentPage}
              showSizeChanger={false}
              showTotal={(total) => `Tổng số ${total} mục`}
            />
          </Flex>
        )}
      </Card>

      {/* Các Modal xử lý dữ liệu */}
      <DictionaryModal
        show={showModal}
        isEditing={isEditing}
        isViewing={isViewing}
        dictionaryItem={currentDictionary}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <DictionaryImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onPreview={handleImportPreview}
        onConfirm={handleImportConfirm}
        isLoading={isImporting}
        previewResult={importPreviewResult}
        commitResult={importCommitResult}
        onResetResult={() => {
          setImportPreviewResult(null);
          setImportCommitResult(null);
        }}
      />

      {/* Modal Xác Nhận */}
      <ConfirmationModal
        isOpen={bulkAutoAnnotateModal.isOpen}
        onClose={() => setBulkAutoAnnotateModal({ isOpen: false, enabled: true })}
        onConfirm={handleConfirmBulkAutoAnnotate}
        title={bulkAutoAnnotateModal.enabled ? 'Bật tự động chú thích hàng loạt' : 'Tắt tự động chú thích hàng loạt'}
        message={(
          <div>
            {bulkAutoAnnotateModal.enabled
              ? `Bạn có chắc chắn muốn đồng bộ tự động chú thích cho ${bulkCandidateIds.length} thuật ngữ trong danh sách hiện tại?`
              : `Bạn có chắc chắn muốn tắt tự động chú thích cho ${bulkCandidateIds.length} thuật ngữ trong danh sách hiện tại?`}
          </div>
        )}
        confirmLabel={bulkAutoAnnotateModal.enabled ? 'Xác nhận bật hàng loạt' : 'Xác nhận tắt hàng loạt'}
        cancelLabel="Hủy"
        isLoading={isBulkAutoAnnotating}
      />

      <ConfirmationModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, item: null })}
        onConfirm={onConfirmDelete}
        title="Xóa mục từ"
        message={`Bạn có chắc chắn muốn xóa thuật ngữ "${deleteModal.item?.translations?.['vi']?.term || deleteModal.item?.translations?.['en']?.term || 'không xác định'}"? Hành động này không thể hoàn tác.`}
        confirmLabel="Xóa mục từ"
        isDanger
        isLoading={isDeleting}
      />
    </div>
  );
};

export default DictionaryListPage;
