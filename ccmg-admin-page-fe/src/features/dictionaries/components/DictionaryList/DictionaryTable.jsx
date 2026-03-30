import React from 'react';
import { FiBookOpen, FiEdit2, FiEye, FiFileText, FiTrash2 } from 'react-icons/fi';
import './DictionaryTable.css';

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

const DictionaryTable = ({
  dictionaries,
  isLoading,
  onView,
  onEdit,
  onDelete,
  onToggleAutoAnnotate,
  togglingId = '',
}) => {
  return (
    <div className="dictionary-table-container">
      <table className="dictionary-data-table">
        <thead>
          <tr>
            <th style={{ width: '25%' }}>Thuật ngữ</th>
            <th>Định nghĩa</th>
            <th className="text-center" style={{ width: '155px' }}>
              Tự động chú thích
            </th>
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
              <td colSpan="5" className="text-center py-5">
                <div className="spinner-border text-primary" role="status">
                  <span className="visually-hidden">Loading...</span>
                </div>
              </td>
            </tr>
          ) : dictionaries.length === 0 ? (
            <tr>
              <td colSpan="5" className="text-center empty-cell">
                <div className="empty-state">
                  <FiFileText className="empty-icon" />
                  <p>Chưa có mục từ nào phù hợp</p>
                </div>
              </td>
            </tr>
          ) : (
            dictionaries.map((item) => (
              <tr key={item.id}>
                <td data-label="Thuật ngữ">
                  <div className="dictionary-term" title={item.term}>
                    <FiBookOpen className="term-icon" />
                    <span>{item.term}</span>
                  </div>
                </td>
                <td data-label="Định nghĩa">
                  <div className="dictionary-definition" title={item.definition}>
                    {item.definition}
                  </div>
                </td>
                <td data-label="Tự động chú thích" className="text-center">
                  <button
                    type="button"
                    className={`auto-annotate-toggle ${item.autoAnnotateEnabled ? 'active' : ''}`}
                    onClick={() => onToggleAutoAnnotate(item)}
                    disabled={togglingId === item.id}
                    title={item.autoAnnotateEnabled ? 'Tắt tự động chú thích' : 'Bật tự động chú thích'}
                  >
                    <span className="toggle-dot" />
                  </button>
                </td>
                <td data-label="Cập nhật" className="text-center">
                  {formatDateTime(item.updatedAt || item.createdAt)}
                </td>
                <td data-label="Thao tác">
                  <div className="actions-cell">
                    <button className="action-btn view" onClick={() => onView(item)} title="Xem chi tiết">
                      <FiEye />
                    </button>
                    <button className="action-btn edit" onClick={() => onEdit(item)} title="Chỉnh sửa">
                      <FiEdit2 />
                    </button>
                    <button className="action-btn delete" onClick={() => onDelete(item.id)} title="Xóa">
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
  );
};

export default DictionaryTable;
