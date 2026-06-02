// Bảng hiển thị danh sách chủ đề
import React from 'react';
import { Link } from 'react-router-dom';
import { FiBookOpen, FiEdit2, FiTrash2, FiEye, FiFileText } from 'react-icons/fi';
import './TopicTable.css';

const TopicTable = ({ topics, isLoading, courseId, onView, onEdit, onDelete }) => {
    return (
        <div className="table-container topic-table-container">
            <table className="data-table topic-data-table">
                <thead>
                    <tr>
                        <th style={{ width: '35%' }}>Tên Chủ đề</th>
                        <th>Mô tả</th>
                        <th className="text-center" style={{ width: '200px' }}>Thao tác</th>
                    </tr>
                </thead>
                <tbody>
                    {/* Loading state */}
                    {isLoading ? (
                        <tr>
                            <td colSpan="3" className="text-center py-5">
                                <div className="spinner-border text-primary" role="status">
                                    <span className="visually-hidden">Loading...</span>
                                </div>
                            </td>
                        </tr>
                    ) : topics.length === 0 ? (
                        // Empty state
                        <tr>
                            <td colSpan="3" className="text-center topic-empty-cell">
                                <div className="topic-empty-state">
                                    <FiFileText className="topic-empty-icon" />
                                    <p>Chưa có chủ đề nào trong mục này</p>
                                </div>
                            </td>
                        </tr>
                    ) : (
                        // Danh sách chủ đề
                        topics.map((topic) => (
                            <tr key={topic.id}>
                                <td>
                                    <Link
                                        to={`/topics/${topic.id}/lessons?courseId=${courseId}`}
                                        className="text-decoration-none fw-bold text-truncate d-block topic-name-link"
                                        title={topic.topicName}
                                    >
                                        <FiBookOpen className="me-2 text-primary" />
                                        {topic.topicName}
                                    </Link>
                                </td>
                                <td>
                                    <div
                                        className="text-truncate topic-description-text"
                                        style={{ maxWidth: '100%' }}
                                        title={topic.description}
                                    >
                                        {topic.description || 'Không có mô tả'}
                                    </div>
                                </td>
                                <td>
                                    {/* Các nút hành động */}
                                    <div className="actions-cell">
                                        <button
                                            className="action-btn view"
                                            onClick={() => onView(topic)}
                                            title="Xem chi tiết"
                                        >
                                            <FiEye />
                                        </button>
                                        <Link
                                            to={`/topics/${topic.id}/lessons?courseId=${courseId}`}
                                            className="action-btn view"
                                            title="Xem bài học"
                                        >
                                            <FiBookOpen />
                                        </Link>
                                        <button
                                            className="action-btn edit"
                                            onClick={() => onEdit(topic)}
                                            title="Sửa"
                                        >
                                            <FiEdit2 />
                                        </button>
                                        <button
                                            className="action-btn delete"
                                            onClick={() => onDelete(topic.id)}
                                            title="Xóa"
                                        >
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

export default TopicTable;
