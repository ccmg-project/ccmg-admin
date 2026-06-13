import React from 'react';
import { FileSearchOutlined, PlusOutlined, ReloadOutlined, RetweetOutlined, UploadOutlined } from '@ant-design/icons';
import { Space } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import SearchInput from '../../../../components/common/SearchInput';
import Pagination from '../../../../components/common/Pagination';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import MobileDrawer from '../../../../components/common/MobileDrawer';
import MobileFab from '../../../../components/common/MobileFab';
import DataActionsMenu from '../../../../components/common/DataActionsMenu';
import PageHeader from '../../../../components/common/PageHeader';
import { PageAddButton, PageRefreshButton } from '../../../../components/common/PageActionButton';
import useSearch from '../../../../hooks/useSearch';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import useClampedPagination from '../../../../hooks/useClampedPagination';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import dictionaryApi from '../../../../services/dictionaryApi';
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
import './DictionaryListPage.css';

type DeleteModalState = {
  isOpen: boolean;
  item: DictionaryItem | null;
};

type BulkAutoAnnotateModalState = {
  isOpen: boolean;
  enabled: boolean;
};

const ITEMS_PER_PAGE = 10;

const getErrorMessage = (error: unknown, fallbackMessage: string) => (
  error instanceof Error ? error.message : fallbackMessage
);

const hasApprovalRequest = (response: unknown): response is ApiResponse<unknown> => (
  Boolean((response as ApiResponse<unknown>)?.approvalRequest?.requestId)
);

const getResponseMessage = (response: unknown) => (
  typeof (response as ApiResponse<unknown>)?.message === 'string'
    ? (response as ApiResponse<unknown>).message
    : ''
);

const unwrapResponseData = <T,>(response: ApiResponse<T> | T): T => (
  (response as ApiResponse<T>)?.data ?? (response as T)
);

const DictionaryListPage = () => {
  const { refresh, invalidate } = useAppRefresh();
  const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
  const [isMobileFilterOpen, setIsMobileFilterOpen] = React.useState(false);

  const [showModal, setShowModal] = React.useState(false);
  const [isEditing, setIsEditing] = React.useState(false);
  const [isViewing, setIsViewing] = React.useState(false);
  const [currentDictionary, setCurrentDictionary] = React.useState<Partial<DictionaryItem> | null>(null);
  const [deleteModal, setDeleteModal] = React.useState<DeleteModalState>({ isOpen: false, item: null });
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [togglingId, setTogglingId] = React.useState('');
  const [bulkAutoAnnotateModal, setBulkAutoAnnotateModal] = React.useState<BulkAutoAnnotateModalState>({
    isOpen: false,
    enabled: true,
  });
  const [isBulkAutoAnnotating, setIsBulkAutoAnnotating] = React.useState(false);

  const [isImportOpen, setIsImportOpen] = React.useState(false);
  const [importPreviewResult, setImportPreviewResult] = React.useState<DictionaryImportPreviewResult | null>(null);
  const [importCommitResult, setImportCommitResult] = React.useState<DictionaryImportConfirmResult | null>(null);
  const [isImporting, setIsImporting] = React.useState(false);

  const {
    data: dictionaries = [],
    isLoading,
    isRefetching,
    isError,
  } = useQuery<DictionaryItem[]>({
    queryKey: [QUERY_KEYS.DICTIONARIES, debouncedSearchTerm],
    queryFn: async () => {
      const response = await dictionaryApi.fetchDictionaries({
        ...(debouncedSearchTerm ? { search: debouncedSearchTerm } : {}),
      });
      return Array.isArray(response.data) ? response.data : [];
    },
  });

  React.useEffect(() => {
    if (isError) {
      toast.error('Không thể tải danh sách từ điển.');
    }
  }, [isError]);

  const {
    currentPage,
    setCurrentPage,
    paginatedItems: paginatedDictionaries,
  } = useClampedPagination(dictionaries, {
    pageSize: ITEMS_PER_PAGE,
    resetKey: debouncedSearchTerm,
  });

  const bulkEnableCandidateIds = React.useMemo(
    () => dictionaries
      .filter((item) => !Boolean(item?.autoAnnotateEnabled))
      .map((item) => item?.id)
      .filter(Boolean),
    [dictionaries]
  );

  const bulkDisableCandidateIds = React.useMemo(
    () => dictionaries
      .filter((item) => Boolean(item?.autoAnnotateEnabled))
      .map((item) => item?.id)
      .filter(Boolean),
    [dictionaries]
  );

  // Ưu tiên bật cho các mục chưa bật; khi tất cả đã bật thì chuyển sang thao tác tắt hàng loạt.
  const isBulkActionEnableMode = bulkEnableCandidateIds.length > 0;
  const bulkActionDictionaryIds = isBulkActionEnableMode ? bulkEnableCandidateIds : bulkDisableCandidateIds;
  const bulkActionCount = bulkActionDictionaryIds.length;
  const bulkActionLabel = isBulkActionEnableMode
    ? `Bật tự động chú thích (${bulkActionCount})`
    : `Tắt tất cả chú thích (${bulkActionCount})`;

  const handleRefresh = async () => {
    await refresh([QUERY_KEYS.DICTIONARIES]);
  };

  const handleOpenModal = (item: DictionaryItem | null = null) => {
    setIsViewing(false);

    if (item) {
      setIsEditing(true);
      setCurrentDictionary(item);
    } else {
      setIsEditing(false);
      setCurrentDictionary({ term: '', definition: '' });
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
    const nextEnabled = !Boolean(item.autoAnnotateEnabled);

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

    setBulkAutoAnnotateModal({
      isOpen: true,
      enabled: isBulkActionEnableMode,
    });
  };

  const handleConfirmBulkAutoAnnotate = async () => {
    if (isBulkAutoAnnotating) return;

    const actionEnabled = Boolean(bulkAutoAnnotateModal.enabled);
    const targetDictionaryIds = actionEnabled ? bulkEnableCandidateIds : bulkDisableCandidateIds;
    if (!targetDictionaryIds.length) return;

    setIsBulkAutoAnnotating(true);
    try {
      const response = await dictionaryApi.bulkToggleDictionaryAutoAnnotate({
        dictionaryIds: targetDictionaryIds,
        enabled: actionEnabled,
      });
      await invalidate([QUERY_KEYS.DICTIONARIES]);

      if (hasApprovalRequest(response)) {
        toast.success(
          getResponseMessage(response)
          || (
            actionEnabled
              ? 'Đã tạo một request duyệt cho thao tác bật tự động chú thích hàng loạt.'
              : 'Đã tạo một request duyệt cho thao tác tắt tự động chú thích hàng loạt.'
          )
        );
      } else {
        const result = unwrapResponseData<DictionaryBulkAutoAnnotateResult>(response as ApiResponse<DictionaryBulkAutoAnnotateResult>);
        const changedCount = Number(result?.changedCount || 0);
        toast.success(
          actionEnabled
            ? `Đã bật tự động chú thích cho ${changedCount} thuật ngữ.`
            : `Đã tắt tự động chú thích cho ${changedCount} thuật ngữ.`
        );
      }

      setBulkAutoAnnotateModal({
        isOpen: false,
        enabled: true,
      });
    } catch (error) {
      console.error(error);
      toast.error(
        getErrorMessage(
          error,
          actionEnabled
            ? 'Không thể bật tự động chú thích hàng loạt.'
            : 'Không thể tắt tự động chú thích hàng loạt.'
        )
      );
    } finally {
      setIsBulkAutoAnnotating(false);
    }
  };

  const handleDelete = (itemId: string) => {
    const item = dictionaries.find((dictionary) => dictionary.id === itemId);
    if (item) {
      setDeleteModal({ isOpen: true, item });
    }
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
      const warnings = Number(summary.warnings || 0);
      toast.success(`Quét xong: ${savable} có thể lưu, ${warnings} cảnh báo, ${summary.errors || 0} lỗi.`);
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

  return (
    <div className="dictionary-list-page">
      <PageHeader
        className="dictionary-header"
        title="Quản Lý Từ Điển"
        description="Quản lý thuật ngữ và định nghĩa dùng chung trong hệ thống"
        search={(
          <div className="dictionary-search-box">
            <SearchInput
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Tìm kiếm thuật ngữ hoặc định nghĩa..."
            />
          </div>
        )}
        summary={(
          <div className="dictionary-summary">
            <span>Tổng: {dictionaries.length} mục từ</span>
          </div>
        )}
        actions={(
          <>
            <PageRefreshButton
              className="desktop-only"
              icon={<ReloadOutlined />}
              onClick={handleRefresh}
              disabled={isRefetching}
              isLoading={isRefetching}
              title="Làm mới danh sách"
            />
            <DataActionsMenu
              className="dictionary-data-actions-menu desktop-only"
              triggerClassName="dictionary-data-actions-menu__trigger"
              dropdownClassName="dictionary-data-actions-menu__dropdown"
              itemClassName="dictionary-data-actions-menu__item"
              chevronClassName="dictionary-data-actions-menu__chevron"
              triggerLabel="Công cụ dữ liệu"
              actions={dictionaryDataActions}
            />
            <PageAddButton icon={<PlusOutlined />} onClick={() => handleOpenModal()}>
              Thêm mục từ
            </PageAddButton>
          </>
        )}
      />

      <MobileFab
        onClick={() => setIsMobileFilterOpen(true)}
        icon={<FileSearchOutlined />}
        title="Tìm kiếm & bộ lọc"
      />

      <MobileDrawer
        isOpen={isMobileFilterOpen}
        onClose={() => setIsMobileFilterOpen(false)}
        title="Từ điển"
      >
        <div className="drawer-section">
          <label>Tìm kiếm</label>
          <SearchInput
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Tìm kiếm thuật ngữ hoặc định nghĩa..."
          />
        </div>

        <button
          className="drawer-add-btn"
          onClick={() => {
            handleOpenImport();
            setIsMobileFilterOpen(false);
          }}
        >
          <UploadOutlined /> Import Excel
        </button>

        <button
          className="drawer-add-btn drawer-bulk-btn"
          disabled={isLoading || isRefetching || !bulkActionCount || isBulkAutoAnnotating}
          onClick={() => {
            handleOpenBulkAutoAnnotate();
            setIsMobileFilterOpen(false);
          }}
        >
          <RetweetOutlined /> {bulkActionLabel}
        </button>

        <button
          className="drawer-add-btn"
          onClick={() => {
            handleOpenModal();
            setIsMobileFilterOpen(false);
          }}
        >
          <PlusOutlined /> Thêm mục từ
        </button>
      </MobileDrawer>

      <DictionaryTable
        dictionaries={paginatedDictionaries}
        isLoading={isLoading}
        onView={handleViewModal}
        onEdit={handleOpenModal}
        onDelete={handleDelete}
        onToggleAutoAnnotate={handleToggleAutoAnnotate}
        togglingId={togglingId}
      />

      <Pagination
        total={dictionaries.length}
        page={currentPage}
        limit={ITEMS_PER_PAGE}
        onPageChange={(page) => setCurrentPage(page)}
      />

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

      <ConfirmationModal
        isOpen={bulkAutoAnnotateModal.isOpen}
        onClose={() => {
          setBulkAutoAnnotateModal({ isOpen: false, enabled: true });
        }}
        onConfirm={handleConfirmBulkAutoAnnotate}
        title={bulkAutoAnnotateModal.enabled ? 'Bật tự động chú thích hàng loạt' : 'Tắt tự động chú thích hàng loạt'}
        message={(
          <div>
            {bulkAutoAnnotateModal.enabled
              ? `Bạn có chắc chắn muốn bật tự động chú thích cho ${bulkEnableCandidateIds.length} thuật ngữ trong danh sách hiện tại? Hệ thống sẽ tạo một yêu cầu duyệt duy nhất.`
              : `Bạn có chắc chắn muốn tắt tự động chú thích cho ${bulkDisableCandidateIds.length} thuật ngữ trong danh sách hiện tại? Hệ thống sẽ tạo một yêu cầu duyệt duy nhất.`}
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
        message={`Bạn có chắc chắn muốn xóa thuật ngữ "${deleteModal.item?.term}"? Hành động này không thể hoàn tác.`}
        confirmLabel="Xóa mục từ"
        isDanger
        isLoading={isDeleting}
      />
    </div>
  );
};

export default DictionaryListPage;
