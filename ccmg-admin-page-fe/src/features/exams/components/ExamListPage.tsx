import React, { useState, useMemo } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Card,
  Table,
  Button,
  Input,
  Space,
  Tag,
  Modal,
  Dropdown,
  Select,
  Typography,
  Flex,
} from 'antd';
import type { TableProps } from 'antd';
import {
  PlusOutlined,
  ReloadOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  MoreOutlined,
  ClockCircleOutlined,
  BookOutlined,
} from '@ant-design/icons';

import { getAllExams, deleteExam, bulkUpdateExamStatus } from 'features/exams/api/examApi';
import useSearch from '../../../hooks/useSearch';
import useAppRefresh from '../../../hooks/useAppRefresh';
import useClampedPagination from '../../../hooks/useClampedPagination';
import { QUERY_KEYS } from '../../../constants/queryKeys';
import { normalizeSpaces } from '../../../utils/stringUtils';
import RowActionButton from '../../../components/common/RowActionButton';
import QuickStatusUpdateExamModal from './QuickStatusUpdateExamModal';
import { EXAM_STATUS_LABEL_MAP, EXAM_STATUS_OPTIONS, ExamStatus } from '../constants';
import type { ExamBulkStatusResponse, ExamItem, ExamMutationResponse } from '../types';

const { Title, Text } = Typography;

const EXAM_STATUS_VALUES = EXAM_STATUS_OPTIONS.map((option) => option.value);

/** Cấu trúc dữ liệu của một bộ đề. */
const getErrorMessage = (error: unknown, fallback: string) => (
  error instanceof Error ? error.message || fallback : fallback
);

const getBulkStatusSummary = (payload: ExamBulkStatusResponse) => {
  const data = payload?.data;
  if (data && typeof data === 'object' && 'summary' in data) {
    return data.summary || {};
  }
  return payload.summary || {};
};

const ExamListPage: React.FC = () => {
  const navigate = useNavigate();
  const { refresh, invalidate } = useAppRefresh();
  const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();

  const [filterType, setFilterType] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<ExamStatus>('active');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [isQuickStatusModalOpen, setIsQuickStatusModalOpen] = useState(false);
  const [isBulkUpdatingStatus, setIsBulkUpdatingStatus] = useState(false);

  const itemsPerPage = 10;

  // Lấy danh sách bộ đề
  const { data: exams = [], isLoading } = useQuery<ExamItem[]>({
    queryKey: [QUERY_KEYS.EXAMS],
    queryFn: getAllExams,
  });

  // Mutation xóa bộ đề
  const deleteMutation = useMutation({
    mutationFn: deleteExam,
    onSuccess: (response: ExamMutationResponse) => {
      invalidate(QUERY_KEYS.EXAMS);
      if (response?.queued) {
        toast.info(response.message || 'Đã gửi request duyệt xóa bộ đề.');
        invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
      } else {
        toast.success('Đã xóa bộ đề thành công');
      }
    },
    onError: (error: unknown) => {
      console.error(error);
      toast.error('Không thể xóa bộ đề: ' + getErrorMessage(error, 'Lỗi không xác định'));
    },
  });

  // Làm mới danh sách
  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refresh(QUERY_KEYS.EXAMS);
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const handleDelete = (exam: ExamItem) => {
    Modal.confirm({
      title: 'Xóa bộ đề',
      content: `Bạn có chắc chắn muốn xóa bộ đề "${exam.name}"? Hành động này không thể hoàn tác.`,
      okText: 'Xóa ngay',
      okType: 'danger',
      cancelText: 'Hủy',
      onOk: () => {
        return deleteMutation.mutateAsync({
          id: exam.id,
          type: exam.type,
          category: exam.category,
        });
      },
    });
  };

  // Chuyển sang trang chỉnh sửa
  const handleEdit = (exam: ExamItem) => {
    if (!exam.id) {
      toast.error('Lỗi: Không tìm thấy ID của bộ đề này.');
      return;
    }
    navigate(`/exams/${exam.id}/edit`, {
      state: {
        type: exam.type,
        category: exam.category,
      },
    });
  };

  const resolveExamStatus = (value: unknown): ExamStatus => {
    const status = String(value || '').trim() as ExamStatus;
    return EXAM_STATUS_VALUES.includes(status) ? status : 'active';
  };

  // Lọc dữ liệu
  const filteredExams = useMemo(() => {
    return exams.filter((exam) => {
      const term = normalizeSpaces(debouncedSearchTerm).toLowerCase();
      const matchesSearch =
        normalizeSpaces(exam.name || '')
          .toLowerCase()
          .includes(term) ||
        normalizeSpaces(exam.category || '')
          .toLowerCase()
          .includes(term);
      const matchesType = filterType === 'all' || exam.type === filterType;
      const matchesCategory = filterCategory === 'all' || exam.category === filterCategory;
      const matchesStatus = resolveExamStatus(exam?.status) === filterStatus;

      return matchesSearch && matchesType && matchesCategory && matchesStatus;
    });
  }, [exams, debouncedSearchTerm, filterType, filterCategory, filterStatus]);

  // Phân trang
  const { currentPage, setCurrentPage, paginatedItems } = useClampedPagination(filteredExams, {
    pageSize: itemsPerPage,
    resetKey: `${debouncedSearchTerm}|${filterType}|${filterCategory}|${filterStatus}`,
  });

  const categoryLabel = (cat: string) => {
    if (cat === 'CO_SO') return 'Cơ sở';
    if (cat === 'CHUYEN_MON') return 'Chuyên môn';
    return cat;
  };

  const typeLabel = (type: string) => (type === 'multiple-choice' ? 'Trắc nghiệm' : 'Tự luận');

  const statusColorMap: Record<ExamStatus, string> = {
    active: 'success',
    inactive: 'default',
    outDate: 'warning',
  };

  const quickStatusCandidateExams = useMemo(() => {
    return filteredExams
      .map((exam) => ({
        id: String(exam?.id || '').trim(),
        name: exam?.name || '',
        category: exam?.category || '',
        status: resolveExamStatus(exam?.status),
      }))
      .filter((exam) => exam.id);
  }, [filteredExams]);

  const handleBulkStatusUpdate = async ({
    examIds,
    status,
  }: {
    examIds: string[];
    status: ExamStatus;
  }) => {
    setIsBulkUpdatingStatus(true);
    try {
      const payload = await bulkUpdateExamStatus(examIds, status);
      const summary = getBulkStatusSummary(payload);
      const updated = Number(summary.updated || 0);
      const queued = Number(summary.queued || 0);
      const skipped = Number(summary.skipped || 0);
      const failed = Number(summary.failed || 0);

      if (queued > 0) {
        toast.success(`Đã gửi duyệt: ${queued} bộ đề, ${skipped} bỏ qua, ${failed} lỗi.`);
        invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
      } else {
        toast.success(`Đã cập nhật: ${updated} bộ đề, ${skipped} bỏ qua, ${failed} lỗi.`);
      }

      invalidate(QUERY_KEYS.EXAMS);
      setIsQuickStatusModalOpen(false);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Không thể cập nhật trạng thái bộ đề.'));
    } finally {
      setIsBulkUpdatingStatus(false);
    }
  };

  // Cấu hình cột cho AntD Table
  const columns: TableProps<ExamItem>['columns'] = [
    {
      title: 'Tên bộ đề',
      dataIndex: 'name',
      key: 'name',
      width: '30%',
      render: (text) => (
        <Space>
          <div style={{
            width: 32, height: 32, borderRadius: 8,
            background: 'rgba(var(--color-primary-rgb), 0.15)', color: 'var(--color-primary)',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <BookOutlined style={{ fontSize: 16 }} />
          </div>
          <Text strong style={{ fontSize: 15 }}>{text}</Text>
        </Space>
      ),
    },
    {
      title: 'Phân loại',
      dataIndex: 'category',
      key: 'category',
      width: '15%',
      render: (cat) => (
        <Tag color={cat === 'CO_SO' ? 'blue' : cat === 'CHUYEN_MON' ? 'purple' : 'default'}>
          {categoryLabel(cat)}
        </Tag>
      ),
    },
    {
      title: 'Hình thức',
      dataIndex: 'type',
      key: 'type',
      width: '15%',
      render: (type) => <Tag color="geekblue">{typeLabel(type)}</Tag>,
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      align: 'center',
      width: 120,
      render: (status) => {
        const resolvedStatus = resolveExamStatus(status);
        return (
          <Tag color={statusColorMap[resolvedStatus]}>
            {EXAM_STATUS_LABEL_MAP[resolvedStatus] || 'Active'}
          </Tag>
        );
      },
    },
    {
      title: 'Thời gian',
      key: 'time',
      align: 'center',
      width: 120,
      render: (_, record) => (
        <Space size={4}>
          <ClockCircleOutlined style={{ color: '#8c8c8c' }} />
          <Text type="secondary">{record.time || record.durationMinutes}s</Text>
        </Space>
      ),
    },
    {
      title: 'Số câu',
      key: 'questionCount',
      align: 'center',
      width: 100,
      render: (_, record) => <Tag>{record.questions?.length || 0} câu</Tag>,
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'center',
      width: 150,
      render: (_, record) => (
        <Space size="small">
          <RowActionButton
            variant="view"
            icon={<EyeOutlined />}
            title="Xem chi tiết"
            onClick={() => navigate(`/exams/${record.id}`)}
          />
          <RowActionButton
            variant="edit"
            icon={<EditOutlined />}
            title="Chỉnh sửa"
            onClick={() => handleEdit(record)}
          />
          <RowActionButton
            variant="delete"
            icon={<DeleteOutlined />}
            title="Xóa"
            onClick={() => handleDelete(record)}
          />
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: 24 }}>
      <div style={{ marginBottom: 24 }}>
        <Title level={2} style={{ margin: 0, fontWeight: 700 }}>
          Quản Lý Bộ Đề
        </Title>
        <Text type="secondary" style={{ fontSize: 16 }}>
          Danh sách các bộ đề thi đã tạo trong hệ thống
        </Text>
      </div>

      <Card
        bordered={false}
        style={{
          borderRadius: 16,
          boxShadow: '0 4px 24px rgba(0,0,0,0.06)',
          overflow: 'hidden',
        }}
        bodyStyle={{ padding: 0 }}
      >
        {/* Thanh công cụ / Filters */}
        <div style={{ padding: '24px 24px 16px', background: 'var(--bg-surface-soft)', borderBottom: '1px solid var(--border-color)' }}>
          <Flex gap="middle" wrap="wrap" justify="space-between" align="center">
            <Flex gap="middle" wrap="wrap" style={{ flex: 1 }}>
              <Input.Search
                placeholder="Tìm kiếm bộ đề..."
                allowClear
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ width: 300, borderRadius: 8 }}
                size="large"
              />
              <Select
                options={[
                  { label: 'Tất cả loại', value: 'all' },
                  { label: 'Trắc nghiệm', value: 'multiple-choice' },
                  { label: 'Tự luận', value: 'essay' },
                ]}
                value={filterType}
                onChange={(val) => setFilterType(val as string)}
                size="large"
                style={{ minWidth: 150 }}
              />
              <Select
                options={[
                  { label: 'Tất cả lĩnh vực', value: 'all' },
                  { label: 'Cơ sở', value: 'CO_SO' },
                  { label: 'Chuyên môn', value: 'CHUYEN_MON' },
                ]}
                value={filterCategory}
                onChange={(val) => setFilterCategory(val as string)}
                size="large"
                style={{ minWidth: 150 }}
              />
              <Select
                options={EXAM_STATUS_OPTIONS}
                value={filterStatus}
                onChange={(val) => setFilterStatus(val as ExamStatus)}
                size="large"
                style={{ minWidth: 150 }}
              />
            </Flex>
            
            <Space>
              <Button
                icon={<ReloadOutlined />}
                onClick={handleRefresh}
                loading={isRefreshing}
                size="large"
                style={{ borderRadius: 8 }}
              >
                Làm mới
              </Button>
              <Dropdown
                menu={{
                  items: [
                    {
                      key: 'bulk-status',
                      label: isBulkUpdatingStatus
                        ? 'Đang cập nhật trạng thái...'
                        : 'Cập nhật trạng thái nhanh',
                      icon: <EditOutlined />,
                      disabled: quickStatusCandidateExams.length === 0 || isBulkUpdatingStatus,
                      onClick: () => setIsQuickStatusModalOpen(true),
                    },
                  ],
                }}
              >
                <Button icon={<MoreOutlined />} size="large" style={{ borderRadius: 8 }}>Công cụ dữ liệu</Button>
              </Dropdown>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => navigate('/exams/create')}
                size="large"
                style={{ borderRadius: 8 }}
              >
                Tạo Bộ Đề Mới
              </Button>
            </Space>
          </Flex>
        </div>

        {/* Table */}
        <div style={{ padding: 24 }}>
          <Table
            columns={columns}
            dataSource={paginatedItems}
            rowKey="id"
            loading={isLoading || isRefreshing}
            pagination={{
              current: currentPage,
              pageSize: itemsPerPage,
              total: filteredExams.length,
              onChange: (page) => setCurrentPage(page),
              showSizeChanger: false,
              showTotal: (total) => `Tổng số ${total} bộ đề`,
              style: { marginTop: 24 },
            }}
            scroll={{ x: 1000 }}
            rowClassName={() => 'hover-row-effect'}
          />
        </div>

        <QuickStatusUpdateExamModal
          isOpen={isQuickStatusModalOpen}
          exams={quickStatusCandidateExams}
          isSubmitting={isBulkUpdatingStatus}
          onClose={() => setIsQuickStatusModalOpen(false)}
          onSubmit={handleBulkStatusUpdate}
        />
      </Card>

      <style>{`
        .hover-row-effect:hover > td {
          background-color: var(--bg-surface-soft) !important;
          transition: background-color 0.3s ease;
        }
      `}</style>
    </div>
  );
};

export default ExamListPage;
