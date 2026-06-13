// Trang quản lý banner quảng cáo - hỗ trợ kéo thả
import React, { useState } from 'react';
import { FiPlus, FiRefreshCw, FiSearch } from 'react-icons/fi';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { DndProvider, useDrag, useDrop } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import useClampedPagination from '../../../../hooks/useClampedPagination';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import './BannerListPage.css';

import BannerCard from '../BannerCard/BannerCard';
import BannerModal from '../BannerModal/BannerModal';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import Pagination from '../../../../components/common/Pagination';
import SearchInput from '../../../../components/common/SearchInput';
import MobileDrawer from '../../../../components/common/MobileDrawer';
import MobileFab from '../../../../components/common/MobileFab';
import PageHeader from '../../../../components/common/PageHeader';
import PageActionButton, { PageRefreshButton } from '../../../../components/common/PageActionButton';
import * as bannerApi from '../../../../services/bannerApi';

// Component wrapper để kéo thả
const DraggableBanner = ({ banner, index, moveBanner, onDragEnd, children }) => {
    const ref = React.useRef(null);
    const [{ handlerId }, drop] = useDrop({
        accept: 'banner',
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
            const hoverMiddleX = (hoverBoundingRect.right - hoverBoundingRect.left) / 2;
            const clientOffset = monitor.getClientOffset();
            const hoverClientX = clientOffset.x - hoverBoundingRect.left;

            // Logic cho Grid: Chỉ cần di chuyển khi chuột qua 50% box
            moveBanner(dragIndex, hoverIndex);
            item.index = hoverIndex;
        },
    });

    const [{ isDragging }, drag] = useDrag({
        type: 'banner',
        item: () => {
            return { id: banner.id, index };
        },
        collect: (monitor) => ({
            isDragging: monitor.isDragging(),
        }),
        end: () => {
            onDragEnd();
        }
    });

    const opacity = isDragging ? 0.4 : 1;
    drag(drop(ref));

    return (
        <div ref={ref} style={{ opacity }} data-handler-id={handlerId} className="draggable-wrapper">
            {children}
        </div>
    );
};

const BannerListPage = () => {
    const queryClient = useQueryClient();
    const { refresh, invalidate } = useAppRefresh();
    const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [currentBanner, setCurrentBanner] = useState(null);
    const [deleteModal, setDeleteModal] = useState({ isOpen: false, banner: null });
    const [modalMode, setModalMode] = useState('create'); // 'create', 'edit', 'view'

    const itemsPerPage = 6;

    // Search State
    const [searchTerm, setSearchTerm] = useState('');

    // Lấy data từ API
    const { data: banners = [], isLoading, isError, isRefetching } = useQuery({
        queryKey: [QUERY_KEYS.BANNERS],
        queryFn: bannerApi.getBanners,
        onError: () => toast.error('Không thể tải danh sách banner')
    });

    // Handle Refresh
    const handleRefresh = () => refresh([QUERY_KEYS.BANNERS]);

    // Filter Logic
    const filteredBanners = React.useMemo(() => {
        if (!searchTerm) return banners;
        const lowerSearch = searchTerm.toLowerCase();
        return banners.filter(banner =>
            (banner.title && banner.title.toLowerCase().includes(lowerSearch)) ||
            (banner.description && banner.description.toLowerCase().includes(lowerSearch))
        );
    }, [banners, searchTerm]);

    // Xóa banner
    const deleteMutation = useMutation({
        mutationFn: bannerApi.deleteBanner,
        onSuccess: async (response) => {
            await invalidate([QUERY_KEYS.BANNERS]);
            if (response?.queued) {
                await invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
                toast.info(response.message || 'Đã gửi request chờ duyệt xóa banner.');
            } else {
                toast.success('Xóa banner thành công');
            }
            setDeleteModal({ isOpen: false, banner: null });
        },
        onError: () => toast.error('Xóa banner thất bại')
    });

    // Thêm/Sửa banner
    const saveMutation = useMutation({
        mutationFn: ({ id, formData }) => {
            if (id) return bannerApi.updateBanner(id, formData);
            return bannerApi.createBanner(formData);
        },
        onSuccess: async (response) => {
            await invalidate([QUERY_KEYS.BANNERS]);
            if (response?.queued) {
                await invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
                toast.info(response.message || 'Đã gửi request chờ duyệt lưu banner.');
            } else {
                toast.success('Lưu banner thành công');
            }
            handleCloseModal();
        },
        onError: () => toast.error('Lưu banner thất bại')
    });

    // Hàm di chuyển banner trong cache (optimistic UI)
    const moveBanner = (dragIndex, hoverIndex) => {
        queryClient.setQueryData([QUERY_KEYS.BANNERS], (oldBanners) => {
            if (!oldBanners) return [];
            const newBanners = [...oldBanners];
            const [draggedItem] = newBanners.splice(dragIndex, 1);
            newBanners.splice(hoverIndex, 0, draggedItem);
            return newBanners;
        });
    };

    // Hàm xử lý di chuyển bằng nút (Mobile)
    const handleMoveBanner = async (index, direction) => {
        // direction: -1 (Up), 1 (Down)
        if (searchTerm) return; // Không cho phép khi đang search

        const currentBanners = queryClient.getQueryData([QUERY_KEYS.BANNERS]);
        if (!currentBanners) return;

        const newIndex = index + direction;
        if (newIndex < 0 || newIndex >= currentBanners.length) return;

        // 1. Optimistic Update Local Cache
        moveBanner(index, newIndex);

        // 2. Call Save function (reusing logic)
        // Cần đợi 1 xíu để cache update xong hoặc truyền trực tiếp list mới vào
        // Tuy nhiên moveBanner đã setQueryData, ta có thể gọi handleDragEnd ngay
        // Nhưng handleDragEnd lại lấy data từ cache, nên OK.
        await handleDragEnd();
    };

    // Lưu thứ tự mới sau khi thả chuột
    const handleDragEnd = async () => {
        const currentBanners = queryClient.getQueryData([QUERY_KEYS.BANNERS]);
        if (!currentBanners) return;

        const updates = [];
        // Order lớn hơn hiển thị trước để giữ nguyên hành vi kéo thả hiện tại.
        const maxOrder = currentBanners.length;

        // Tính toán lại order và cập nhật cache ngay lập tức.
        const newBanners = currentBanners.map((banner, index) => {
            const newOrder = maxOrder - index;
            const currentOrder = Number.isInteger(banner.order) ? banner.order : 0;
            if (currentOrder !== newOrder) {
                updates.push({ id: banner.id, order: newOrder });
                return { ...banner, order: newOrder };
            }
            return banner;
        });

        if (updates.length > 0) {
            // Cập nhật dữ liệu trong cache
            queryClient.setQueryData([QUERY_KEYS.BANNERS], newBanners);

            try {
                const responses = await Promise.all(updates.map(u => {
                    const formData = new FormData();
                    formData.append('order', u.order);
                    return bannerApi.updateBanner(u.id, formData);
                }));
                const hasQueuedRequest = responses.some((item) => item?.queued);
                if (hasQueuedRequest) {
                    await Promise.all([
                        invalidate([QUERY_KEYS.BANNERS]),
                        invalidate([QUERY_KEYS.APPROVAL_REQUESTS]),
                    ]);
                    toast.info('Đã gửi request chờ duyệt thay đổi thứ tự banner.');
                }
            } catch (error) {
                console.error("Lỗi cập nhật thứ tự:", error);
                toast.error("Lỗi lưu thứ tự sắp xếp");
                invalidate([QUERY_KEYS.BANNERS]); // Revert nếu lỗi
            }
        }
    };

    const handleToggleStatus = async (banner) => {
        const currentStatus = banner.status;
        const desiredStatus = currentStatus === 'active' ? 'inactive' : 'active';
        const newData = {
            ...banner,
            status: desiredStatus,
        };
        queryClient.setQueryData([QUERY_KEYS.BANNERS], (old) =>
            old ? old.map(b => b.id === banner.id ? newData : b) : []
        );

        try {
            const formData = new FormData();
            formData.append('status', desiredStatus);
            const response = await bannerApi.updateBanner(banner.id, formData);
            if (response?.queued) {
                await Promise.all([
                    invalidate([QUERY_KEYS.BANNERS]),
                    invalidate([QUERY_KEYS.APPROVAL_REQUESTS]),
                ]);
                toast.info(response.message || 'Đã gửi request chờ duyệt cập nhật trạng thái banner.');
            }
        } catch (error) {
            console.error("Lỗi cập nhật trạng thái:", error);
            toast.error("Không thể cập nhật trạng thái");
            invalidate([QUERY_KEYS.BANNERS]); // Revert nếu lỗi
        }
    };

    // Phân trang dùng chung để đồng bộ hành vi với các màn danh sách khác.
    const {
        currentPage,
        setCurrentPage,
        paginatedItems: paginatedBanners,
    } = useClampedPagination(filteredBanners, {
        pageSize: itemsPerPage,
        resetKey: searchTerm,
    });

    // Mở modal
    const handleOpenModal = (banner = null, mode = 'create') => {
        setCurrentBanner(banner);
        setModalMode(mode);
        setIsModalOpen(true);
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setCurrentBanner(null);
        setModalMode('create');
    };

    // Submit form (từ Modal)
    const handleSubmit = (formData) => {
        saveMutation.mutate({
            id: currentBanner ? currentBanner.id : null,
            formData
        });
    };

    // Xử lý nút xóa
    const handleDelete = (id) => {
        const banner = banners.find(b => b.id === id);
        if (banner) {
            setDeleteModal({ isOpen: true, banner });
        }
    };

    const onConfirmDelete = () => {
        const { banner } = deleteModal;
        if (!banner) return;
        deleteMutation.mutate(banner.id);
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
    if (isError) return <div className="error-message">Có lỗi xảy ra khi tải dữ liệu.</div>;

    return (
        <DndProvider backend={HTML5Backend}>
            <div className="banner-management-page">
                {/* Tiêu đề trang */}
                <PageHeader
                    className="banner-header"
                    title="Quản lý Ads"
                    description={<span className="description">Kéo thả để thay đổi thứ tự ưu tiên hiển thị</span>}
                    search={(
                        <div className="banner-desktop-only" style={{ marginTop: '1rem' }}>
                            <SearchInput
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Tìm kiếm banner..."
                            />
                        </div>
                    )}
                    actions={(
                        <>
                            <PageRefreshButton
                                icon={<FiRefreshCw />}
                                onClick={handleRefresh}
                                isLoading={isRefetching}
                                title="Làm mới danh sách"
                            />
                            <PageActionButton
                                className="add-banner-btn"
                                icon={<FiPlus size={20} />}
                                onClick={() => handleOpenModal(null, 'create')}
                            >
                                <span>Thêm Banner Quảng Cáo</span>
                            </PageActionButton>
                        </>
                    )}
                />

                {/* Mobile Actions FAB */}
                <MobileFab
                    onClick={() => setIsMobileFilterOpen(true)}
                    icon={<FiSearch />}
                    title="Tìm kiếm & Thêm mới"
                />

                {/* Mobile Filter Drawer */}
                <MobileDrawer
                    isOpen={isMobileFilterOpen}
                    onClose={() => setIsMobileFilterOpen(false)}
                    title="Menu Quản lý"
                >
                    <div className="drawer-section">
                        <label>Tìm kiếm</label>
                        <SearchInput
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Tìm kiếm banner..."
                        />
                    </div>

                    <button className="drawer-add-btn" onClick={() => {
                        handleOpenModal(null, 'create');
                        setIsMobileFilterOpen(false);
                    }}>
                        <FiPlus /> Thêm Banner Mới
                    </button>
                </MobileDrawer>

                {/* Danh sách banner */}
                <div className="banner-grid">
                    {filteredBanners.length === 0 ? (
                        <p className="empty-state">Chưa có banner nào. Hãy tạo mới!</p>
                    ) : (
                        paginatedBanners.map((banner, index) => {
                            // Tính index thực tế trong mảng gốc để support pagination
                            const realIndex = (currentPage - 1) * itemsPerPage + index;

                            // Chỉ cho phép kéo thả khi không search
                            if (searchTerm) {
                                return (
                                    <div key={banner.id} className="draggable-wrapper">
                                        <BannerCard
                                            banner={banner}
                                            onEdit={(b) => handleOpenModal(b, 'edit')}
                                            onView={(b) => handleOpenModal(b, 'view')}
                                            onDelete={handleDelete}
                                            onToggle={handleToggleStatus}
                                        />
                                    </div>
                                );
                            }

                            return (
                                <DraggableBanner
                                    key={banner.id}
                                    banner={banner}
                                    index={realIndex}
                                    moveBanner={moveBanner}
                                    onDragEnd={handleDragEnd}
                                >
                                    <BannerCard
                                        banner={banner}
                                        onEdit={(b) => handleOpenModal(b, 'edit')}
                                        onView={(b) => handleOpenModal(b, 'view')}
                                        onDelete={handleDelete}
                                        onToggle={handleToggleStatus}
                                        onMoveUp={() => handleMoveBanner(realIndex, -1)}
                                        onMoveDown={() => handleMoveBanner(realIndex, 1)}
                                        isFirst={realIndex === 0}
                                        isLast={realIndex === filteredBanners.length - 1}
                                    />
                                </DraggableBanner>
                            );
                        })
                    )}
                </div>

                {/* Phân trang */}
                {filteredBanners.length > 0 && (
                    <Pagination
                        total={filteredBanners.length}
                        page={currentPage}
                        limit={itemsPerPage}
                        onPageChange={(page) => setCurrentPage(page)}
                    />
                )}

                {/* Modal thêm/sửa */}
                {isModalOpen && (
                    <BannerModal
                        banner={currentBanner}
                        onClose={handleCloseModal}
                        onSubmit={handleSubmit}
                        isLoading={saveMutation.isPending}
                        mode={modalMode}
                    />
                )}

                {/* Modal xác nhận xóa */}
                <ConfirmationModal
                    isOpen={deleteModal.isOpen}
                    onClose={() => setDeleteModal({ isOpen: false, banner: null })}
                    onConfirm={onConfirmDelete}
                    title="Xóa Banner"
                    message={`Bạn có chắc chắn muốn xóa banner "${deleteModal.banner?.title}"? Hành động này không thể hoàn tác.`}
                    confirmLabel="Xóa Banner"
                    isDanger={true}
                    isLoading={deleteMutation.isPending}
                />
            </div>
        </DndProvider>
    );
};

export default BannerListPage;
