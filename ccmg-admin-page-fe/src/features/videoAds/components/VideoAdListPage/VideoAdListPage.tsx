import React, { useMemo, useRef, useState, type ReactNode } from 'react';
import { PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { Alert, Empty, Spin, Button, Flex, Card } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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

import * as videoAdApi from 'features/videoAds/api/videoAdApi';
import type { VideoAdApprovalResponse, VideoAdItem, VideoAdSavePayload } from '../../types';

type DragVideoAdItem = {
  id: string;
  index: number;
};

type DraggableVideoAdProps = {
  videoAd: VideoAdItem;
  index: number;
  moveVideoAd: (dragIndex: number, hoverIndex: number) => void;
  onDragEnd: () => void | Promise<void>;
  children: ReactNode;
};

type DeleteModalState = {
  isOpen: boolean;
  videoAd: VideoAdItem | null;
};

const ITEMS_PER_PAGE = 6;

const DraggableVideoAd = ({
  videoAd,
  index,
  moveVideoAd,
  onDragEnd,
  children,
}: DraggableVideoAdProps) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const [{ handlerId }, drop] = useDrop<DragVideoAdItem, void, { handlerId: unknown }>({
    accept: 'videoAd',
    collect: (monitor) => ({
      handlerId: monitor.getHandlerId(),
    }),
    hover: (item) => {
      // Kéo thả chỉ cập nhật thứ tự local, phần lưu order thực hiện khi kết thúc drag.
      if (!wrapperRef.current) return;
      const dragIndex = item.index;
      const hoverIndex = index;
      if (dragIndex === hoverIndex) return;

      moveVideoAd(dragIndex, hoverIndex);
      item.index = hoverIndex;
    },
  });

  const [{ isDragging }, drag] = useDrag<DragVideoAdItem, void, { isDragging: boolean }>({
    type: 'videoAd',
    item: () => ({ id: videoAd.id, index }),
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
    end: () => {
      onDragEnd();
    },
  });

  drag(drop(wrapperRef));

  return (
    <div
      ref={wrapperRef}
      style={{ opacity: isDragging ? 0.4 : 1 }}
      data-handler-id={String(handlerId ?? '')}
      className="draggable-wrapper"
    >
      {children}
    </div>
  );
};

const normalizeVideoAds = (value: unknown): VideoAdItem[] => (Array.isArray(value) ? value as VideoAdItem[] : []);

const VideoAdListPage = () => {
  const queryClient = useQueryClient();
  const { refresh, invalidate } = useAppRefresh();
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentVideoAd, setCurrentVideoAd] = useState<VideoAdItem | null>(null);
  const [deleteModal, setDeleteModal] = useState<DeleteModalState>({ isOpen: false, videoAd: null });
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [searchTerm, setSearchTerm] = useState('');

  const {
    data: videoAds = [],
    isLoading,
    isError,
    isRefetching,
  } = useQuery<VideoAdItem[]>({
    queryKey: [QUERY_KEYS.VIDEO_ADS],
    queryFn: async () => normalizeVideoAds(await videoAdApi.getVideoAds()),
  });

  const handleRefresh = () => refresh([QUERY_KEYS.VIDEO_ADS]);

  const filteredVideoAds = useMemo(() => {
    // Tìm kiếm chỉ lọc trên dữ liệu client hiện có, không làm thay đổi thứ tự gốc khi kéo thả.
    const normalizedSearch = searchTerm.trim().toLowerCase();
    if (!normalizedSearch) return videoAds;

    return videoAds.filter((videoAd) => (
      String(videoAd.title || '').toLowerCase().includes(normalizedSearch)
      || String(videoAd.description || '').toLowerCase().includes(normalizedSearch)
    ));
  }, [videoAds, searchTerm]);

  const deleteMutation = useMutation<VideoAdApprovalResponse, Error, string>({
    mutationFn: (id) => videoAdApi.deleteVideoAd(id),
    onSuccess: async (response) => {
      await invalidate([QUERY_KEYS.VIDEO_ADS]);
      if (response?.queued) {
        await invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
        toast.info(response.message || 'Đã gửi request chờ duyệt xóa video ads.');
      } else {
        toast.success('Xóa video ads thành công.');
      }
      setDeleteModal({ isOpen: false, videoAd: null });
    },
    onError: () => toast.error('Xóa video ads thất bại.'),
  });

  const saveMutation = useMutation<VideoAdApprovalResponse, Error, VideoAdSavePayload>({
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
        toast.success('Lưu video ads thành công.');
      }
      handleCloseModal();
    },
    onError: () => toast.error('Lưu video ads thất bại.'),
  });

  const moveVideoAd = (dragIndex: number, hoverIndex: number) => {
    queryClient.setQueryData<VideoAdItem[]>([QUERY_KEYS.VIDEO_ADS], (oldVideoAds = []) => {
      const newVideoAds = [...oldVideoAds];
      const [draggedItem] = newVideoAds.splice(dragIndex, 1);
      if (!draggedItem) return oldVideoAds;

      newVideoAds.splice(hoverIndex, 0, draggedItem);
      return newVideoAds;
    });
  };

  const handleDragEnd = async () => {
    const currentVideoAds = normalizeVideoAds(queryClient.getQueryData([QUERY_KEYS.VIDEO_ADS]));
    if (currentVideoAds.length === 0) return;

    const maxOrder = currentVideoAds.length;
    const updates: Array<{ id: string; order: number }> = [];
    const newVideoAds = currentVideoAds.map((videoAd, index) => {
      const newOrder = maxOrder - index;
      const currentOrder = Number.isInteger(videoAd.order) ? Number(videoAd.order) : 0;
      if (currentOrder !== newOrder) {
        updates.push({ id: videoAd.id, order: newOrder });
        return { ...videoAd, order: newOrder };
      }
      return videoAd;
    });

    if (updates.length === 0) return;

    queryClient.setQueryData([QUERY_KEYS.VIDEO_ADS], newVideoAds);

    try {
      const responses = await Promise.all(updates.map((item) => {
        const formData = new FormData();
        formData.append('order', String(item.order));
        return videoAdApi.updateVideoAd(item.id, formData);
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
      toast.error('Lỗi lưu thứ tự sắp xếp.');
      invalidate([QUERY_KEYS.VIDEO_ADS]);
    }
  };

  const handleMoveVideoAd = async (index: number, direction: number) => {
    if (searchTerm) return;

    const currentVideoAds = normalizeVideoAds(queryClient.getQueryData([QUERY_KEYS.VIDEO_ADS]));
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= currentVideoAds.length) return;

    moveVideoAd(index, newIndex);
    await handleDragEnd();
  };

  const handleToggleStatus = async (videoAd: VideoAdItem) => {
    const desiredStatus = videoAd.status === 'active' ? 'inactive' : 'active';
    const newData = { ...videoAd, status: desiredStatus };
    queryClient.setQueryData<VideoAdItem[]>([QUERY_KEYS.VIDEO_ADS], (oldVideoAds = []) =>
      oldVideoAds.map((item) => (item.id === videoAd.id ? newData : item))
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
      toast.error('Không thể cập nhật trạng thái.');
      invalidate([QUERY_KEYS.VIDEO_ADS]);
    }
  };

  const {
    currentPage,
    setCurrentPage,
    paginatedItems: paginatedVideoAds,
  } = useClampedPagination(filteredVideoAds, {
    pageSize: ITEMS_PER_PAGE,
    resetKey: searchTerm,
  });

  const handleOpenModal = (videoAd: VideoAdItem | null = null, mode: 'create' | 'edit' | 'view' = 'create') => {
    setCurrentVideoAd(videoAd);
    setModalMode(mode);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setCurrentVideoAd(null);
    setModalMode('create');
  };

  const handleSubmit = (formData: FormData) => {
    saveMutation.mutate({
      id: currentVideoAd ? currentVideoAd.id : null,
      formData,
    });
  };

  const handleDelete = (id: string) => {
    const videoAd = videoAds.find((item) => item.id === id);
    if (videoAd) {
      setDeleteModal({ isOpen: true, videoAd });
    }
  };

  const onConfirmDelete = () => {
    if (!deleteModal.videoAd) return;
    deleteMutation.mutate(deleteModal.videoAd.id);
  };

  const renderVideoAdCard = (videoAd: VideoAdItem, realIndex?: number) => (
    <VideoAdCard
      videoAd={videoAd}
      onEdit={(item) => handleOpenModal(item, 'edit')}
      onView={(item) => handleOpenModal(item, 'view')}
      onDelete={handleDelete}
      onToggle={handleToggleStatus}
      onMoveUp={realIndex === undefined ? undefined : () => handleMoveVideoAd(realIndex, -1)}
      onMoveDown={realIndex === undefined ? undefined : () => handleMoveVideoAd(realIndex, 1)}
      isFirst={realIndex === 0}
      isLast={realIndex === filteredVideoAds.length - 1}
    />
  );

  return (
    <DndProvider backend={HTML5Backend}>
      <div className="banner-management-page">
        {isLoading ? (
          <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '400px' }}>
            <Spin size="large" tip="Đang tải..." />
          </div>
        ) : isError ? (
          <Alert type="error" showIcon message="Có lỗi xảy ra khi tải dữ liệu." />
        ) : (
          <>
            <PageHeader
              className="banner-header"
              title="Quản lý Video Ads"
              description="Kéo thả để thay đổi thứ tự ưu tiên hiển thị"
            />

            <Card 
              className="banner-toolbar" 
              bordered={false} 
              style={{ marginBottom: 24, borderRadius: 16, boxShadow: '0 4px 24px rgba(0,0,0,0.06)' }}
              bodyStyle={{ padding: '16px 24px' }}
            >
              <Flex gap="middle" wrap="wrap" justify="space-between" align="center">
                <div className="banner-desktop-only" style={{ maxWidth: 320, width: '100%' }}>
                  <SearchInput
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    placeholder="Tìm kiếm video ads..."
                  />
                </div>
                <div className="banner-desktop-only" style={{ display: 'flex', gap: '12px' }}>
                  <Button
                    icon={<ReloadOutlined spin={isRefetching} />}
                    onClick={handleRefresh}
                    disabled={isRefetching}
                  >
                    Làm mới
                  </Button>
                  <Button type="primary" icon={<PlusOutlined />} onClick={() => handleOpenModal(null, 'create')}>
                    Thêm Video Quảng Cáo
                  </Button>
                </div>
              </Flex>
            </Card>

            <MobileFab
              onClick={() => setIsMobileFilterOpen(true)}
              icon={<SearchOutlined />}
              title="Tìm kiếm & Thêm mới"
            />

            <MobileDrawer
              isOpen={isMobileFilterOpen}
              onClose={() => setIsMobileFilterOpen(false)}
              title="Menu Quản lý"
            >
              <div className="drawer-section">
                <label>Tìm kiếm</label>
                <SearchInput
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Tìm kiếm video ads..."
                />
              </div>

              <Button
                type="primary"
                block
                size="large"
                icon={<PlusOutlined />}
                style={{ marginTop: '16px' }}
                onClick={() => {
                  handleOpenModal(null, 'create');
                  setIsMobileFilterOpen(false);
                }}
              >
                Thêm Video Quảng Cáo
              </Button>
            </MobileDrawer>

            <div className="banner-grid">
              {filteredVideoAds.length === 0 ? (
                <Empty description="Chưa có video ads nào. Hãy tạo mới!" className="empty-state" />
              ) : (
                paginatedVideoAds.map((videoAd, index) => {
                  const realIndex = (currentPage - 1) * ITEMS_PER_PAGE + index;

                  if (searchTerm) {
                    return (
                      <div key={videoAd.id} className="draggable-wrapper">
                        {renderVideoAdCard(videoAd)}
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
                      {renderVideoAdCard(videoAd, realIndex)}
                    </DraggableVideoAd>
                  );
                })
              )}
            </div>

            <Pagination
              total={filteredVideoAds.length}
              page={currentPage}
              limit={ITEMS_PER_PAGE}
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
