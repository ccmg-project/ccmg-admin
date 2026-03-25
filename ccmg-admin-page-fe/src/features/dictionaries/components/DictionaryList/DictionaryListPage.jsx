import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { FiPlus, FiRefreshCw, FiSearch } from 'react-icons/fi';
import SearchInput from '../../../../components/common/SearchInput';
import Pagination from '../../../../components/common/Pagination';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import MobileDrawer from '../../../../components/common/MobileDrawer';
import MobileFab from '../../../../components/common/MobileFab';
import useSearch from '../../../../hooks/useSearch';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import dictionaryApi from '../../../../services/dictionaryApi';
import DictionaryTable from './DictionaryTable';
import DictionaryModal from './DictionaryModal';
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

      <ConfirmationModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, item: null })}
        onConfirm={onConfirmDelete}
        title="Xóa mục từ"
        message={`Bạn có chắc chắn muốn xóa thuật ngữ "${deleteModal.item?.term}"? Hành động này không thể hoàn tác.`}
        confirmLabel="Xóa mục từ"
        isDanger={true}
        isLoading={isDeleting}
      />
    </div>
  );
};

export default DictionaryListPage;
