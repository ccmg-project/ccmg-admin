// Bảng hiển thị danh sách người dùng
import React from 'react';
import { FiEdit2, FiTrash2, FiMail, FiPhone, FiEye } from 'react-icons/fi';

const UserTable = ({ users, onEdit, onDelete, onView }) => {
    return (
        <div className="table-container">
            <table className="user-table">
                <thead>
                    <tr>
                        <th style={{ width: '30%' }}>Thành viên</th>
                        <th style={{ width: '25%' }}>Liên hệ</th>
                        <th className="text-center" style={{ width: '100px' }}>Giới tính</th>
                        <th className="text-center" style={{ width: '120px' }}>Ngày sinh</th>
                        <th className="text-center" style={{ width: '150px' }}>Trạng thái</th>
                        <th className="text-center" style={{ width: '120px' }}>Thao tác</th>
                    </tr>
                </thead>
                <tbody>
                    {users.map((user) => (
                        <tr key={user.id}>
                            {/* Thông tin user */}
                            <td>
                                <div className="user-info">
                                    <div
                                        className="user-avatar"
                                        style={{ backgroundColor: user.avatarColor || '#6366f1' }}
                                    >
                                        {(user.userName || user.name || '?').charAt(0).toUpperCase()}
                                    </div>
                                    <div className="user-details">
                                        <span className="user-name text-truncate" style={{ maxWidth: '200px' }}>
                                            {user.userName || user.name || 'Chưa cập nhật'}
                                        </span>
                                        <span className="user-id">ID: {user.id.substring(0, 8)}...</span>
                                    </div>
                                </div>
                            </td>

                            {/* Liên hệ */}
                            <td>
                                <div className="contact-info">
                                    <div className="contact-item text-truncate" style={{ maxWidth: '250px' }}>
                                        <FiMail size={14} className="flex-shrink-0" />
                                        <span title={user.email}>{user.email || '---'}</span>
                                    </div>
                                    <div className="contact-item">
                                        <FiPhone size={14} className="flex-shrink-0" /> {user.phone || '---'}
                                    </div>
                                </div>
                            </td>

                            {/* Giới tính */}
                            <td className="text-center text-capitalize">{user.gender || '---'}</td>

                            {/* Ngày sinh */}
                            <td className="text-center">{user.bod ? new Date(user.bod).toLocaleDateString('vi-VN') : (user.dob || '---')}</td>

                            {/* Trạng thái */}
                            <td className="text-center">
                                <span className={`status-badge ${user.isActive === false ? 'status-inactive' : 'status-active'}`}>
                                    {user.isActive === false ? 'Đã khóa' : 'Hoạt động'}
                                </span>
                            </td>

                            {/* Các nút hành động */}
                            <td className="text-center">
                                <div className="actions-cell">
                                    <button className="action-btn view" onClick={() => onView(user)} title="Xem chi tiết">
                                        <FiEye />
                                    </button>
                                    <button className="action-btn edit" onClick={() => onEdit(user)} title="Chỉnh sửa">
                                        <FiEdit2 />
                                    </button>
                                    <button className="action-btn delete" onClick={() => onDelete(user)} title="Xóa">
                                        <FiTrash2 />
                                    </button>
                                </div>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

export default UserTable;
