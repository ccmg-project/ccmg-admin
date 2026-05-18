import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { FiPlus, FiRefreshCw, FiSearch, FiToggleRight, FiUploadCloud } from 'react-icons/fi';
import SearchInput from '../../../../components/common/SearchInput';
import Pagination from '../../../../components/common/Pagination';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import MobileDrawer from '../../../../components/common/MobileDrawer';
import MobileFab from '../../../../components/common/MobileFab';
import DataActionsMenu from '../../../../components/common/DataActionsMenu';
import useSearch from '../../../../hooks/useSearch';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import dictionaryApi from '../../../../services/dictionaryApi';
import DictionaryTable from './DictionaryTable';
import DictionaryModal from './DictionaryModal';
import DictionaryImportModal from './DictionaryImportModal';
import './DictionaryListPage.css';

const DictionaryListPage = () => {
  const { refresh, invalidate } = useAppRefresh();
  const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
  const [currentPage, setCurrentPage] = useState(1);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const itemsPerPage = 10;

  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isViewing, setIsViewing] = useState(false);
  const [currentDictionary, setCurrentDictionary] = useState(null);
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, item: null });
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState('');
  const [bulkAutoAnnotateModal, setBulkAutoAnnotateModal] = useState({
    isOpen: false,
    enabled: true,
  });
  const [isBulkAutoAnnotating, setIsBulkAutoAnnotating] = useState(false);
  const [bulkAutoAnnotateProgress, setBulkAutoAnnotateProgress] = useState({
    percent: 0,
    processed: 0,
    total: 0,
    stage: '',
  });

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importPreviewResult, setImportPreviewResult] = useState(null);
  const [importCommitResult, setImportCommitResult] = useState(null);
  const [isImporting, setIsImporting] = useState(false);

  const {
    data: dictionaries = [],
    isLoading,
    isRefetching,
  } = useQuery({
    queryKey: [QUERY_KEYS.DICTIONARIES, debouncedSearchTerm],
    queryFn: async () => {
      const response = await dictionaryApi.fetchDictionaries({
        ...(debouncedSearchTerm ? { search: debouncedSearchTerm } : {}),
      });
      return Array.isArray(response.data) ? response.data : [];
    },
    onError: () => toast.error('Không thể tải danh sách từ điển.'),
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchTerm]);

  const paginatedDictionaries = dictionaries.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );
  const bulkEnableCandidateIds = useMemo(
    () => dictionaries
      .filter((item) => !Boolean(item?.autoAnnotateEnabled))
      .map((item) => item?.id)
      .filter(Boolean),
    [dictionaries]
  );
  const bulkDisableCandidateIds = useMemo(
    () => dictionaries
      .filter((item) => Boolean(item?.autoAnnotateEnabled))
      .map((item) => item?.id)
      .filter(Boolean),
    [dictionaries]
  );
  // Ưu tiên thao tác bật trước; khi không còn mục để bật thì tự động chuyển sang tắt tất cả.
  const isBulkActionEnableMode = bulkEnableCandidateIds.length > 0;
  const bulkActionDictionaryIds = isBulkActionEnableMode ? bulkEnableCandidateIds : bulkDisableCandidateIds;
  const bulkActionCount = bulkActionDictionaryIds.length;
  const bulkActionLabel = isBulkActionEnableMode
    ? `Bật tự động chú thích (${bulkActionCount})`
    : `Tắt tất cả chú thích (${bulkActionCount})`;

  const handleRefresh = async () => {
    await refresh([QUERY_KEYS.DICTIONARIES]);
  };

  const handleOpenModal = (item = null) => {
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

  const handleViewModal = (item) => {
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

  const handleSubmit = async (formData) => {
    try {
      let response = null;
      if (isEditing && currentDictionary?.id) {
        response = await dictionaryApi.updateDictionary(currentDictionary.id, formData);
        if (response?.approvalRequest?.requestId) {
          toast.success(response.message || 'Đã cập nhật trên server test và gửi duyệt production.');
        } else {
          toast.success('Cập nhật từ điển thành công.');
        }
      } else {
        response = await dictionaryApi.createDictionary(formData);
        if (response?.approvalRequest?.requestId) {
          toast.success(response.message || 'Đã tạo trên server test và gửi duyệt production.');
        } else {
          toast.success('Tạo từ điển thành công.');
        }
      }

      await invalidate([QUERY_KEYS.DICTIONARIES]);
      handleCloseModal();
    } catch (error) {
      console.error(error);
      toast.error(error.message || 'Có lỗi xảy ra.');
    }
  };

  const handleToggleAutoAnnotate = async (item) => {
    if (!item?.id || togglingId) return;
    const nextEnabled = !Boolean(item.autoAnnotateEnabled);

    setTogglingId(item.id);
    try {
      const response = await dictionaryApi.toggleDictionaryAutoAnnotate(item.id, nextEnabled);
      await invalidate([QUERY_KEYS.DICTIONARIES]);

      if (response?.approvalRequest?.requestId) {
        toast.success(response.message || 'Đã cập nhật trên server test và gửi duyệt production.');
      } else {
        toast.success(nextEnabled ? 'Đã bật tự động chú thích.' : 'Đã tắt tự động chú thích.');
      }
    } catch (error) {
      console.error(error);
      toast.error(error.message || 'Không thể cập nhật trạng thái tự động chú thích.');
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
    setBulkAutoAnnotateProgress({
      percent: 0,
      processed: 0,
      total: 0,
      stage: '',
    });
  };
  const handleConfirmBulkAutoAnnotate = async () => {
    if (isBulkAutoAnnotating) return;
    const actionEnabled = Boolean(bulkAutoAnnotateModal.enabled);
    const targetDictionaryIds = actionEnabled ? bulkEnableCandidateIds : bulkDisableCandidateIds;
    if (!targetDictionaryIds.length) return;

    setIsBulkAutoAnnotating(true);
    setBulkAutoAnnotateProgress({
      percent: 0,
      processed: 0,
      total: 0,
      stage: 'prepare',
    });
    try {
      const response = await dictionaryApi.bulkToggleDictionaryAutoAnnotate({
        dictionaryIds: targetDictionaryIds,
        enabled: actionEnabled,
        onProgress: (progress) => {
          if (!progress || typeof progress !== 'object') return;

          setBulkAutoAnnotateProgress({
            percent: Number(progress.percent || 0),
            processed: Number(progress.processed || 0),
            total: Number(progress.total || 0),
            stage: String(progress.stage || ''),
          });
        },
      });
      await invalidate([QUERY_KEYS.DICTIONARIES]);

      if (response?.approvalRequest?.requestId) {
        toast.success(
          response.message
          || (
            actionEnabled
              ? 'Đã tạo một request duyệt cho thao tác bật tự động chú thích hàng loạt.'
              : 'Đã tạo một request duyệt cho thao tác tắt tự động chú thích hàng loạt.'
          )
        );
      } else {
        const result = response?.data || response;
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
      setBulkAutoAnnotateProgress({
        percent: 0,
        processed: 0,
        total: 0,
        stage: '',
      });
    } catch (error) {
      console.error(error);
      toast.error(
        error.message
        || (
          actionEnabled
            ? 'Không thể bật tự động chú thích hàng loạt.'
            : 'Không thể tắt tự động chú thích hàng loạt.'
        )
      );
    } finally {
      setIsBulkAutoAnnotating(false);
    }
  };

  const getBulkProgressLabel = () => {
    const stage = String(bulkAutoAnnotateProgress.stage || '').trim().toLowerCase();
    if (stage === 'primary_scan') return '\u0110ang qu\u00e9t ch\u00ednh';
    if (stage === 'rescan') return '\u0110ang qu\u00e9t b\u00f9';
    if (stage === 'completed') return 'Ho\u00e0n t\u1ea5t';
    return '\u0110ang chu\u1ea9n b\u1ecb';
  };

  const handleDelete = (itemId) => {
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
      if (response?.approvalRequest?.requestId) {
        toast.success(response.message || 'Đã xóa trên server test và gửi duyệt production.');
      } else {
        toast.success('Xóa từ điển thành công.');
      }
      setDeleteModal({ isOpen: false, item: null });
    } catch (error) {
      console.error(error);
      toast.error(error.message || 'Không thể xóa từ điển.');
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

  const handleImportPreview = async (file, sheetName = '') => {
    if (!file) {
      toast.error('Vui lòng chọn file để import.');
      return;
    }

    setIsImporting(true);
    try {
      const payload = await dictionaryApi.importDictionariesFromSpreadsheet(file, sheetName);
      const data = payload?.data || payload;
      setImportPreviewResult(data);
      setImportCommitResult(null);

      const summary = data?.summary || {};
      const savable = Number(summary.savable ?? summary.valid ?? 0);
      const warnings = Number(summary.warnings || 0);
      toast.success(`Quét xong: ${savable} có thể lưu, ${warnings} cảnh báo, ${summary.errors || 0} lỗi.`);
    } catch (error) {
      toast.error(error.message || 'Không thể quét file import từ điển.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleImportConfirm = async (previewId) => {
    if (!previewId) {
      toast.error('Thiếu mã phiên quét import.');
      return;
    }

    setIsImporting(true);
    try {
      const payload = await dictionaryApi.confirmDictionariesImport(previewId);
      const data = payload?.data || payload;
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
      toast.error(error.message || 'Không thể lưu dữ liệu import từ điển.');
    } finally {
      setIsImporting(false);
    }
  };

  const dictionaryDataActions = [
    {
      key: 'import',
      label: 'Import Excel',
      icon: <FiUploadCloud />,
      disabled: isImporting,
      onClick: handleOpenImport,
    },
    {
      key: 'bulk-auto-annotate',
      label: bulkActionLabel,
      icon: <FiToggleRight />,
      disabled: isLoading || isRefetching || !bulkActionCount || isBulkAutoAnnotating,
      onClick: handleOpenBulkAutoAnnotate,
    },
  ];

  return (
    <div className="dictionary-list-page">
      <div className="dictionary-header">
        <div className="header-info">
          <h2>Quản Lý Từ Điển</h2>
          <p>Quản lý thuật ngữ và định nghĩa dùng chung trong hệ thống</p>

          <div className="dictionary-search-box">
            <SearchInput
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Tìm kiếm thuật ngữ hoặc định nghĩa..."
            />
          </div>

          <div className="dictionary-summary">
            <span>Tổng: {dictionaries.length} mục từ</span>
          </div>
        </div>

        <div className="header-actions">
          <button
            className={`refresh-btn desktop-only ${isRefetching ? 'spinning' : ''}`}
            onClick={handleRefresh}
            disabled={isRefetching}
            title="Làm mới danh sách"
          >
            <FiRefreshCw />
          </button>
          <DataActionsMenu
            className="dictionary-data-actions-menu desktop-only"
            triggerClassName="dictionary-data-actions-menu__trigger"
            dropdownClassName="dictionary-data-actions-menu__dropdown"
            itemClassName="dictionary-data-actions-menu__item"
            chevronClassName="dictionary-data-actions-menu__chevron"
            triggerLabel="Công cụ dữ liệu"
            actions={dictionaryDataActions}
          />
          <button className="add-btn" onClick={() => handleOpenModal()}>
            <FiPlus /> Thêm mục từ
          </button>
        </div>
      </div>

      <MobileFab
        onClick={() => setIsMobileFilterOpen(true)}
        icon={<FiSearch />}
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
          <FiUploadCloud /> Import Excel
        </button>

        <button
          className="drawer-add-btn drawer-bulk-btn"
          disabled={isLoading || isRefetching || !bulkActionCount || isBulkAutoAnnotating}
          onClick={() => {
            handleOpenBulkAutoAnnotate();
            setIsMobileFilterOpen(false);
          }}
        >
          <FiToggleRight /> {bulkActionLabel}
        </button>

        <button
          className="drawer-add-btn"
          onClick={() => {
            handleOpenModal();
            setIsMobileFilterOpen(false);
          }}
        >
          <FiPlus /> Thêm mục từ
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
        limit={itemsPerPage}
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
          setBulkAutoAnnotateProgress({
            percent: 0,
            processed: 0,
            total: 0,
            stage: '',
          });
        }}
        onConfirm={handleConfirmBulkAutoAnnotate}
        title={bulkAutoAnnotateModal.enabled ? 'B\u1eadt t\u1ef1 \u0111\u1ed9ng ch\u00fa th\u00edch h\u00e0ng lo\u1ea1t' : 'T\u1eaft t\u1ef1 \u0111\u1ed9ng ch\u00fa th\u00edch h\u00e0ng lo\u1ea1t'}
        message={(
          <div>
            <div>
              {bulkAutoAnnotateModal.enabled
                ? `B\u1ea1n c\u00f3 ch\u1eafc ch\u1eafn mu\u1ed1n b\u1eadt t\u1ef1 \u0111\u1ed9ng ch\u00fa th\u00edch cho ${bulkEnableCandidateIds.length} thu\u1eadt ng\u1eef trong danh s\u00e1ch hi\u1ec7n t\u1ea1i? H\u1ec7 th\u1ed1ng s\u1ebd t\u1ea1o m\u1ed9t y\u00eau c\u1ea7u duy\u1ec7t duy nh\u1ea5t.`
                : `B\u1ea1n c\u00f3 ch\u1eafc ch\u1eafn mu\u1ed1n t\u1eaft t\u1ef1 \u0111\u1ed9ng ch\u00fa th\u00edch cho ${bulkDisableCandidateIds.length} thu\u1eadt ng\u1eef trong danh s\u00e1ch hi\u1ec7n t\u1ea1i? H\u1ec7 th\u1ed1ng s\u1ebd t\u1ea1o m\u1ed9t y\u00eau c\u1ea7u duy\u1ec7t duy nh\u1ea5t.`}
            </div>
            {isBulkAutoAnnotating && (
              <div style={{ marginTop: 12, fontSize: 14 }}>
                <div>
                  {getBulkProgressLabel()} - {Math.max(0, Math.min(100, Math.round(bulkAutoAnnotateProgress.percent || 0)))}%
                </div>
                <div>
                  {'\u0110\u00e3 x\u1eed l\u00fd'}: {bulkAutoAnnotateProgress.processed || 0}
                  {bulkAutoAnnotateProgress.total > 0 ? ` / ${bulkAutoAnnotateProgress.total}` : ''}
                </div>
              </div>
            )}
          </div>
        )}
        confirmLabel={bulkAutoAnnotateModal.enabled ? 'X\u00e1c nh\u1eadn b\u1eadt h\u00e0ng lo\u1ea1t' : 'X\u00e1c nh\u1eadn t\u1eaft h\u00e0ng lo\u1ea1t'}
        cancelLabel="H\u1ee7y"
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
