import { useRef, useState } from 'react';
import { Card } from 'antd';
import { toast } from 'react-toastify';
import { DndProvider, useDrag, useDrop } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';

import AnnouncementModal from '../../components/AnnouncementModal/AnnouncementModal';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import PageHeader from '../../../../components/common/PageHeader';
import Pagination from '../../../../components/common/Pagination';
import AnnouncementFilterBar from '../AnnouncementFilterBar';
import AnnouncementTable from '../AnnouncementTable';
import { useAnnouncementList } from '../../hooks/useAnnouncementList';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import { createAnnouncement, deleteAnnouncement, updateAnnouncement } from 'features/announcements/api/announcementApi';
import { getAnnouncementId, isAnnouncementVisible } from '../../utils';
import type { Announcement, AnnouncementPayload, AnnouncementReorderItem } from '../../types';
import './AnnouncementListPage.css';

type DragItem = {
  id: string;
  index: number;
};

type DraggableBodyRowProps = React.HTMLAttributes<HTMLTableRowElement> & {
  moveRow: (dragIndex: number, hoverIndex: number) => void;
  onDragEnd: () => void;
  'data-row-index'?: number | string;
  'data-row-key'?: string | number;
};

const DND_ROW_TYPE = 'announcement-row';

const DraggableBodyRow = ({
  moveRow,
  onDragEnd,
  className,
  style,
  ...restProps
}: DraggableBodyRowProps) => {
  const rowRef = useRef<HTMLTableRowElement | null>(null);
  const rowIndex = Number(restProps['data-row-index'] || 0);

  const [, drop] = useDrop<DragItem>({
    accept: DND_ROW_TYPE,
    hover(dragItem, monitor) {
      if (!rowRef.current) return;

      const dragIndex = dragItem.index;
      const hoverIndex = rowIndex;
      if (dragIndex === hoverIndex) return;

      const hoverRect = rowRef.current.getBoundingClientRect();
      const hoverMiddleY = (hoverRect.bottom - hoverRect.top) / 2;
      const clientOffset = monitor.getClientOffset();
      const hoverClientY = (clientOffset?.y || 0) - hoverRect.top;

      if (dragIndex < hoverIndex && hoverClientY < hoverMiddleY) return;
      if (dragIndex > hoverIndex && hoverClientY > hoverMiddleY) return;

      moveRow(dragIndex, hoverIndex);
      dragItem.index = hoverIndex;
    },
  });

  const [{ isDragging }, drag] = useDrag({
    type: DND_ROW_TYPE,
    item: () => ({ id: String(restProps['data-row-key'] || ''), index: rowIndex }),
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
    end: onDragEnd,
  });

  drag(drop(rowRef));

  return (
    <tr
      ref={rowRef}
      className={className}
      style={{ ...style, opacity: isDragging ? 0 : 1 }}
      {...restProps}
    />
  );
};

const AnnouncementListPage = () => {
  const { refresh, invalidate } = useAppRefresh();
  const {
    queryClient,
    announcements,
    isLoading,
    searchTerm,
    setSearchTerm,
    filter,
    setFilter,
    filteredAnnouncements,
    paginatedAnnouncements,
    currentPage,
    setCurrentPage,
    isReorderEnabled,
    hasPendingReorder,
    setHasPendingReorder,
    ITEMS_PER_PAGE,
    getCurrentAnnouncements,
    markPendingReorder,
    moveRow,
  } = useAnnouncementList();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<Announcement | null>(null);
  const [isViewMode, setIsViewMode] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSavingReorder, setIsSavingReorder] = useState(false);
  const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; item: Announcement | null }>({ isOpen: false, item: null });
  const [isDeleting, setIsDeleting] = useState(false);

  const handleMoveRowByButton = (realIndex: number, direction: -1 | 1) => {
    if (!isReorderEnabled) return;

    const nextIndex = realIndex + direction;
    if (nextIndex < 0 || nextIndex >= announcements.length) return;

    moveRow(realIndex, nextIndex);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refresh([QUERY_KEYS.ANNOUNCEMENTS]);
    setIsRefreshing(false);
    setHasPendingReorder(false);
  };

  const handleSaveReorder = async () => {
    const currentAnnouncements = getCurrentAnnouncements();
    const updates: AnnouncementReorderItem[] = currentAnnouncements
      .map((item, index) => ({ id: getAnnouncementId(item), order: index + 1 }))
      .filter((item, index) => currentAnnouncements[index]?.order !== item.order);

    if (!updates.length) {
      setHasPendingReorder(false);
      toast.info('Không có thay đổi thứ tự cần lưu.');
      return;
    }

    setIsSavingReorder(true);
    try {
      const responses = await Promise.all(
        updates.map((item) => updateAnnouncement(item.id, { order: item.order }))
      );

      const hasQueuedRequest = responses.some((item) => item?.queued);
      if (hasQueuedRequest) {
        await Promise.all([
          invalidate([QUERY_KEYS.ANNOUNCEMENTS]),
          invalidate([QUERY_KEYS.APPROVAL_REQUESTS]),
        ]);
        toast.info('Đã gửi request chờ duyệt thay đổi thứ tự thông báo.');
      } else {
        toast.success('Đã lưu thứ tự ưu tiên thông báo.');
        invalidate([QUERY_KEYS.ANNOUNCEMENTS]);
      }
      setHasPendingReorder(false);
    } catch (error) {
      console.error('Lỗi lưu thứ tự ưu tiên:', error);
      toast.error('Không thể lưu thứ tự mới.');
      invalidate([QUERY_KEYS.ANNOUNCEMENTS]);
    } finally {
      setIsSavingReorder(false);
    }
  };

  const openCreateModal = () => {
    setSelectedItem(null);
    setIsViewMode(false);
    setIsModalOpen(true);
  };

  const handleSave = async (payload: AnnouncementPayload) => {
    try {
      const response = selectedItem
        ? await updateAnnouncement(getAnnouncementId(selectedItem), payload)
        : await createAnnouncement(payload);

      const defaultMessage = selectedItem ? 'Cập nhật thông báo thành công.' : 'Tạo thông báo mới thành công.';

      toast[response?.queued ? 'info' : 'success'](response?.message || defaultMessage);
      invalidate([QUERY_KEYS.ANNOUNCEMENTS]);
      setIsModalOpen(false);
    } catch (error) {
      console.error('Lỗi lưu thông báo:', error);
      toast.error(error instanceof Error ? error.message : 'Không thể lưu thông báo.');
    }
  };

  const handleToggleStatus = async (item: Announcement) => {
    const desiredActive = !isAnnouncementVisible(item);
    const nextStatus = desiredActive ? 'active' : 'inactive';
    const itemId = getAnnouncementId(item);

    queryClient.setQueryData<Announcement[]>(
      [QUERY_KEYS.ANNOUNCEMENTS],
      (oldAnnouncements = []) =>
        oldAnnouncements.map((announcement) =>
          getAnnouncementId(announcement) === itemId
            ? { ...announcement, status: nextStatus, effectiveStatus: desiredActive }
            : announcement,
        ),
    );

    try {
      const response = await updateAnnouncement(itemId, { status: nextStatus });
      toast[response?.queued ? 'info' : 'success'](
        response?.message || `Đã ${desiredActive ? 'hiển thị' : 'ẩn'} thông báo.`,
      );
      invalidate([QUERY_KEYS.ANNOUNCEMENTS]);
    } catch (error) {
      console.error('Lỗi cập nhật trạng thái:', error);
      toast.error('Không thể cập nhật trạng thái thông báo.');
      invalidate([QUERY_KEYS.ANNOUNCEMENTS]);
    }
  };

  const handleDelete = (item: Announcement) => {
    setDeleteModal({ isOpen: true, item });
  };

  const onConfirmDelete = async () => {
    if (!deleteModal.item) return;

    setIsDeleting(true);
    try {
      const response = await deleteAnnouncement(getAnnouncementId(deleteModal.item));
      toast[response?.queued ? 'info' : 'success'](response?.message || 'Đã xóa thông báo.');
      setDeleteModal({ isOpen: false, item: null });
      invalidate([QUERY_KEYS.ANNOUNCEMENTS]);
    } catch (error) {
      console.error('Lỗi xóa thông báo:', error);
      toast.error('Không thể xóa thông báo.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="announcement-page">
      <PageHeader
        className="announcement-header"
        infoClassName="announcement-header-info"
        title="Quản Lý Tin Tức & Thông Báo"
        description="Tạo và quản lý các thông báo hiển thị trên ứng dụng"
      />

      <AnnouncementFilterBar
        filter={filter}
        searchTerm={searchTerm}
        isSavingReorder={isSavingReorder}
        hasPendingReorder={hasPendingReorder}
        isReorderEnabled={isReorderEnabled}
        isRefreshing={isRefreshing}
        onFilterChange={setFilter}
        onSearchChange={setSearchTerm}
        onSaveReorder={handleSaveReorder}
        onRefresh={handleRefresh}
        onAddAnnouncement={openCreateModal}
      />

      <DndProvider backend={HTML5Backend}>
        <Card className="announcement-table-card" bordered={false}>
          <AnnouncementTable
            items={paginatedAnnouncements}
            isLoading={isLoading}
            isReorderEnabled={isReorderEnabled}
            currentPage={currentPage}
            itemsPerPage={ITEMS_PER_PAGE}
            rowKey={getAnnouncementId}
            onView={(item) => {
              setSelectedItem(item);
              setIsViewMode(true);
              setIsModalOpen(true);
            }}
            onEdit={(item) => {
              setSelectedItem(item);
              setIsViewMode(false);
              setIsModalOpen(true);
            }}
            onDelete={handleDelete}
            onToggleStatus={handleToggleStatus}
            onMoveRowByButton={handleMoveRowByButton}
            onAddAnnouncement={openCreateModal}
            draggableRowComponent={(rowProps) => (
              <DraggableBodyRow {...rowProps} moveRow={moveRow} onDragEnd={markPendingReorder} />
            )}
          />

          <Pagination
            total={filteredAnnouncements.length}
            page={currentPage}
            limit={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
          />
        </Card>
      </DndProvider>

      <AnnouncementModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleSave}
        initialData={selectedItem}
        isViewMode={isViewMode}
      />

      <ConfirmationModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, item: null })}
        onConfirm={onConfirmDelete}
        title="Xóa thông báo"
        message={`Bạn có chắc chắn muốn xóa thông báo "${deleteModal.item?.title || ''}"? Hành động này không thể hoàn tác.`}
        confirmLabel="Xóa thông báo"
        isDanger
        isLoading={isDeleting}
      />
    </div>
  );
};

export default AnnouncementListPage;
