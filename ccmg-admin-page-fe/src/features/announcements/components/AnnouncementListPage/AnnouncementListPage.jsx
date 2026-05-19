// Trang danh sách thông báo - hỗ trợ kéo thả để sắp xếp
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FiPlus, FiSearch, FiEdit2, FiTrash2, FiCalendar, FiBell, FiInfo, FiRefreshCw, FiInbox, FiMove, FiEye, FiArrowUp, FiArrowDown } from 'react-icons/fi';
import { DndProvider, useDrag, useDrop } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { ANNOUNCEMENT_TYPES, ANNOUNCEMENT_TYPE_LABELS } from '../../constants';
import AnnouncementModal from '../../components/AnnouncementModal/AnnouncementModal';
import {
    fetchAnnouncements,
    createAnnouncement,
    updateAnnouncement,
    reorderAnnouncements,
    deleteAnnouncement,
} from '../../../../services/announcementApi';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import Pagination from '../../../../components/common/Pagination';
import SearchInput from '../../../../components/common/SearchInput';
import MobileDrawer from '../../../../components/common/MobileDrawer';
import MobileFab from '../../../../components/common/MobileFab';
import useSearch from '../../../../hooks/useSearch';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import { normalizeSpaces } from '../../../../utils/stringUtils';
import './AnnouncementListPage.css';

// Component hàng có thể kéo thả
const DraggableRow = ({ item, index, moveRow, onDragEnd, children }) => {
    const ref = React.useRef(null);
    const [{ handlerId }, drop] = useDrop({
        accept: 'row',
        collect(monitor) {
            return {
                handlerId: monitor.getHandlerId(),
            };
        },
        hover(item, monitor) {
            if (!ref.current) return;
            const dragIndex = item.index;
            const hoverIndex = index;
            if (dragIndex === hoverIndex) return;
            const hoverBoundingRect = ref.current?.getBoundingClientRect();
            const hoverMiddleY = (hoverBoundingRect.bottom - hoverBoundingRect.top) / 2;
            const clientOffset = monitor.getClientOffset();
            const hoverClientY = clientOffset.y - hoverBoundingRect.top;
            if (dragIndex < hoverIndex && hoverClientY < hoverMiddleY) return;
            if (dragIndex > hoverIndex && hoverClientY > hoverMiddleY) return;
            moveRow(dragIndex, hoverIndex);
            item.index = hoverIndex;
        },
    });

    const [{ isDragging }, drag] = useDrag({
        type: 'row',
        item: () => {
            return { id: item.id, index };
        },
        collect: (monitor) => ({
            isDragging: monitor.isDragging(),
        }),
        end: (item, monitor) => {
            if (onDragEnd) onDragEnd();
        }
    });

    const opacity = isDragging ? 0 : 1;
    drag(drop(ref));

    return (
        <tr ref={ref} className={`draggable-row ${isDragging ? 'dragging' : ''}`} style={{ opacity }} data-handler-id={handlerId}>
            {children}
        </tr>
    );
};

const AnnouncementListPage = () => {
    // Lấy danh sách thông báo
    const { data: announcements = [], isLoading } = useQuery({
        queryKey: [QUERY_KEYS.ANNOUNCEMENTS],
        queryFn: async () => {
            const response = await fetchAnnouncements();
            return Array.isArray(response.data) ? response.data : [];
        },
    });

    const queryClient = useQueryClient(); // Giữ để setQueryData (cập nhật dữ liệu)
    const { refresh, invalidate } = useAppRefresh();

    // State
    const [filter, setFilter] = useState('all');
    const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedItem, setSelectedItem] = useState(null);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isViewMode, setIsViewMode] = useState(false);
    const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
    const [hasPendingReorder, setHasPendingReorder] = useState(false);
    const [isSavingReorder, setIsSavingReorder] = useState(false);

    const [deleteModal, setDeleteModal] = useState({ isOpen: false, item: null });
    const [isDeleting, setIsDeleting] = useState(false);

    // Phân trang
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    // Lọc dữ liệu
    const filteredAnnouncements = announcements.filter(item => {
        const matchesSearch = normalizeSpaces(item.title).toLowerCase().includes(normalizeSpaces(debouncedSearchTerm).toLowerCase());
        let matchesFilter = true;
        if (filter === 'active') matchesFilter = item.effectiveStatus;
        else if (filter === 'hidden') matchesFilter = !item.effectiveStatus;
        return matchesSearch && matchesFilter;
    });

    // Phân trang
    const paginatedAnnouncements = filteredAnnouncements.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
    );

    // Reset trang khi filter thay đổi
    useEffect(() => {
        setCurrentPage(1);
    }, [filter, debouncedSearchTerm]);

    // Khi danh sách được đồng bộ lại từ server thì reset cờ thay đổi cục bộ.
    useEffect(() => {
        setHasPendingReorder(false);
    }, [announcements]);

    // Di chuyển hàng khi kéo thả
    const moveRow = (dragIndex, hoverIndex) => {
        if (filter !== 'all' || debouncedSearchTerm) return;

        queryClient.setQueryData([QUERY_KEYS.ANNOUNCEMENTS], (oldAnnouncements) => {
            if (!oldAnnouncements) return [];
            const newAnnouncements = [...oldAnnouncements];
            const [draggedItem] = newAnnouncements.splice(dragIndex, 1);
            newAnnouncements.splice(hoverIndex, 0, draggedItem);
            return newAnnouncements;
        });
    };

    // Hàm xử lý di chuyển bằng nút (Mobile)
    const handleMoveRow = (index, direction) => {
        // direction: -1 (Lên), 1 (Xuống)
        if (filter !== 'all' || debouncedSearchTerm) return;

        const currentAnnouncements = queryClient.getQueryData([QUERY_KEYS.ANNOUNCEMENTS]);
        if (!currentAnnouncements) return;

        const newIndex = index + direction;
        if (newIndex < 0 || newIndex >= currentAnnouncements.length) return;

        // Cập nhật dữ liệu cục bộ và đánh dấu có thay đổi thứ tự chưa lưu.
        moveRow(index, newIndex);
        handleDragEnd();
    };

    // Đánh dấu đã thay đổi thứ tự và cập nhật số ưu tiên hiển thị ngay trên UI.
    const handleDragEnd = () => {
        const currentAnnouncements = queryClient.getQueryData([QUERY_KEYS.ANNOUNCEMENTS]);
        if (!currentAnnouncements) return;

        const hasChanged = currentAnnouncements.some(
            (item, index) => {
                const currentOrder = Number.isInteger(item?.order) ? item.order : 0;
                return Number(currentOrder) !== Number(index + 1);
            }
        );
        setHasPendingReorder(hasChanged);
    };

    // Lưu thứ tự mới về backend chỉ bằng một request.
    const handleSaveReorder = async () => {
        const currentAnnouncements = queryClient.getQueryData([QUERY_KEYS.ANNOUNCEMENTS]);
        if (!currentAnnouncements) return;

        const updates = currentAnnouncements
            .map((item, index) => ({ id: item.id, order: index + 1 }))
            .filter((item) => {
                const current = currentAnnouncements.find((announcement) => announcement.id === item.id);
                const currentOrder = Number.isInteger(current?.order) ? current.order : 0;
                return Number(currentOrder) !== Number(item.order);
            });

        if (updates.length === 0) {
            setHasPendingReorder(false);
            toast.info('Không có thay đổi thứ tự cần lưu.');
            return;
        }

        setIsSavingReorder(true);
        try {
            const response = await reorderAnnouncements(updates);
            if (response?.queued) {
                toast.info(response.message || 'Đã gửi 1 request duyệt thay đổi thứ tự thông báo.');
            } else {
                toast.success('Đã lưu thứ tự ưu tiên thông báo.');
            }

            setHasPendingReorder(false);
            invalidate([QUERY_KEYS.ANNOUNCEMENTS]);
        } catch (error) {
            console.error('Lỗi lưu thứ tự ưu tiên:', error);
            toast.error('Không thể lưu thứ tự mới');
            invalidate([QUERY_KEYS.ANNOUNCEMENTS]);
        } finally {
            setIsSavingReorder(false);
        }
    };

    const getTypeIcon = (type) => {
        switch (type) {
            case ANNOUNCEMENT_TYPES.EXAM: return <FiCalendar />;
            case ANNOUNCEMENT_TYPES.SYSTEM: return <FiBell />;
            case ANNOUNCEMENT_TYPES.NEWS: return <FiInfo />;
            default: return <FiInfo />;
        }
    };

    // Làm mới danh sách
    const handleRefresh = async () => {
        setIsRefreshing(true);
        await refresh([QUERY_KEYS.ANNOUNCEMENTS]);
        setIsRefreshing(false);
    };

    // Lưu thông báo
    const handleSave = async (formData) => {
        try {
            if (selectedItem) {
                const response = await updateAnnouncement(selectedItem.id, formData);
                if (response?.queued) {
                    toast.info(response.message || 'Đã gửi request duyệt cập nhật thông báo.');
                } else {
                    toast.success('Cập nhật thông báo thành công! 🎉');
                }
            } else {
                const response = await createAnnouncement(formData);
                if (response?.queued) {
                    toast.info(response.message || 'Đã gửi request duyệt tạo thông báo.');
                } else {
                    toast.success('Tạo thông báo mới thành công! 🚀');
                }
            }
            invalidate([QUERY_KEYS.ANNOUNCEMENTS]);
            setIsModalOpen(false);
        } catch (error) {
            console.error("Lỗi lưu thông báo:", error);
            toast.error("Có lỗi xảy ra: " + error.message);
        }
    };

    // Xóa thông báo
    const handleDelete = (id) => {
        const item = announcements.find(a => a.id === id);
        if (item) {
            setDeleteModal({ isOpen: true, item });
        }
    };

    const onConfirmDelete = async () => {
        const { item } = deleteModal;
        if (!item) return;

        setIsDeleting(true);
        try {
            const response = await deleteAnnouncement(item.id);

            invalidate([QUERY_KEYS.ANNOUNCEMENTS]);

            if (response?.queued) {
                toast.info(response.message || 'Đã gửi request duyệt xóa thông báo.');
            } else {
                toast.success('Đã xóa thông báo.');
            }
            setDeleteModal({ isOpen: false, item: null });
        } catch (error) {
            console.error("Lỗi xóa:", error);
            toast.error("Không thể xóa thông báo: " + error.message);
            setDeleteModal({ isOpen: false, item: null });
        } finally {
            setIsDeleting(false);
        }
    };

    // Chỉnh sửa
    const handleEdit = (item) => {
        setSelectedItem(item);
        setIsViewMode(false);
        setIsModalOpen(true);
    };

    // Xem chi tiết
    const handleView = (item) => {
        setSelectedItem(item);
        setIsViewMode(true);
        setIsModalOpen(true);
    };

    // Bật/tắt trạng thái hiển thị
    const handleToggleStatus = async (item) => {
        // Logic: Nếu đang hiện (Green) -> Muốn tắt. Nếu đang ẩn (Gray) -> Muốn bật.
        const desiredActive = !item.effectiveStatus;

        // Cập nhật dữ liệu hiển thị ngay để giao diện phản hồi tức thì
        const newData = {
            ...item,
            status: desiredActive ? 'active' : 'inactive',
            effectiveStatus: desiredActive,
        };
            queryClient.setQueryData([QUERY_KEYS.ANNOUNCEMENTS], (old) =>
                old ? old.map(a => a.id === item.id ? newData : a) : []
            );

        try {
            const response = await updateAnnouncement(item.id, { status: desiredActive ? 'active' : 'inactive' });
            if (response?.queued) {
                toast.info(response.message || 'Đã gửi request duyệt cập nhật trạng thái thông báo.');
                queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.ANNOUNCEMENTS] });
                return;
            }

            // Thông báo kết quả rõ ràng cho user
            const now = new Date();
            const start = item.startDate ? new Date(item.startDate) : null;
            const end = item.endDate ? new Date(item.endDate) : null;
            const isFuture = start && start > now;
            const isExpired = end && end < now;

            if (desiredActive && isFuture) {
                toast.info('Đã bật thông báo (Đang ở chế độ CHỜ đến giờ bắt đầu).');
            } else if (desiredActive && isExpired) {
                toast.warning('Đã bật, nhưng thông báo đã HẾT HẠN (Vui lòng gia hạn nếu muốn hiển thị).');
            } else {
                toast.success(`Đã ${desiredActive ? 'hiển thị' : 'ẩn'} thông báo.`);
            }

            queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.ANNOUNCEMENTS] });
        } catch (error) {
            console.error("Lỗi cập nhật trạng thái:", error);
            toast.error("Không thể cập nhật trạng thái: " + error.message);
            queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.ANNOUNCEMENTS] });
        }
    };

    // Format ngày tháng
    const formatDate = (dateString) => {
        if (!dateString) return '---';
        return new Date(dateString).toLocaleDateString('vi-VN', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
    };

    if (isLoading) {
        return (
            <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '400px' }}>
                <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Đang tải...</span>
                </div>
            </div>
        );
    }

    return (
        <div className="announcement-page">
            {/* Header */}
            <div className="announcement-header">
                <div className="header-content">
                    <h2>Quản Lý Tin Tức & Thông Báo</h2>
                    <p>Tạo và quản lý các thông báo hiển thị trên ứng dụng</p>
                </div>
                <button className="add-btn" onClick={() => { setSelectedItem(null); setIsViewMode(false); setIsModalOpen(true); }}>
                    <FiPlus /> Thêm Thông Báo
                </button>
            </div>


            {/* Thanh điều khiển */}
            <div className="controls-bar announcement-desktop-only">
                <div className="tabs">
                    <button
                        className={`tab-btn ${filter === 'all' ? 'active' : ''}`}
                        onClick={() => setFilter('all')}
                    >
                        Tất cả
                    </button>
                    <button
                        className={`tab-btn ${filter === 'active' ? 'active' : ''}`}
                        onClick={() => setFilter('active')}
                    >
                        Đang hiển thị
                    </button>
                    <button
                        className={`tab-btn ${filter === 'hidden' ? 'active' : ''}`}
                        onClick={() => setFilter('hidden')}
                    >
                        Đã ẩn
                    </button>
                </div>

                <div className="search-box">
                    <SearchInput
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Tìm kiếm thông báo..."
                        className="w-100"
                    />
                </div>

                <button
                    className={`save-order-btn ${hasPendingReorder ? 'has-changes' : ''}`}
                    onClick={handleSaveReorder}
                    disabled={isSavingReorder || !hasPendingReorder || filter !== 'all' || Boolean(debouncedSearchTerm)}
                    title="Lưu thứ tự ưu tiên mới"
                >
                    {isSavingReorder ? 'Đang lưu...' : 'Lưu thứ tự'}
                </button>

                <button
                    className={`refresh-btn ${isRefreshing ? 'spinning' : ''}`}
                    onClick={handleRefresh}
                    title="Làm mới danh sách"
                >
                    <FiRefreshCw />
                </button>
            </div>

            {/* Mobile Fab */}
            <MobileFab
                onClick={() => setIsMobileFilterOpen(true)}
                icon={<FiSearch />}
                title="Bộ lọc & Tìm kiếm"
            />

            {/* Mobile Drawer */}
            <MobileDrawer
                isOpen={isMobileFilterOpen}
                onClose={() => setIsMobileFilterOpen(false)}
                title="Bộ lọc & Tìm kiếm"
            >
                <div className="drawer-section">
                    <label>Tìm kiếm</label>
                    <SearchInput
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Tìm kiếm thông báo..."
                    />
                </div>

                <div className="drawer-section">
                    <label>Trạng thái</label>
                    <div className="drawer-toggles">
                        <button
                            className={`drawer-toggle ${filter === 'all' ? 'active' : ''}`}
                            onClick={() => setFilter('all')}
                        >
                            Tất cả
                        </button>
                        <button
                            className={`drawer-toggle ${filter === 'active' ? 'active' : ''}`}
                            onClick={() => setFilter('active')}
                        >
                            Đang hiển thị
                        </button>
                        <button
                            className={`drawer-toggle ${filter === 'hidden' ? 'active' : ''}`}
                            onClick={() => setFilter('hidden')}
                        >
                            Đã ẩn
                        </button>
                    </div>
                </div>

                <button className="drawer-add-btn" onClick={() => {
                    setSelectedItem(null);
                    setIsViewMode(false);
                    setIsModalOpen(true);
                    setIsMobileFilterOpen(false);
                }}>
                    <FiPlus /> Tạo Thông Báo Mới
                </button>
            </MobileDrawer>


            <DndProvider backend={HTML5Backend}>
                <div className="table-container">
                    <table className="announcement-table">
                        <thead>
                            <tr>
                                <th style={{ width: '50px' }}></th>
                                <th style={{ width: '30%' }}>Thông tin</th>
                                <th className="text-center" style={{ width: '120px' }}>Loại tin</th>
                                <th style={{ width: '200px' }}>Thời gian hiệu lực</th>
                                <th className="text-center" style={{ width: '100px' }}>Độ ưu tiên</th>
                                <th className="text-center" style={{ width: '180px' }}>Trạng thái</th>
                                <th className="text-center" style={{ width: '120px' }}>Thao tác</th>
                            </tr>
                        </thead>
                        <tbody>
                            {paginatedAnnouncements.length > 0 ? (
                                paginatedAnnouncements.map((item, index) => {
                                    const realIndex = (currentPage - 1) * itemsPerPage + index;
                                    const styles = ANNOUNCEMENT_TYPE_LABELS[item.type] || { label: 'Khác', color: '#64748b', bgColor: '#f1f5f9' };

                                    const isDraggable = filter === 'all' && !searchTerm;

                                    const content = (
                                        <>
                                            <td>
                                                {isDraggable && (
                                                    <div className="drag-handle">
                                                        <FiMove />
                                                    </div>
                                                )}
                                            </td>
                                            <td>
                                                <div className="info-cell">
                                                    <div className="info-text">
                                                        <div className="item-title">{item.title}</div>
                                                        <a href={item.targetUrl} target="_blank" rel="noreferrer" className="item-link">
                                                            {item.targetUrl}
                                                        </a>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="text-center">
                                                <span className="type-badge" style={{ color: styles.color, backgroundColor: styles.bgColor }}>
                                                    {getTypeIcon(item.type)}
                                                    {styles.label}
                                                </span>
                                            </td>
                                            <td>
                                                <div className="date-cell">
                                                    <span className="date-start">Từ: {formatDate(item.startDate)}</span>
                                                    <span className="date-end">Đến: {formatDate(item.endDate) || 'Vĩnh viễn'}</span>
                                                </div>
                                            </td>
                                            <td className="text-center">
                                                <span className="order-badge">
                                                    {Number.isInteger(item.order) ? item.order : 0}
                                                </span>
                                            </td>
                                            <td className="text-center">
                                                <div className="status-cell">
                                                    <span className={`status-label ${item.effectiveStatus ? 'active' : 'inactive'}`}>
                                                        {item.effectiveStatus ? 'Đang hiển thị' : 'Đang ẩn'}
                                                    </span>
                                                    <label className="toggle-switch-sm">
                                                        <input
                                                            type="checkbox"
                                                            checked={!!item.effectiveStatus}
                                                            onChange={() => handleToggleStatus(item)}
                                                        />
                                                        <span className="slider round"></span>
                                                    </label>
                                                </div>
                                            </td>
                                            <td>
                                                <div className="actions-cell">
                                                    {/* Mobile Move Buttons */}
                                                    <div className="mobile-move-btns">
                                                        <button
                                                            className="action-btn move"
                                                            onClick={() => handleMoveRow(realIndex, -1)}
                                                            disabled={realIndex === 0}
                                                            title="Lên trên"
                                                        >
                                                            <FiArrowUp />
                                                        </button>
                                                        <button
                                                            className="action-btn move"
                                                            onClick={() => handleMoveRow(realIndex, 1)}
                                                            disabled={realIndex === filteredAnnouncements.length - 1}
                                                            title="Xuống dưới"
                                                        >
                                                            <FiArrowDown />
                                                        </button>
                                                    </div>

                                                    <button className="action-btn view" title="Xem chi tiết" onClick={() => handleView(item)}>
                                                        <FiEye />
                                                    </button>
                                                    <button className="action-btn edit" title="Chỉnh sửa" onClick={() => handleEdit(item)}>
                                                        <FiEdit2 />
                                                    </button>
                                                    <button className="action-btn delete" title="Xóa" onClick={() => handleDelete(item.id)}>
                                                        <FiTrash2 />
                                                    </button>
                                                </div>
                                            </td>
                                        </>
                                    );

                                    return isDraggable ? (
                                        <DraggableRow key={item.id} item={item} index={realIndex} moveRow={moveRow} onDragEnd={handleDragEnd}>
                                            {content}
                                        </DraggableRow>
                                    ) : (
                                        <tr key={item.id}>
                                            {content}
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan="7">
                                        <div className="empty-state-container">
                                            <div className="empty-state-icon">
                                                <FiInbox />
                                            </div>
                                            <h3>Chưa có thông báo nào</h3>
                                            <p>Danh sách hiện tại đang trống. Hãy tạo thông báo mới ngay!</p>
                                            <button className="btn-primary empty-action-btn" onClick={() => { setSelectedItem(null); setIsViewMode(false); setIsModalOpen(true); }}>
                                                <FiPlus /> Tạo Thông Báo Mới
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>

                    {/* Phân trang */}
                    <Pagination
                        total={filteredAnnouncements.length}
                        page={currentPage}
                        limit={itemsPerPage}
                        onPageChange={(page) => setCurrentPage(page)}
                    />
                </div>
            </DndProvider>

            {/* Modal thêm/sửa */}
            <AnnouncementModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSubmit={handleSave}
                initialData={selectedItem}
                isViewMode={isViewMode}
            />

            {/* Modal xác nhận xóa */}
            <ConfirmationModal
                isOpen={deleteModal.isOpen}
                onClose={() => setDeleteModal({ isOpen: false, item: null })}
                onConfirm={onConfirmDelete}
                title="Xóa thông báo"
                message={`Bạn có chắc chắn muốn xóa thông báo "${deleteModal.item?.title}"? Hành động này không thể hoàn tác.`}
                confirmLabel="Xóa thông báo"
                isDanger={true}
                isLoading={isDeleting}
            />
        </div>
    );
};

export default AnnouncementListPage;
