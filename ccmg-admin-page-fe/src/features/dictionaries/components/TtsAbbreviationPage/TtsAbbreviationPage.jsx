import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FiEdit2, FiEye, FiFileText, FiPlus, FiRefreshCw, FiTrash2, FiVolume2 } from 'react-icons/fi';
import { toast } from 'react-toastify';
import SearchInput from '../../../../components/common/SearchInput';
import Pagination from '../../../../components/common/Pagination';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import useSearch from '../../../../hooks/useSearch';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import ttsAbbreviationApi from '../../../../services/ttsAbbreviationApi';
import { normalizeMultilineContent, normalizeQuestionContent } from '../../../../utils/stringUtils';
import '../DictionaryList/DictionaryListPage.css';
import '../DictionaryList/DictionaryTable.css';
import '../DictionaryList/DictionaryModal.css';
import './TtsAbbreviationPage.css';

const DEFAULT_FORM_DATA = {
  abbreviation: '',
  definition: '',
};

const ITEMS_PER_PAGE = 10;

const normalizeText = (value) => String(value || '').trim();

const formatDateTime = (value) => {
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

// Chuẩn hóa dữ liệu trả về để UI chỉ dùng đúng 2 trường nghiệp vụ.
const toViewRow = (item = {}) => ({
  id: normalizeText(item.id),
  abbreviation: normalizeText(item.abbreviation),
  definition: normalizeText(item.expansion),
  updatedAt: item.updatedAt || item.createdAt || null,
});

const TtsAbbreviationModal = ({
  show,
  isEditing,
  isViewing,
  initialData,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const [formData, setFormData] = useState(DEFAULT_FORM_DATA);

  useEffect(() => {
    if (!show) {
      setFormData(DEFAULT_FORM_DATA);
      return;
    }

    if (!initialData) {
      setFormData(DEFAULT_FORM_DATA);
      return;
    }

    setFormData({
      abbreviation: normalizeText(initialData.abbreviation),
      definition: normalizeText(initialData.definition),
    });
  }, [show, initialData]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (isViewing) return;

    const abbreviation = normalizeQuestionContent(formData.abbreviation);
    const definition = normalizeMultilineContent(formData.definition);

    if (!abbreviation) {
      toast.warning('Vui lòng nhập từ viết tắt.');
      return;
    }

    if (!definition) {
      toast.warning('Vui lòng nhập định nghĩa.');
      return;
    }

    onSubmit({ abbreviation, definition });
  };

  if (!show) return null;

  return (
    <div className="dictionary-modal" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="dictionary-modal-content">
        <div className="dictionary-modal-header">
          <h3>{isViewing ? 'Chi tiết từ viết tắt' : isEditing ? 'Cập nhật từ viết tắt' : 'Thêm từ viết tắt mới'}</h3>
          <button type="button" className="close-btn-custom" onClick={onClose}>
            &times;
          </button>
        </div>

        {/* Không dùng thẻ form lồng sâu để tránh xung đột submit ngoài ý muốn */}
        <form className="dictionary-modal-body" onSubmit={handleSubmit}>
          <div className="form-group-custom">
            <label>
              Từ viết tắt {!isViewing && <span className="text-danger">*</span>}
            </label>
            <input
              name="abbreviation"
              type="text"
              className="form-input-custom"
              value={formData.abbreviation}
              onChange={handleChange}
              placeholder={isViewing ? '' : 'VD: BĐS, HTTTL...'}
              readOnly={isViewing}
              autoFocus={!isViewing}
            />
          </div>

          <div className="form-group-custom">
            <label>
              Định nghĩa {!isViewing && <span className="text-danger">*</span>}
            </label>
            <textarea
              name="definition"
              rows={5}
              className="form-input-custom dictionary-definition-input"
              value={formData.definition}
              onChange={handleChange}
              placeholder={isViewing ? '' : 'Nhập nội dung mở rộng khi đọc giọng...'}
              readOnly={isViewing}
            />
          </div>

          <div className="dictionary-modal-footer">
            <button type="button" className="btn-cancel" onClick={onClose}>
              {isViewing ? 'Đóng' : 'Hủy bỏ'}
            </button>

            {!isViewing && (
              <button type="submit" className="btn-submit" disabled={isSubmitting}>
                {isEditing ? 'Lưu thay đổi' : 'Tạo mục từ'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

const TtsAbbreviationPage = () => {
  const { refresh, invalidate } = useAppRefresh();
  const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
  const [currentPage, setCurrentPage] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isViewing, setIsViewing] = useState(false);
  const [currentItem, setCurrentItem] = useState(null);
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, item: null });
  const [isDeleting, setIsDeleting] = useState(false);

  const {
    data: ttsAbbreviations = [],
    isLoading,
    isRefetching,
  } = useQuery({
    queryKey: [QUERY_KEYS.TTS_ABBREVIATIONS],
    queryFn: async () => {
      const payload = await ttsAbbreviationApi.fetchTtsAbbreviations({ includeInactive: true });
      return Array.isArray(payload?.data) ? payload.data : [];
    },
    onError: () => {
      toast.error('Không thể tải danh sách từ viết tắt.');
    },
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchTerm]);

  const viewRows = useMemo(() => ttsAbbreviations.map(toViewRow), [ttsAbbreviations]);

  // Cho phép tìm cả theo từ viết tắt và định nghĩa để đồng nhất trải nghiệm với trang từ điển.
  const filteredRows = useMemo(() => {
    const keyword = normalizeQuestionContent(debouncedSearchTerm).toLowerCase();
    if (!keyword) return viewRows;

    return viewRows.filter((row) => {
      const abbreviation = normalizeQuestionContent(row.abbreviation).toLowerCase();
      const definition = normalizeQuestionContent(row.definition).toLowerCase();
      return abbreviation.includes(keyword) || definition.includes(keyword);
    });
  }, [viewRows, debouncedSearchTerm]);

  const paginatedRows = useMemo(
    () => filteredRows.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE),
    [filteredRows, currentPage]
  );

  const handleRefresh = async () => {
    await refresh([QUERY_KEYS.TTS_ABBREVIATIONS]);
  };

  const handleOpenCreate = () => {
    setCurrentItem(null);
    setIsEditing(false);
    setIsViewing(false);
    setShowModal(true);
  };

  const handleOpenEdit = (item) => {
    setCurrentItem(item);
    setIsEditing(true);
    setIsViewing(false);
    setShowModal(true);
  };

  const handleOpenView = (item) => {
    setCurrentItem(item);
    setIsEditing(false);
    setIsViewing(true);
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setCurrentItem(null);
    setIsEditing(false);
    setIsViewing(false);
  };

  const handleSubmit = async (formPayload) => {
    setIsSubmitting(true);
    try {
      // API backend dùng tên trường `expansion`, còn UI giữ nhãn dễ hiểu là `definition`.
      const payload = {
        abbreviation: formPayload.abbreviation,
        expansion: formPayload.definition,
      };

      if (isEditing && currentItem?.id) {
        await ttsAbbreviationApi.updateTtsAbbreviation(currentItem.id, payload);
        toast.success('Cập nhật từ viết tắt thành công.');
      } else {
        await ttsAbbreviationApi.createTtsAbbreviation(payload);
        toast.success('Tạo từ viết tắt thành công.');
      }

      await invalidate([QUERY_KEYS.TTS_ABBREVIATIONS]);
      handleCloseModal();
    } catch (error) {
      toast.error(error.message || 'Không thể lưu từ viết tắt.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (item) => {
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
      toast.error(error.message || 'Không thể xóa từ viết tắt.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="dictionary-list-page tts-abbreviation-page">
      <div className="dictionary-header">
        <div className="header-info">
          <h2>Quản Lý Từ Viết Tắt</h2>
          <p>Quản lý từ viết tắt và định nghĩa dùng cho tạo giọng đọc tự động.</p>

          <div className="dictionary-search-box">
            <SearchInput
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Tìm kiếm từ viết tắt hoặc định nghĩa..."
            />
          </div>

          <div className="dictionary-summary">
            <span>Tổng: {filteredRows.length} mục từ</span>
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className={`refresh-btn ${isRefetching ? 'spinning' : ''}`}
            onClick={handleRefresh}
            disabled={isRefetching}
            title="Làm mới danh sách"
          >
            <FiRefreshCw />
          </button>

          <button type="button" className="add-btn" onClick={handleOpenCreate}>
            <FiPlus />
            Thêm mục từ
          </button>
        </div>
      </div>

      <div className="dictionary-table-container">
        <table className="dictionary-data-table">
          <thead>
            <tr>
              <th style={{ width: '28%' }}>Từ viết tắt</th>
              <th>Định nghĩa</th>
              <th className="text-center" style={{ width: '180px' }}>
                Cập nhật
              </th>
              <th className="text-center" style={{ width: '160px' }}>
                Thao tác
              </th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan="4" className="text-center py-5">
                  <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Loading...</span>
                  </div>
                </td>
              </tr>
            ) : paginatedRows.length === 0 ? (
              <tr>
                <td colSpan="4" className="text-center empty-cell">
                  <div className="empty-state">
                    <FiFileText className="empty-icon" />
                    <p>Chưa có mục từ viết tắt phù hợp</p>
                  </div>
                </td>
              </tr>
            ) : (
              paginatedRows.map((item) => (
                <tr key={item.id}>
                  <td data-label="Từ viết tắt">
                    <div className="dictionary-term" title={item.abbreviation}>
                      <FiVolume2 className="term-icon tts-term-icon" />
                      <span>{item.abbreviation || '--'}</span>
                    </div>
                  </td>
                  <td data-label="Định nghĩa">
                    <div className="dictionary-definition" title={item.definition}>
                      {item.definition || '--'}
                    </div>
                  </td>
                  <td data-label="Cập nhật" className="text-center">
                    {formatDateTime(item.updatedAt)}
                  </td>
                  <td data-label="Thao tác">
                    <div className="actions-cell">
                      <button type="button" className="action-btn view" onClick={() => handleOpenView(item)} title="Xem chi tiết">
                        <FiEye />
                      </button>
                      <button type="button" className="action-btn edit" onClick={() => handleOpenEdit(item)} title="Chỉnh sửa">
                        <FiEdit2 />
                      </button>
                      <button type="button" className="action-btn delete" onClick={() => handleDelete(item)} title="Xóa">
                        <FiTrash2 />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Pagination
        total={filteredRows.length}
        page={currentPage}
        limit={ITEMS_PER_PAGE}
        onPageChange={(page) => setCurrentPage(page)}
      />

      <TtsAbbreviationModal
        show={showModal}
        isEditing={isEditing}
        isViewing={isViewing}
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
