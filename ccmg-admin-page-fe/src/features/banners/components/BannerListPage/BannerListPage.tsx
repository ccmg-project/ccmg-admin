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
import './BannerListPage.css';

import BannerCard from '../BannerCard/BannerCard';
import BannerModal from '../BannerModal/BannerModal';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import Pagination from '../../../../components/common/Pagination';
import SearchInput from '../../../../components/common/SearchInput';
import MobileDrawer from '../../../../components/common/MobileDrawer';
import MobileFab from '../../../../components/common/MobileFab';
import PageHeader from '../../../../components/common/PageHeader';
import * as bannerApi from 'features/banners/api/bannerApi';
import type { BannerApprovalResponse, BannerItem, BannerSavePayload } from '../../types';

type DragBannerItem = {
  id: string;
  index: number;
};

type DraggableBannerProps = {
  banner: BannerItem;
  index: number;
  moveBanner: (dragIndex: number, hoverIndex: number) => void;
  onDragEnd: () => void | Promise<void>;
  children: ReactNode;
};

type DeleteModalState = {
  isOpen: boolean;
  banner: BannerItem | null;
};

const ITEMS_PER_PAGE = 6;

const normalizeBanners = (value: unknown): BannerItem[] => (Array.isArray(value) ? value as BannerItem[] : []);

const DraggableBanner = ({
  banner,
  index,
  moveBanner,
  onDragEnd,
  children,
}: DraggableBannerProps) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const [{ handlerId }, drop] = useDrop<DragBannerItem, void, { handlerId: unknown }>({
    accept: 'banner',
    collect: (monitor) => ({ handlerId: monitor.getHandlerId() }),
    hover: (item) => {
      // Cập nhật thứ tự local khi hover, lưu order thật khi kết thúc kéo thả.
      if (!wrapperRef.current) return;
      const dragIndex = item.index;
      const hoverIndex = index;
      if (dragIndex === hoverIndex) return;

      moveBanner(dragIndex, hoverIndex);
      item.index = hoverIndex;
    },
  });

  const [{ isDragging }, drag] = useDrag<DragBannerItem, void, { isDragging: boolean }>({
    type: 'banner',
    item: () => ({ id: banner.id, index }),
    collect: (monitor) => ({ isDragging: monitor.isDragging() }),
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

const BannerListPage = () => {
  const queryClient = useQueryClient();
  const { refresh, invalidate } = useAppRefresh();
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentBanner, setCurrentBanner] = useState<BannerItem | null>(null);
  const [deleteModal, setDeleteModal] = useState<DeleteModalState>({ isOpen: false, banner: null });
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [searchTerm, setSearchTerm] = useState('');

  const {
    data: banners = [],
    isLoading,
    isError,
    isRefetching,
  } = useQuery<BannerItem[]>({
    queryKey: [QUERY_KEYS.BANNERS],
    queryFn: async () => normalizeBanners(await bannerApi.getBanners()),
  });

  const handleRefresh = () => refresh([QUERY_KEYS.BANNERS]);

  const filteredBanners = useMemo(() => {
    // Tìm kiếm client-side trên danh sách hiện tại, không gọi lại API khi nhập từng ký tự.
    const normalizedSearch = searchTerm.trim().toLowerCase();
    if (!normalizedSearch) return banners;

    return banners.filter((banner) => (
      String(banner.title || '').toLowerCase().includes(normalizedSearch)
      || String(banner.description || '').toLowerCase().includes(normalizedSearch)
    ));
  }, [banners, searchTerm]);

  const deleteMutation = useMutation<BannerApprovalResponse, Error, string>({
    mutationFn: (id) => bannerApi.deleteBanner(id),
    onSuccess: async (response) => {
      await invalidate([QUERY_KEYS.BANNERS]);
      if (response?.queued) {
        await invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
        toast.info(response.message || 'Đã gửi request chờ duyệt xóa banner.');
      } else {
        toast.success('Xóa banner thành công.');
      }
      setDeleteModal({ isOpen: false, banner: null });
    },
    onError: () => toast.error('Xóa banner thất bại.'),
  });

  const saveMutation = useMutation<BannerApprovalResponse, Error, BannerSavePayload>({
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
        toast.success('Lưu banner thành công.');
      }
      handleCloseModal();
    },
    onError: () => toast.error('Lưu banner thất bại.'),
  });

  const moveBanner = (dragIndex: number, hoverIndex: number) => {
    queryClient.setQueryData<BannerItem[]>([QUERY_KEYS.BANNERS], (oldBanners = []) => {
      const newBanners = [...oldBanners];
      const [draggedItem] = newBanners.splice(dragIndex, 1);
      if (!draggedItem) return oldBanners;

      newBanners.splice(hoverIndex, 0, draggedItem);
      return newBanners;
    });
  };

  const handleDragEnd = async () => {
    const currentBanners = normalizeBanners(queryClient.getQueryData([QUERY_KEYS.BANNERS]));
    if (currentBanners.length === 0) return;

    const maxOrder = currentBanners.length;
    const updates: Array<{ id: string; order: number }> = [];
    const newBanners = currentBanners.map((banner, index) => {
      const newOrder = maxOrder - index;
      const currentOrder = Number.isInteger(banner.order) ? Number(banner.order) : 0;
      if (currentOrder !== newOrder) {
        updates.push({ id: banner.id, order: newOrder });
        return { ...banner, order: newOrder };
      }
      return banner;
    });

    if (updates.length === 0) return;

    queryClient.setQueryData([QUERY_KEYS.BANNERS], newBanners);

    try {
      const responses = await Promise.all(updates.map((item) => {
        const formData = new FormData();
        formData.append('order', String(item.order));
        return bannerApi.updateBanner(item.id, formData);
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
      console.error('Lỗi cập nhật thứ tự:', error);
      toast.error('Lỗi lưu thứ tự sắp xếp.');
      invalidate([QUERY_KEYS.BANNERS]);
    }
  };

  const handleMoveBanner = async (index: number, direction: number) => {
    if (searchTerm) return;

    const currentBanners = normalizeBanners(queryClient.getQueryData([QUERY_KEYS.BANNERS]));
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= currentBanners.length) return;

    moveBanner(index, newIndex);
    await handleDragEnd();
  };

  const handleToggleStatus = async (banner: BannerItem) => {
    const desiredStatus = banner.status === 'active' ? 'inactive' : 'active';
    const newData = { ...banner, status: desiredStatus };
    queryClient.setQueryData<BannerItem[]>([QUERY_KEYS.BANNERS], (oldBanners = []) =>
      oldBanners.map((item) => (item.id === banner.id ? newData : item))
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
      console.error('Lỗi cập nhật trạng thái:', error);
      toast.error('Không thể cập nhật trạng thái.');
      invalidate([QUERY_KEYS.BANNERS]);
    }
  };

  const {
    currentPage,
    setCurrentPage,
    paginatedItems: paginatedBanners,
  } = useClampedPagination(filteredBanners, {
    pageSize: ITEMS_PER_PAGE,
    resetKey: searchTerm,
  });

  const handleOpenModal = (banner: BannerItem | null = null, mode: 'create' | 'edit' | 'view' = 'create') => {
    setCurrentBanner(banner);
    setModalMode(mode);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setCurrentBanner(null);
    setModalMode('create');
  };

  const handleSubmit = (formData: FormData) => {
    saveMutation.mutate({
      id: currentBanner ? currentBanner.id : null,
      formData,
    });
  };

  const handleDelete = (id: string) => {
    const banner = banners.find((item) => item.id === id);
    if (banner) setDeleteModal({ isOpen: true, banner });
  };

  const onConfirmDelete = () => {
    if (!deleteModal.banner) return;
    deleteMutation.mutate(deleteModal.banner.id);
  };

  const renderBannerCard = (banner: BannerItem, realIndex?: number) => (
    <BannerCard
      banner={banner}
      onEdit={(item) => handleOpenModal(item, 'edit')}
      onView={(item) => handleOpenModal(item, 'view')}
      onDelete={handleDelete}
      onToggle={handleToggleStatus}
      onMoveUp={realIndex === undefined ? undefined : () => handleMoveBanner(realIndex, -1)}
      onMoveDown={realIndex === undefined ? undefined : () => handleMoveBanner(realIndex, 1)}
      isFirst={realIndex === 0}
      isLast={realIndex === filteredBanners.length - 1}
    />
  );

  if (isLoading) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '400px' }}>
        <Spin size="large" tip="Đang tải..." />
      </div>
    );
  }

  if (isError) {
    return <Alert type="error" showIcon message="Có lỗi xảy ra khi tải dữ liệu." />;
  }

  return (
    <DndProvider backend={HTML5Backend}>
      <div className="banner-management-page">
        <PageHeader
          className="banner-header"
          title="Quản lý Ads"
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
                placeholder="Tìm kiếm banner..."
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
                Thêm Banner Quảng Cáo
              </Button>
            </div>
          </Flex>
        </Card>

        <MobileFab onClick={() => setIsMobileFilterOpen(true)} icon={<SearchOutlined />} title="Tìm kiếm & Thêm mới" />

        <MobileDrawer isOpen={isMobileFilterOpen} onClose={() => setIsMobileFilterOpen(false)} title="Menu Quản lý">
          <div className="drawer-section">
            <label>Tìm kiếm</label>
            <SearchInput
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Tìm kiếm banner..."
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
            Thêm Banner Mới
          </Button>
        </MobileDrawer>

        <div className="banner-grid">
          {filteredBanners.length === 0 ? (
            <Empty description="Chưa có banner nào. Hãy tạo mới!" className="empty-state" />
          ) : (
            paginatedBanners.map((banner, index) => {
              const realIndex = (currentPage - 1) * ITEMS_PER_PAGE + index;

              if (searchTerm) {
                return (
                  <div key={banner.id} className="draggable-wrapper">
                    {renderBannerCard(banner)}
                  </div>
                );
              }

              return (
                <DraggableBanner key={banner.id} banner={banner} index={realIndex} moveBanner={moveBanner} onDragEnd={handleDragEnd}>
                  {renderBannerCard(banner, realIndex)}
                </DraggableBanner>
              );
            })
          )}
        </div>

        {filteredBanners.length > 0 && (
          <Pagination
            total={filteredBanners.length}
            page={currentPage}
            limit={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
          />
        )}

        {isModalOpen && (
          <BannerModal
            banner={currentBanner}
            onClose={handleCloseModal}
            onSubmit={handleSubmit}
            isLoading={saveMutation.isPending}
            mode={modalMode}
          />
        )}

        <ConfirmationModal
          isOpen={deleteModal.isOpen}
          onClose={() => setDeleteModal({ isOpen: false, banner: null })}
          onConfirm={onConfirmDelete}
          title="Xóa Banner"
          message={`Bạn có chắc chắn muốn xóa banner "${deleteModal.banner?.title}"? Hành động này không thể hoàn tác.`}
          confirmLabel="Xóa Banner"
          isDanger
          isLoading={deleteMutation.isPending}
        />
      </div>
    </DndProvider>
  );
};

export default BannerListPage;
