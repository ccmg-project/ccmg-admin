// Bảng hiển thị danh sách người dùng
import React from 'react';
import { FiEdit2, FiEye, FiMail, FiPhone, FiTrash2 } from 'react-icons/fi';

const getStatusLabel = (status) => (status === 'inactive' ? 'Đã khóa' : 'Hoạt động');

const UserTable = ({ users, onEdit, onDelete, onView }) => {
    return (
        <div className="table-container">
            <table className="user-table">
                <thead>
                    <tr>
                        <th style={{ width: '28%' }}>Thành viên</th>
                        <th style={{ width: '24%' }}>Liên hệ</th>
                        <th className="text-center" style={{ width: '120px' }}>Giới tính</th>
                        <th className="text-center" style={{ width: '120px' }}>Ngày sinh</th>
                        <th className="text-center" style={{ width: '130px' }}>Nhà cung cấp</th>
                        <th className="text-center" style={{ width: '130px' }}>Trạng thái</th>
                        <th className="text-center" style={{ width: '120px' }}>Thao tác</th>
                    </tr>
                </thead>

                <tbody>
                    {users.map((user) => (
                        <tr key={user.id}>
                            <td>
                                <div className="user-info">
                                    <div className="user-avatar" style={{ backgroundColor: user.avatarColor || 'var(--color-primary)' }}>
                                        {(user.name || '?').charAt(0).toUpperCase()}
                                    </div>
                                    <div className="user-details">
                                        <span className="user-name text-truncate" style={{ maxWidth: '200px' }}>
                                            {user.name || 'Chưa cập nhật'}
                                        </span>
                                        <span className="user-id">ID: {user.id.substring(0, 8)}...</span>
                                    </div>
                                </div>
                            </td>

                            <td>
                                <div className="contact-info">
                                    <div className="contact-item text-truncate" style={{ maxWidth: '250px' }}>
                                        <FiMail size={14} className="flex-shrink-0" />
                                        <span title={user.email}>{user.email || '---'}</span>
                                    </div>
                                    <div className="contact-item">
                                        <FiPhone size={14} className="flex-shrink-0" /> {user.phoneNumber || '---'}
                                    </div>
                                </div>
                            </td>

                            <td className="text-center">{user.genderLabel || 'Khác'}</td>
                            <td className="text-center">{user.bod ? new Date(user.bod).toLocaleDateString('vi-VN') : '---'}</td>
                            <td className="text-center text-capitalize">{user.provider || 'email'}</td>
                            <td className="text-center">
                                <span className={`status-badge ${user.status === 'inactive' ? 'status-inactive' : 'status-active'}`}>
                                    {getStatusLabel(user.status)}
                                </span>
                            </td>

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
