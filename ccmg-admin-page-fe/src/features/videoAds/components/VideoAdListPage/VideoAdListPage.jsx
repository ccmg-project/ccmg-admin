// Trang quản lý video ads - hỗ trợ kéo thả
import React, { useState } from 'react';
import { FiPlus, FiRefreshCw, FiSearch } from 'react-icons/fi';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { DndProvider, useDrag, useDrop } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import useClampedPagination from '../../../../hooks/useClampedPagination';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import '../../../banners/components/BannerListPage/BannerListPage.css';

import VideoAdCard from '../VideoAdCard/VideoAdCard';
import VideoAdModal from '../VideoAdModal/VideoAdModal';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import Pagination from '../../../../components/common/Pagination';
import SearchInput from '../../../../components/common/SearchInput';
import MobileDrawer from '../../../../components/common/MobileDrawer';
import MobileFab from '../../../../components/common/MobileFab';
import PageHeader from '../../../../components/common/PageHeader';
import PageActionButton, { PageRefreshButton } from '../../../../components/common/PageActionButton';
import * as videoAdApi from '../../../../services/videoAdApi';

// Component wrapper để kéo thả
const DraggableVideoAd = ({ videoAd, index, moveVideoAd, onDragEnd, children }) => {
    const ref = React.useRef(null);
    const [{ handlerId }, drop] = useDrop({
        accept: 'videoAd',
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

            moveVideoAd(dragIndex, hoverIndex);
            item.index = hoverIndex;
        },
    });

    const [{ isDragging }, drag] = useDrag({
        type: 'videoAd',
        item: () => {
            return { id: videoAd.id, index };
        },
        collect: (monitor) => ({
            isDragging: monitor.isDragging(),
        }),
        end: () => {
            onDragEnd();
        },
    });

    const opacity = isDragging ? 0.4 : 1;
    drag(drop(ref));

    return (
        <div ref={ref} style={{ opacity }} data-handler-id={handlerId} className="draggable-wrapper">
            {children}
        </div>
    );
};

const VideoAdListPage = () => {
    const queryClient = useQueryClient();
    const { refresh, invalidate } = useAppRefresh();
    const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [currentVideoAd, setCurrentVideoAd] = useState(null);
    const [deleteModal, setDeleteModal] = useState({ isOpen: false, videoAd: null });
    const [modalMode, setModalMode] = useState('create');

    const itemsPerPage = 6;
    const [searchTerm, setSearchTerm] = useState('');

    const { data: videoAds = [], isLoading, isError, isRefetching } = useQuery({
        queryKey: [QUERY_KEYS.VIDEO_ADS],
        queryFn: videoAdApi.getVideoAds,
        onError: () => toast.error('Không thể tải danh sách video ads')
    });

    const handleRefresh = () => refresh([QUERY_KEYS.VIDEO_ADS]);

    const filteredVideoAds = React.useMemo(() => {
        if (!searchTerm) return videoAds;
        const lowerSearch = searchTerm.toLowerCase();
        return videoAds.filter(videoAd =>
            (videoAd.title && videoAd.title.toLowerCase().includes(lowerSearch)) ||
            (videoAd.description && videoAd.description.toLowerCase().includes(lowerSearch))
        );
    }, [videoAds, searchTerm]);

    const deleteMutation = useMutation({
        mutationFn: videoAdApi.deleteVideoAd,
        onSuccess: async (response) => {
            await invalidate([QUERY_KEYS.VIDEO_ADS]);
            if (response?.queued) {
                await invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
                toast.info(response.message || 'Đã gửi request chờ duyệt xóa video ads.');
            } else {
                toast.success('Xóa video ads thành công');
            }
            setDeleteModal({ isOpen: false, videoAd: null });
        },
        onError: () => toast.error('Xóa video ads thất bại'),
    });

    const saveMutation = useMutation({
        mutationFn: ({ id, formData }) => {
            if (id) return videoAdApi.updateVideoAd(id, formData);
            return videoAdApi.createVideoAd(formData);
        },
        onSuccess: async (response) => {
            await invalidate([QUERY_KEYS.VIDEO_ADS]);
            if (response?.queued) {
                await invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
                toast.info(response.message || 'Đã gửi request chờ duyệt lưu video ads.');
            } else {
                toast.success('Lưu video ads thành công');
            }
            handleCloseModal();
        },
        onError: () => toast.error('Lưu video ads thất bại'),
    });

    const moveVideoAd = (dragIndex, hoverIndex) => {
        queryClient.setQueryData([QUERY_KEYS.VIDEO_ADS], (oldVideoAds) => {
            if (!oldVideoAds) return [];
            const newVideoAds = [...oldVideoAds];
            const [draggedItem] = newVideoAds.splice(dragIndex, 1);
            newVideoAds.splice(hoverIndex, 0, draggedItem);
            return newVideoAds;
        });
    };

    const handleMoveVideoAd = async (index, direction) => {
        if (searchTerm) return;

        const currentVideoAds = queryClient.getQueryData([QUERY_KEYS.VIDEO_ADS]);
        if (!currentVideoAds) return;

        const newIndex = index + direction;
        if (newIndex < 0 || newIndex >= currentVideoAds.length) return;

        moveVideoAd(index, newIndex);
        await handleDragEnd();
    };

    const handleDragEnd = async () => {
        const currentVideoAds = queryClient.getQueryData([QUERY_KEYS.VIDEO_ADS]);
        if (!currentVideoAds) return;

        const updates = [];
        const maxOrder = currentVideoAds.length;

        const newVideoAds = currentVideoAds.map((videoAd, index) => {
            const newOrder = maxOrder - index;
            const currentOrder = Number.isInteger(videoAd.order) ? videoAd.order : 0;
            if (currentOrder !== newOrder) {
                updates.push({ id: videoAd.id, order: newOrder });
                return { ...videoAd, order: newOrder };
            }
            return videoAd;
        });

        if (updates.length > 0) {
            queryClient.setQueryData([QUERY_KEYS.VIDEO_ADS], newVideoAds);

            try {
                const responses = await Promise.all(updates.map((u) => {
                    const formData = new FormData();
                    formData.append('order', u.order);
                    return videoAdApi.updateVideoAd(u.id, formData);
                }));
                const hasQueuedRequest = responses.some((item) => item?.queued);
                if (hasQueuedRequest) {
                    await Promise.all([
                        invalidate([QUERY_KEYS.VIDEO_ADS]),
                        invalidate([QUERY_KEYS.APPROVAL_REQUESTS]),
                    ]);
                    toast.info('Đã gửi request chờ duyệt thay đổi thứ tự video ads.');
                }
            } catch (error) {
                console.error('Lỗi cập nhật thứ tự:', error);
                toast.error('Lỗi lưu thứ tự sắp xếp');
                invalidate([QUERY_KEYS.VIDEO_ADS]);
            }
        }
    };

    const handleToggleStatus = async (videoAd) => {
        const currentStatus = videoAd.status;
        const desiredStatus = currentStatus === 'active' ? 'inactive' : 'active';
        const newData = { ...videoAd, status: desiredStatus };
        queryClient.setQueryData([QUERY_KEYS.VIDEO_ADS], (old) =>
            old ? old.map((v) => v.id === videoAd.id ? newData : v) : []
        );

        try {
            const formData = new FormData();
            formData.append('status', desiredStatus);
            const response = await videoAdApi.updateVideoAd(videoAd.id, formData);
            if (response?.queued) {
                await Promise.all([
                    invalidate([QUERY_KEYS.VIDEO_ADS]),
                    invalidate([QUERY_KEYS.APPROVAL_REQUESTS]),
                ]);
                toast.info(response.message || 'Đã gửi request chờ duyệt cập nhật trạng thái video ads.');
            }
        } catch (error) {
            console.error('Lỗi cập nhật trạng thái:', error);
            toast.error('Không thể cập nhật trạng thái');
            invalidate([QUERY_KEYS.VIDEO_ADS]);
        }
    };

    // Phân trang dùng chung để tránh lệch API props và tự clamp page sau khi dữ liệu đổi.
    const {
        currentPage,
        setCurrentPage,
        paginatedItems: paginatedVideoAds,
    } = useClampedPagination(filteredVideoAds, {
        pageSize: itemsPerPage,
        resetKey: searchTerm,
    });

    const handleOpenModal = (videoAd = null, mode = 'create') => {
        setCurrentVideoAd(videoAd);
        setModalMode(mode);
        setIsModalOpen(true);
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setCurrentVideoAd(null);
        setModalMode('create');
    };

    const handleSubmit = (formData) => {
        saveMutation.mutate({
            id: currentVideoAd ? currentVideoAd.id : null,
            formData,
        });
    };

    const handleDelete = (id) => {
        const videoAd = videoAds.find((v) => v.id === id);
        if (videoAd) {
            setDeleteModal({ isOpen: true, videoAd });
        }
    };

    const onConfirmDelete = () => {
        const { videoAd } = deleteModal;
        if (!videoAd) return;
        deleteMutation.mutate(videoAd.id);
    };

    return (
        <DndProvider backend={HTML5Backend}>
            <div className="banner-management-page">
                {isLoading ? (
                    <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '400px' }}>
                        <div className="spinner-border text-primary" role="status">
                            <span className="visually-hidden">Đang tải...</span>
                        </div>
                    </div>
                ) : isError ? (
                    <div className="error-message">Có lỗi xảy ra khi tải dữ liệu.</div>
                ) : (
                    <>
                        {/* Tiêu đề trang */}
                        <PageHeader
                            className="banner-header"
                            title="Quản lý Video Ads"
                            description={<span className="description">Kéo thả để thay đổi thứ tự ưu tiên hiển thị</span>}
                            search={(
                                <div className="banner-desktop-only" style={{ marginTop: '1rem' }}>
                                    <SearchInput
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        placeholder="Tìm kiếm video ads..."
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
                                        <span>Thêm Video Quảng Cáo</span>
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
                                    placeholder="Tìm kiếm video ads..."
                                />
                            </div>

                            <button className="drawer-add-btn" onClick={() => {
                                handleOpenModal(null, 'create');
                                setIsMobileFilterOpen(false);
                            }}>
                                <FiPlus /> Thêm Video Quảng Cáo
                            </button>
                        </MobileDrawer>

                        {/* Danh sách video ads */}
                        <div className="banner-grid">
                            {filteredVideoAds.length === 0 ? (
                                <p className="empty-state">Chưa có video ads nào. Hãy tạo mới!</p>
                            ) : (
                                paginatedVideoAds.map((videoAd, index) => {
                                    const realIndex = (currentPage - 1) * itemsPerPage + index;

                                    if (searchTerm) {
                                        return (
                                            <div key={videoAd.id} className="draggable-wrapper">
                                                <VideoAdCard
                                                    videoAd={videoAd}
                                                    onEdit={(item) => handleOpenModal(item, 'edit')}
                                                    onView={(item) => handleOpenModal(item, 'view')}
                                                    onDelete={handleDelete}
                                                    onToggle={handleToggleStatus}
                                                />
                                            </div>
                                        );
                                    }

                                    return (
                                        <DraggableVideoAd
                                            key={videoAd.id}
                                            videoAd={videoAd}
                                            index={realIndex}
                                            moveVideoAd={moveVideoAd}
                                            onDragEnd={handleDragEnd}
                                        >
                                            <VideoAdCard
                                                videoAd={videoAd}
                                                onEdit={(item) => handleOpenModal(item, 'edit')}
                                                onView={(item) => handleOpenModal(item, 'view')}
                                                onDelete={handleDelete}
                                                onToggle={handleToggleStatus}
                                                onMoveUp={() => handleMoveVideoAd(realIndex, -1)}
                                                onMoveDown={() => handleMoveVideoAd(realIndex, 1)}
                                                isFirst={realIndex === 0}
                                                isLast={realIndex === filteredVideoAds.length - 1}
                                            />
                                        </DraggableVideoAd>
                                    );
                                })
                            )}
                        </div>

                        <Pagination
                            total={filteredVideoAds.length}
                            page={currentPage}
                            limit={itemsPerPage}
                            onPageChange={setCurrentPage}
                        />

                        {isModalOpen && (
                            <VideoAdModal
                                videoAd={currentVideoAd}
                                onClose={handleCloseModal}
                                onSubmit={handleSubmit}
                                isLoading={saveMutation.isPending}
                                mode={modalMode}
                            />
                        )}

                        <ConfirmationModal
                            isOpen={deleteModal.isOpen}
                            onClose={() => setDeleteModal({ isOpen: false, videoAd: null })}
                            onConfirm={onConfirmDelete}
                            title="Xác nhận xóa"
                            message={`Bạn có chắc chắn muốn xóa video ads "${deleteModal.videoAd?.title}"? Hành động này không thể hoàn tác.`}
                        />
                    </>
                )}
            </div>
        </DndProvider>
    );
};

export default VideoAdListPage;
