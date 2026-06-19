import { useEffect, useMemo, useState } from 'react';
import { Button, Checkbox, Empty, List, Modal, Pagination, Select, Space, Typography } from 'antd';
import { CheckSquareOutlined, BorderOutlined } from '@ant-design/icons';
import SearchInput from '../../../components/common/SearchInput';
import { normalizeSpaces } from '../../../utils/stringUtils';
import { EXAM_STATUS_LABEL_MAP, EXAM_STATUS_OPTIONS, ExamStatus } from '../constants';

type QuickStatusExam = {
  id?: string | number;
  name?: string;
  category?: string;
  status?: string;
};

type BulkExamStatusPayload = {
  examIds: string[];
  status: ExamStatus;
};

type QuickStatusUpdateExamModalProps = {
  isOpen?: boolean;
  exams?: QuickStatusExam[];
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: BulkExamStatusPayload) => void | Promise<void>;
};

const ITEMS_PER_PAGE = 20;
const VALID_STATUS_SET = new Set(EXAM_STATUS_OPTIONS.map((item) => item.value));

const normalizeStatusValue = (value: unknown): ExamStatus | null => {
  // Chỉ cho phép các trạng thái nằm trong cấu hình để tránh gửi payload ngoài hợp đồng API.
  const normalized = String(value || '').trim() as ExamStatus;
  return VALID_STATUS_SET.has(normalized) ? normalized : null;
};

const normalizeExamId = (value: unknown): string => String(value || '').trim();

const QuickStatusUpdateExamModal = ({
  isOpen = false,
  exams = [],
  isSubmitting = false,
  onClose,
  onSubmit,
}: QuickStatusUpdateExamModalProps) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<ExamStatus>('active');
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    // Đóng modal sẽ reset toàn bộ state để lần mở sau không giữ thao tác cũ.
    if (!isOpen) {
      setSearchTerm('');
      setSelectedIds(new Set());
      setStatus('active');
      setCurrentPage(1);
    }
  }, [isOpen]);

  const normalizedSearch = normalizeSpaces(searchTerm).toLowerCase();
  const filteredExams = useMemo(() => {
    const sourceList = Array.isArray(exams) ? exams : [];
    if (!normalizedSearch) return sourceList;

    return sourceList.filter((exam) => {
      const name = normalizeSpaces(exam.name || '').toLowerCase();
      const category = normalizeSpaces(exam.category || '').toLowerCase();
      return name.includes(normalizedSearch) || category.includes(normalizedSearch);
    });
  }, [exams, normalizedSearch]);

  useEffect(() => {
    // Khi đổi từ khóa tìm kiếm thì quay về trang đầu để tránh page vượt quá tổng kết quả.
    setCurrentPage(1);
  }, [normalizedSearch, isOpen]);

  const totalPages = Math.max(1, Math.ceil(filteredExams.length / ITEMS_PER_PAGE));
  const page = Math.min(currentPage, totalPages);
  const paginatedExams = filteredExams.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);
  const selectedCount = selectedIds.size;
  const isAllFilteredSelected =
    filteredExams.length > 0 && filteredExams.every((exam) => selectedIds.has(normalizeExamId(exam.id)));

  const handleToggleExam = (examId: unknown) => {
    const normalizedId = normalizeExamId(examId);
    if (!normalizedId) return;

    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(normalizedId)) {
        next.delete(normalizedId);
      } else {
        next.add(normalizedId);
      }
      return next;
    });
  };

  const handleToggleSelectAllFiltered = () => {
    setSelectedIds((previous) => {
      const next = new Set(previous);

      if (isAllFilteredSelected) {
        // Chỉ bỏ chọn tập kết quả đang lọc để không làm mất các lựa chọn ở bộ lọc khác.
        filteredExams.forEach((exam) => next.delete(normalizeExamId(exam.id)));
        return next;
      }

      filteredExams.forEach((exam) => {
        const id = normalizeExamId(exam.id);
        if (id) next.add(id);
      });
      return next;
    });
  };

  const handleSubmit = async () => {
    const normalizedStatus = normalizeStatusValue(status);
    if (selectedCount === 0 || !normalizedStatus) return;

    await onSubmit({
      examIds: Array.from(selectedIds),
      status: normalizedStatus,
    });
  };

  const formatStatusLabel = (value: unknown) => {
    const normalizedStatus = normalizeStatusValue(value);
    return normalizedStatus ? EXAM_STATUS_LABEL_MAP[normalizedStatus] || 'Active' : 'Active';
  };

  return (
    <Modal
      open={isOpen}
      title="Cập nhật nhanh trạng thái bộ đề"
      onCancel={onClose}
      width={760}
      destroyOnClose
      footer={[
        <Button key="close" onClick={onClose} disabled={isSubmitting}>
          Đóng
        </Button>,
        <Button
          key="submit"
          type="primary"
          loading={isSubmitting}
          disabled={selectedCount === 0 || !normalizeStatusValue(status)}
          onClick={handleSubmit}
        >
          Cập nhật trạng thái
        </Button>,
      ]}
    >
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Typography.Text type="secondary">
          Chọn các bộ đề cần cập nhật và gán lại trạng thái đồng loạt.
        </Typography.Text>

        <Space.Compact block>
          <SearchInput
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Tìm kiếm bộ đề..."
          />
          <Select
            value={status}
            options={EXAM_STATUS_OPTIONS}
            onChange={(nextStatus) => setStatus(nextStatus)}
            disabled={isSubmitting}
            style={{ minWidth: 180 }}
          />
        </Space.Compact>

        <Space style={{ width: '100%', justifyContent: 'space-between' }} wrap>
          <Button
            icon={isAllFilteredSelected ? <CheckSquareOutlined /> : <BorderOutlined />}
            onClick={handleToggleSelectAllFiltered}
            disabled={filteredExams.length === 0 || isSubmitting}
          >
            {isAllFilteredSelected
              ? `Bỏ chọn tất cả kết quả (${filteredExams.length})`
              : `Chọn tất cả kết quả (${filteredExams.length})`}
          </Button>
          <Typography.Text>
            Đã chọn: <Typography.Text strong>{selectedCount}</Typography.Text>
          </Typography.Text>
        </Space>

        <List
          bordered
          dataSource={paginatedExams}
          locale={{ emptyText: <Empty description="Không có bộ đề phù hợp với điều kiện tìm kiếm." /> }}
          renderItem={(exam) => {
            const normalizedId = normalizeExamId(exam.id);
            const isSelected = selectedIds.has(normalizedId);

            return (
              <List.Item
                onClick={() => !isSubmitting && handleToggleExam(normalizedId)}
                style={{ cursor: isSubmitting ? 'not-allowed' : 'pointer' }}
              >
                <List.Item.Meta
                  avatar={<Checkbox checked={isSelected} disabled={isSubmitting} />}
                  title={exam.name || '---'}
                  description={`ID: ${normalizedId} · ${formatStatusLabel(exam.status)}`}
                />
              </List.Item>
            );
          }}
        />

        {totalPages > 1 && (
          <Pagination
            align="center"
            current={page}
            pageSize={ITEMS_PER_PAGE}
            total={filteredExams.length}
            showSizeChanger={false}
            disabled={isSubmitting}
            onChange={setCurrentPage}
          />
        )}
      </Space>
    </Modal>
  );
};

export default QuickStatusUpdateExamModal;
