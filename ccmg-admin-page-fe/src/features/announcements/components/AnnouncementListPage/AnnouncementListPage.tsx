import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  Card,
  Empty,
  Input,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  Flex,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  HolderOutlined,
  PlusOutlined,
  ReloadOutlined,
  SaveOutlined,
} from '@ant-design/icons';
import { toast } from 'react-toastify';
import { DndProvider, useDrag, useDrop } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';

import { ANNOUNCEMENT_TYPE_META } from '../../constants';
import AnnouncementModal from '../../components/AnnouncementModal/AnnouncementModal';
import type {
  Announcement,
  AnnouncementPayload,
  AnnouncementReorderItem,
} from '../../types';
import {
  createAnnouncement,
  deleteAnnouncement,
  fetchAnnouncements,
  reorderAnnouncements,
  updateAnnouncement,
} from '../../../../services/announcementApi';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import PageHeader from '../../../../components/common/PageHeader';
import Pagination from '../../../../components/common/Pagination';
import RowActionButton from '../../../../components/common/RowActionButton';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import useClampedPagination from '../../../../hooks/useClampedPagination';
import useSearch from '../../../../hooks/useSearch';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import { normalizeSpaces } from '../../../../utils/stringUtils';
import './AnnouncementListPage.css';

type AnnouncementFilter = 'all' | 'active' | 'hidden';

type DragItem = {
  id: string;
  index: number;
};

type DraggableBodyRowProps = React.HTMLAttributes<HTMLTableRowElement> & {
  moveRow: (dragIndex: number, hoverIndex: number) => void;
  onDragEnd: () => void;
};

const ITEMS_PER_PAGE = 10;
const DND_ROW_TYPE = 'announcement-row';

const normalizeAnnouncementList = (payload: { data?: Announcement[] } | Announcement[]) =>
  Array.isArray(payload) ? payload : payload.data || [];

const getAnnouncementId = (item: Announcement) => item.id || item._id || '';

const isAnnouncementVisible = (item: Announcement) =>
  typeof item.effectiveStatus === 'boolean'
    ? item.effectiveStatus
    : item.status === 'active';

const formatDate = (dateString?: string | null) => {
  if (!dateString) return 'Vĩnh viễn';

  return new Date(dateString).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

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
  const queryClient = useQueryClient();
  const { refresh, invalidate } = useAppRefresh();
  const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();

  const [filter, setFilter] = useState<AnnouncementFilter>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<Announcement | null>(null);
  const [isViewMode, setIsViewMode] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasPendingReorder, setHasPendingReorder] = useState(false);
  const [isSavingReorder, setIsSavingReorder] = useState(false);
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    item: Announcement | null;
  }>({ isOpen: false, item: null });
  const [isDeleting, setIsDeleting] = useState(false);

  const { data: announcements = [], isLoading } = useQuery({
    queryKey: [QUERY_KEYS.ANNOUNCEMENTS],
    queryFn: async () => normalizeAnnouncementList(await fetchAnnouncements()),
  });

  // Lọc dữ liệu ở client để giữ phản hồi tức thì khi tìm kiếm hoặc đổi tab trạng thái.
  const filteredAnnouncements = useMemo(() => {
    const normalizedSearch = normalizeSpaces(debouncedSearchTerm).toLowerCase();

    return announcements.filter((item) => {
      const matchesSearch = normalizeSpaces(item.title || '')
        .toLowerCase()
        .includes(normalizedSearch);
      const visible = isAnnouncementVisible(item);
      const matchesFilter =
        filter === 'all' || (filter === 'active' ? visible : !visible);

      return matchesSearch && matchesFilter;
    });
  }, [announcements, debouncedSearchTerm, filter]);

  const {
    currentPage,
    setCurrentPage,
    paginatedItems: paginatedAnnouncements,
  } = useClampedPagination(filteredAnnouncements, {
    pageSize: ITEMS_PER_PAGE,
    resetKey: `${filter}|${debouncedSearchTerm}`,
  });

  const isReorderEnabled = filter === 'all' && !debouncedSearchTerm;

  // Bỏ useEffect reset hasPendingReorder để tránh reset nhầm khi kéo thả

  const getCurrentAnnouncements = () =>
    queryClient.getQueryData<Announcement[]>([QUERY_KEYS.ANNOUNCEMENTS]) || [];

  const markPendingReorder = () => {
    const currentAnnouncements = getCurrentAnnouncements();
    const hasChanged = currentAnnouncements.some((item, index) => {
      const currentOrder = Number.isInteger(item.order) ? item.order : 0;
      return Number(currentOrder) !== index + 1;
    });

    setHasPendingReorder(hasChanged);
  };

  const moveRow = (dragIndex: number, hoverIndex: number) => {
    if (!isReorderEnabled) return;

    queryClient.setQueryData<Announcement[]>(
      [QUERY_KEYS.ANNOUNCEMENTS],
      (oldAnnouncements = []) => {
        const nextAnnouncements = [...oldAnnouncements];
        const [draggedItem] = nextAnnouncements.splice(dragIndex, 1);
        nextAnnouncements.splice(hoverIndex, 0, draggedItem);
        return nextAnnouncements;
      },
    );
    setHasPendingReorder(true);
  };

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

      const defaultMessage = selectedItem
        ? 'Cập nhật thông báo thành công.'
        : 'Tạo thông báo mới thành công.';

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

    // Cập nhật optimistic để người dùng thấy trạng thái mới ngay, sau đó đồng bộ lại từ API.
    queryClient.setQueryData<Announcement[]>(
      [QUERY_KEYS.ANNOUNCEMENTS],
      (oldAnnouncements = []) =>
        oldAnnouncements.map((announcement) =>
          getAnnouncementId(announcement) === itemId
            ? {
                ...announcement,
                status: nextStatus,
                effectiveStatus: desiredActive,
              }
            : announcement,
        ),
    );

    try {
      const response = await updateAnnouncement(itemId, { status: nextStatus });
      toast[response?.queued ? 'info' : 'success'](
        response?.message ||
          `Đã ${desiredActive ? 'hiển thị' : 'ẩn'} thông báo.`,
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
      toast[response?.queued ? 'info' : 'success'](
        response?.message || 'Đã xóa thông báo.',
      );
      setDeleteModal({ isOpen: false, item: null });
      invalidate([QUERY_KEYS.ANNOUNCEMENTS]);
    } catch (error) {
      console.error('Lỗi xóa thông báo:', error);
      toast.error('Không thể xóa thông báo.');
    } finally {
      setIsDeleting(false);
    }
  };

  const columns: ColumnsType<Announcement> = [
    {
      title: '',
      width: 52,
      render: () =>
        isReorderEnabled ? (
          <Tooltip title="Kéo để đổi thứ tự">
            <HolderOutlined className="announcement-drag-handle" />
          </Tooltip>
        ) : null,
    },
    {
      title: 'Thông tin',
      dataIndex: 'title',
      render: (_: string, item) => (
        <Space direction="vertical" size={2}>
          <Typography.Text strong>{item.title}</Typography.Text>
          <Typography.Link href={item.targetUrl} target="_blank" rel="noreferrer">
            {item.targetUrl}
          </Typography.Link>
        </Space>
      ),
    },
    {
      title: 'Loại tin',
      dataIndex: 'type',
      align: 'center',
      width: 140,
      render: (type: Announcement['type']) => {
        const meta = ANNOUNCEMENT_TYPE_META[type] || ANNOUNCEMENT_TYPE_META.news;
        const Icon = meta.icon;

        return (
          <Tag color={meta.color} icon={<Icon />}>
            {meta.label}
          </Tag>
        );
      },
    },
    {
      title: 'Thời gian hiệu lực',
      width: 230,
      render: (_: unknown, item) => (
        <Space direction="vertical" size={2}>
          <Typography.Text>Từ: {formatDate(item.startDate)}</Typography.Text>
          <Typography.Text type="secondary">Đến: {formatDate(item.endDate)}</Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Ưu tiên',
      dataIndex: 'order',
      align: 'center',
      width: 100,
      render: (order?: number) => <Tag color="blue">#{Number(order || 0)}</Tag>,
    },
    {
      title: 'Trạng thái',
      align: 'center',
      width: 160,
      render: (_: unknown, item) => {
        const visible = isAnnouncementVisible(item);

        return (
          <Space direction="vertical" size={4} align="center">
            <Tag color={visible ? 'success' : 'default'}>
              {visible ? 'Đang hiển thị' : 'Đang ẩn'}
            </Tag>
            <Switch
              size="small"
              checked={visible}
              onChange={() => handleToggleStatus(item)}
            />
          </Space>
        );
      },
    },
    {
      title: 'Thao tác',
      align: 'center',
      width: 180,
      render: (_: unknown, item, index) => {
        const realIndex = (currentPage - 1) * ITEMS_PER_PAGE + index;
        const actions: ReactNode[] = [
          <RowActionButton
            key="view"
            variant="view"
            icon={<EyeOutlined />}
            title="Xem chi tiết"
            onClick={() => {
              setSelectedItem(item);
              setIsViewMode(true);
              setIsModalOpen(true);
            }}
          />,
          <RowActionButton
            key="edit"
            variant="edit"
            icon={<EditOutlined />}
            title="Chỉnh sửa"
            onClick={() => {
              setSelectedItem(item);
              setIsViewMode(false);
              setIsModalOpen(true);
            }}
          />,
          <RowActionButton
            key="delete"
            variant="delete"
            icon={<DeleteOutlined />}
            title="Xóa"
            onClick={() => handleDelete(item)}
          />,
        ];

        if (isReorderEnabled) {
          actions.unshift(
            <RowActionButton
              key="up"
              variant="move"
              icon={<ArrowUpOutlined />}
              title="Lên trên"
              disabled={realIndex === 0}
              onClick={() => handleMoveRowByButton(realIndex, -1)}
            />,
            <RowActionButton
              key="down"
              variant="move"
              icon={<ArrowDownOutlined />}
              title="Xuống dưới"
              disabled={realIndex === announcements.length - 1}
              onClick={() => handleMoveRowByButton(realIndex, 1)}
            />,
          );
        }

        return <Space size={6}>{actions}</Space>;
      },
    },
  ];

  return (
    <div className="announcement-page">
      <PageHeader
        className="announcement-header"
        infoClassName="announcement-header-info"
        title="Quản Lý Tin Tức & Thông Báo"
        description="Tạo và quản lý các thông báo hiển thị trên ứng dụng"
      />

      <Card className="announcement-toolbar" bordered={false}>
        <Flex gap="middle" wrap="wrap" justify="space-between" align="center" className="announcement-toolbar-content">
          <Space wrap size={12}>
            <Select
              value={filter}
              onChange={(value) => setFilter(value as AnnouncementFilter)}
              options={[
                { label: 'Tất cả', value: 'all' },
                { label: 'Đang hiển thị', value: 'active' },
                { label: 'Đã ẩn', value: 'hidden' },
              ]}
              style={{ minWidth: 150 }}
            />
            <Input.Search
              allowClear
              className="announcement-search"
              value={searchTerm}
              placeholder="Tìm kiếm thông báo..."
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </Space>
          <Space wrap size={12}>
            <Button
              icon={<SaveOutlined />}
              loading={isSavingReorder}
              disabled={!hasPendingReorder || !isReorderEnabled}
              onClick={handleSaveReorder}
            >
              Lưu thứ tự
            </Button>
            <Button
              icon={<ReloadOutlined spin={isRefreshing} />}
              onClick={handleRefresh}
              disabled={isRefreshing}
            >
              Làm mới
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
              Thêm thông báo
            </Button>
          </Space>
        </Flex>
      </Card>

      <DndProvider backend={HTML5Backend}>
        <Card className="announcement-table-card" bordered={false}>
          <Table
            rowKey={getAnnouncementId}
            loading={isLoading}
            columns={columns}
            dataSource={paginatedAnnouncements}
            pagination={false}
            locale={{
              emptyText: (
                <Empty
                  description="Chưa có thông báo nào"
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                >
                  <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
                    Tạo thông báo mới
                  </Button>
                </Empty>
              ),
            }}
            components={{
              body: {
                row: (rowProps: DraggableBodyRowProps) => (
                  <DraggableBodyRow
                    {...rowProps}
                    moveRow={moveRow}
                    onDragEnd={markPendingReorder}
                  />
                ),
              },
            }}
            onRow={
              ((_, index) => ({
                'data-row-index':
                  (currentPage - 1) * ITEMS_PER_PAGE + Number(index || 0),
              })) as any
            }
            scroll={{ x: 1100 }}
          />

          <Pagination
            total={filteredAnnouncements.length}
            page={currentPage}
            limit={ITEMS_PER_PAGE}
            onPageChange={(page: number) => setCurrentPage(page)}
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
