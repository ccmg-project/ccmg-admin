import React from 'react';
import { MinusOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Checkbox,
  Form,
  Input,
  InputNumber,
  Modal,
  Radio,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { toast } from 'react-toastify';
import {
  cancelQuestionBulkVoiceJob,
  createQuestionBulkVoiceApproval,
  createQuestionBulkVoiceJob,
  getQuestionBulkVoiceJob,
  listQuestionBulkVoiceJobs,
  listQuestionBulkVoiceJobItems,
  retryQuestionBulkVoiceJob,
  updateQuestionBulkVoiceItemReview,
  type QuestionBulkVoiceItem,
  type QuestionBulkVoiceJob,
  type QuestionBulkVoiceReviewStatus,
} from '../../api/questionBulkVoiceApi';
import { QUESTION_TOPICS } from '../../constants';
import './QuestionBulkVoiceModal.css';

const { Text } = Typography;

type QuestionBulkVoiceModalProps = {
  open: boolean;
  defaultCategory?: string;
  defaultTopicNumber: number | null;
  onClose: () => void;
  onCompleted?: () => void;
};

type FormValues = {
  topicNumber: number;
  mode: 'missing_only' | 'regenerate';
  languages: string[];
  targetTypes: Array<'question_content' | 'answer_option'>;
  speedRate: number;
};

type QuestionBulkVoiceQuestionGroup = {
  questionId: string;
  topicNumber?: number | null;
  questionText: string;
  items: QuestionBulkVoiceItem[];
  totalCount: number;
  succeededCount: number;
  failedCount: number;
  skippedCount: number;
  pendingCount: number;
  processingCount: number;
  reviewableCount: number;
  listenedCount: number;
};

const TERMINAL_JOB_STATUSES = new Set([
  'completed',
  'completed_with_errors',
  'cancelled',
  'failed',
]);

const DEFAULT_LANGUAGE_OPTIONS = [
  { label: 'Tiếng Việt', value: 'vi' },
  { label: 'Tiếng Anh', value: 'en' },
  { label: 'Tiếng Thái', value: 'th' },
  { label: 'Tiếng Hàn', value: 'ko' },
  { label: 'Tiếng Trung', value: 'zh' },
];

const TARGET_TYPE_OPTIONS = [
  { label: 'Nội dung câu hỏi', value: 'question_content' },
  { label: 'Các đáp án', value: 'answer_option' },
];

const MODE_OPTIONS = [
  { label: 'Chỉ tạo voice còn thiếu', value: 'missing_only' },
  { label: 'Tạo lại toàn bộ voice', value: 'regenerate' },
];

const ITEM_STATUS_COLOR: Record<string, string> = {
  pending: 'default',
  processing: 'processing',
  succeeded: 'success',
  failed: 'error',
  skipped: 'warning',
  cancelled: 'default',
};

const JOB_STATUS_LABEL: Record<string, string> = {
  queued: 'Đang chờ',
  running: 'Đang chạy',
  completed: 'Hoàn tất',
  completed_with_errors: 'Hoàn tất có lỗi',
  cancelled: 'Đã hủy',
  failed: 'Lỗi',
};

const ITEM_STATUS_LABEL: Record<string, string> = {
  pending: 'Chờ tạo',
  processing: 'Đang tạo',
  succeeded: 'Đã tạo',
  failed: 'Lỗi',
  skipped: 'Bỏ qua',
  cancelled: 'Đã hủy',
};

const getErrorMessage = (error: unknown, fallbackMessage: string) => (
  error instanceof Error && error.message ? error.message : fallbackMessage
);

const QuestionBulkVoiceModal: React.FC<QuestionBulkVoiceModalProps> = ({
  open,
  defaultCategory = '',
  defaultTopicNumber,
  onClose,
  onCompleted,
}) => {
  const [form] = Form.useForm<FormValues>();
  const [job, setJob] = React.useState<QuestionBulkVoiceJob | null>(null);
  const [items, setItems] = React.useState<QuestionBulkVoiceItem[]>([]);
  const [recentJobs, setRecentJobs] = React.useState<QuestionBulkVoiceJob[]>([]);
  const [isCreating, setIsCreating] = React.useState(false);
  const [isLoadingJobs, setIsLoadingJobs] = React.useState(false);
  const [isLoadingItems, setIsLoadingItems] = React.useState(false);
  const [isMutatingJob, setIsMutatingJob] = React.useState(false);
  const [isSubmittingApproval, setIsSubmittingApproval] = React.useState(false);
  const [updatingReviewItemId, setUpdatingReviewItemId] = React.useState<string | null>(null);
  const [retryingItemId, setRetryingItemId] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  const completionNotifiedRef = React.useRef(false);
  const latestPageRef = React.useRef(page);
  const latestPageSizeRef = React.useRef(pageSize);

  const isJobRunning = Boolean(job && !TERMINAL_JOB_STATUSES.has(job.status));

  React.useEffect(() => {
    latestPageRef.current = page;
  }, [page]);

  React.useEffect(() => {
    latestPageSizeRef.current = pageSize;
  }, [pageSize]);

  const loadRecentJobs = React.useCallback(async () => {
    setIsLoadingJobs(true);
    try {
      const result = await listQuestionBulkVoiceJobs({
        page: 1,
        limit: 20,
        topicNumber: defaultTopicNumber,
        category: defaultCategory && defaultCategory !== 'all' ? defaultCategory : '',
      });
      setRecentJobs(result.data);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Khong the tai danh sach job kiem tra voice.'));
    } finally {
      setIsLoadingJobs(false);
    }
  }, [defaultCategory, defaultTopicNumber]);

  const loadItems = React.useCallback(async (
    targetJobId: string,
    nextPage = page,
    nextPageSize = pageSize,
    options: { silent?: boolean } = {},
  ) => {
    if (!options.silent) setIsLoadingItems(true);
    try {
      const firstResult = await listQuestionBulkVoiceJobItems({
        jobId: targetJobId,
        page: 1,
        limit: 100,
      });
      const totalPages = Number(firstResult.meta?.totalPages || 1);
      const remainingResults = await Promise.all(
        Array.from({ length: Math.max(totalPages - 1, 0) }, (_, index) => (
          listQuestionBulkVoiceJobItems({
            jobId: targetJobId,
            page: index + 2,
            limit: 100,
          })
        )),
      );
      const allItems = [
        ...firstResult.data,
        ...remainingResults.flatMap((result) => result.data),
      ];

      setItems(allItems);
      setPage(Number(nextPage || 1));
      setPageSize(Number(nextPageSize || pageSize));
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Không thể tải danh sách voice đã tạo.'));
    } finally {
      if (!options.silent) setIsLoadingItems(false);
    }
  }, [page, pageSize]);

  const refreshJob = React.useCallback(async (targetJobId: string) => {
    try {
      const nextJob = await getQuestionBulkVoiceJob(targetJobId);
      setJob(nextJob);
      await loadItems(
        nextJob.id,
        latestPageRef.current,
        latestPageSizeRef.current,
        { silent: true },
      );

      if (TERMINAL_JOB_STATUSES.has(nextJob.status) && !completionNotifiedRef.current) {
        completionNotifiedRef.current = true;
        await loadItems(nextJob.id, 1, pageSize);
      }
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Không thể làm mới job tạo voice.'));
    }
  }, [loadItems, pageSize]);

  React.useEffect(() => {
    if (!open) return;

    form.setFieldsValue({
      topicNumber: defaultTopicNumber || 1,
      mode: 'missing_only',
      languages: DEFAULT_LANGUAGE_OPTIONS.map((option) => option.value),
      targetTypes: TARGET_TYPE_OPTIONS.map((option) => option.value) as FormValues['targetTypes'],
      speedRate: 1,
    });
    loadRecentJobs();
  }, [defaultTopicNumber, form, loadRecentJobs, open]);

  React.useEffect(() => {
    if (!open || !job?.id || !isJobRunning) return undefined;

    const timer = window.setInterval(() => {
      refreshJob(job.id);
    }, 2500);

    return () => window.clearInterval(timer);
  }, [isJobRunning, job?.id, open, refreshJob]);

  const handleCreateJob = async () => {
    const values = await form.validateFields();
    setIsCreating(true);
    completionNotifiedRef.current = false;

    try {
      const createdJob = await createQuestionBulkVoiceJob({
        topicNumber: values.topicNumber,
        category: defaultCategory && defaultCategory !== 'all' ? defaultCategory : undefined,
        mode: values.mode,
        languages: values.languages,
        targetTypes: values.targetTypes,
        speedRate: values.speedRate,
      });

      setJob(createdJob);
      toast.success('Đã tạo job tạo voice hàng loạt.');
      await loadItems(createdJob.id, 1, pageSize);
      await loadRecentJobs();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Không thể tạo job tạo voice.'));
    } finally {
      setIsCreating(false);
    }
  };

  const handleOpenExistingJob = async (jobId?: string) => {
    if (!jobId) {
      setJob(null);
      setItems([]);
      completionNotifiedRef.current = false;
      return;
    }

    setIsLoadingJobs(true);
    try {
      const selectedJob = await getQuestionBulkVoiceJob(jobId);
      setJob(selectedJob);
      completionNotifiedRef.current = TERMINAL_JOB_STATUSES.has(selectedJob.status);
      await loadItems(selectedJob.id, 1, pageSize);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Không thể mở job kiểm tra voice.'));
    } finally {
      setIsLoadingJobs(false);
    }
  };

  const handleRetryFailed = async () => {
    if (!job?.id) return;

    setIsMutatingJob(true);
    completionNotifiedRef.current = false;
    try {
      const nextJob = await retryQuestionBulkVoiceJob(job.id);
      setJob(nextJob);
      toast.success('Đã đưa các voice lỗi vào hàng đợi tạo lại.');
      await loadItems(nextJob.id, 1, pageSize);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Không thể tạo lại các voice lỗi.'));
    } finally {
      setIsMutatingJob(false);
    }
  };

  const handleRetryItem = async (item: QuestionBulkVoiceItem) => {
    if (!job?.id) return;

    setRetryingItemId(item.id);
    completionNotifiedRef.current = false;
    try {
      const nextJob = await retryQuestionBulkVoiceJob(job.id, [item.id]);
      setJob(nextJob);
      toast.success('Đã đưa voice này vào hàng đợi tạo lại.');
      await loadItems(nextJob.id, page, pageSize);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Không thể tạo lại voice này.'));
    } finally {
      setRetryingItemId(null);
    }
  };

  const handleCancelJob = async () => {
    if (!job?.id) return;

    setIsMutatingJob(true);
    try {
      const nextJob = await cancelQuestionBulkVoiceJob(job.id, 'Admin hủy từ giao diện quản trị');
      setJob(nextJob);
      toast.success('Đã hủy job tạo voice hàng loạt.');
      await loadItems(nextJob.id, 1, pageSize);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Không thể hủy job tạo voice.'));
    } finally {
      setIsMutatingJob(false);
    }
  };

  const handleSubmitApproval = async () => {
    if (!job?.id) return;
    const listenedItemIds = items
      .filter((item) => item.status === 'succeeded' && item.reviewStatus !== 'pending')
      .map((item) => item.id);
    if (listenedItemIds.length === 0) {
      toast.info('Chưa có voice nào đã nghe để gửi duyệt production.');
      return;
    }

    setIsSubmittingApproval(true);
    try {
      await createQuestionBulkVoiceApproval(job.id, listenedItemIds);
      toast.success('Đã tạo approval request cho các voice đã nghe.');
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Không thể tạo approval request cho voice đã nghe.'));
    } finally {
      setIsSubmittingApproval(false);
    }
  };

  const handleUpdateReview = async (
    item: QuestionBulkVoiceItem,
    reviewStatus: QuestionBulkVoiceReviewStatus,
  ) => {
    setUpdatingReviewItemId(item.id);
    try {
      const updatedItem = await updateQuestionBulkVoiceItemReview(item.id, reviewStatus);
      setItems((currentItems) => currentItems.map((currentItem) => (
        currentItem.id === updatedItem.id ? updatedItem : currentItem
      )));
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Không thể cập nhật trạng thái kiểm tra voice.'));
    } finally {
      setUpdatingReviewItemId(null);
    }
  };

  const handleMarkQuestionListened = async (group: QuestionBulkVoiceQuestionGroup) => {
    const reviewableItems = group.items.filter((item) => (
      item.status === 'succeeded' && item.reviewStatus === 'pending'
    ));
    if (reviewableItems.length === 0) return;

    setUpdatingReviewItemId(group.questionId);
    try {
      const updatedItems = await Promise.all(
        reviewableItems.map((item) => updateQuestionBulkVoiceItemReview(item.id, 'listened')),
      );
      const updatedItemMap = new Map(updatedItems.map((item) => [item.id, item]));
      setItems((currentItems) => currentItems.map((currentItem) => (
        updatedItemMap.get(currentItem.id) || currentItem
      )));
      toast.success('Đã đánh dấu câu hỏi là đã nghe lại.');
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Không thể đánh dấu câu hỏi là đã nghe.'));
    } finally {
      setUpdatingReviewItemId(null);
    }
  };

  const handleCloseModal = () => {
    if (job && TERMINAL_JOB_STATUSES.has(job.status)) {
      onCompleted?.();
    }
    onClose();
  };

  const questionGroups = React.useMemo<QuestionBulkVoiceQuestionGroup[]>(() => {
    const groups = new Map<string, QuestionBulkVoiceQuestionGroup>();
    const visibleItems = job?.mode === 'missing_only'
      ? items.filter((item) => item.status !== 'skipped')
      : items;

    visibleItems.forEach((item) => {
      const questionId = String(item.questionId || '').trim();
      if (!questionId) return;

      const currentGroup = groups.get(questionId) || {
        questionId,
        topicNumber: item.topicNumber,
        questionText: '',
        items: [],
        totalCount: 0,
        succeededCount: 0,
        failedCount: 0,
        skippedCount: 0,
        pendingCount: 0,
        processingCount: 0,
        reviewableCount: 0,
        listenedCount: 0,
      };

      currentGroup.items.push(item);
      currentGroup.totalCount += 1;
      if (item.status === 'succeeded') currentGroup.succeededCount += 1;
      if (item.status === 'failed') currentGroup.failedCount += 1;
      if (item.status === 'skipped') currentGroup.skippedCount += 1;
      if (item.status === 'pending') currentGroup.pendingCount += 1;
      if (item.status === 'processing') currentGroup.processingCount += 1;
      if (item.status === 'succeeded') currentGroup.reviewableCount += 1;
      if (item.status === 'succeeded' && item.reviewStatus !== 'pending') {
        currentGroup.listenedCount += 1;
      }

      if (!currentGroup.questionText && item.targetType === 'question_content') {
        currentGroup.questionText = item.sourceTextSnapshot || '';
      }
      if (!currentGroup.questionText) {
        currentGroup.questionText = item.sourceTextSnapshot || '';
      }

      groups.set(questionId, currentGroup);
    });

    return Array.from(groups.values());
  }, [items, job?.mode]);

  const visibleItemCount = questionGroups.reduce(
    (total, group) => total + group.totalCount,
    0,
  );
  const hiddenSkippedItemCount = job?.mode === 'missing_only'
    ? items.filter((item) => item.status === 'skipped').length
    : 0;
  const listenedApprovalItemCount = items.filter((item) => (
    item.status === 'succeeded' && item.reviewStatus !== 'pending'
  )).length;

  const renderVoiceDetailPanel = (group: QuestionBulkVoiceQuestionGroup) => (
    <div className="bulk-voice-modal__detail-panel">
      {group.items.map((item) => {
        const isReviewDisabled = item.status !== 'succeeded';
        const isListened = item.reviewStatus !== 'pending';

        return (
          <div className="bulk-voice-modal__detail-item" key={item.id}>
            <div className="bulk-voice-modal__detail-main">
              <Space wrap size={6}>
                <Tag color={item.targetType === 'answer_option' ? 'blue' : 'purple'}>
                  {item.targetType === 'answer_option' ? 'Đáp án' : 'Câu hỏi'}
                </Tag>
                <Tag className="bulk-voice-modal__language-tag">
                  {item.language.toUpperCase()}
                </Tag>
                <Tag color={ITEM_STATUS_COLOR[item.status]}>
                  {ITEM_STATUS_LABEL[item.status] || item.status}
                </Tag>
              </Space>

              <Text className="bulk-voice-modal__detail-text">
                {item.sourceTextSnapshot || '-'}
              </Text>

              {item.audioUrl ? (
                <audio controls src={item.audioUrl} className="bulk-voice-modal__audio" />
              ) : (
                <Text className="bulk-voice-modal__audio-key" type="secondary">
                  {item.audioKey || '-'}
                </Text>
              )}

              {item.errorSummary ? (
                <Text type="danger">
                  {item.errorSummary}
                </Text>
              ) : null}
            </div>

            <div className="bulk-voice-modal__detail-actions">
              <Tag color={isListened ? 'success' : 'default'}>
                {isListened ? 'Đã nghe' : 'Chưa nghe'}
              </Tag>
              <Button
                size="small"
                disabled={isReviewDisabled || isListened}
                loading={updatingReviewItemId === item.id}
                onClick={() => handleUpdateReview(item, 'listened')}
              >
                Đánh dấu đã nghe
              </Button>
              <Button
                icon={<ReloadOutlined spin={retryingItemId === item.id} />}
                size="small"
                disabled={isJobRunning || item.status === 'pending' || item.status === 'processing'}
                loading={retryingItemId === item.id}
                onClick={() => handleRetryItem(item)}
              >
                Tạo lại
              </Button>
              {item.reviewedBy ? (
                <Text type="secondary">
                  {item.reviewedBy}
                </Text>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );

  const questionColumns: ColumnsType<QuestionBulkVoiceQuestionGroup> = [
    {
      title: '#',
      width: 56,
      align: 'center',
      render: (_value, _record, index) => index + 1,
    },
    {
      title: 'Câu hỏi',
      dataIndex: 'questionText',
      className: 'bulk-voice-modal__question-cell',
      width: 460,
      render: (value: string, group) => (
        <Space className="bulk-voice-modal__question-summary" direction="vertical" size={4}>
          <Text className="bulk-voice-modal__question-text" strong ellipsis={{ tooltip: value }}>
            {value || group.questionId}
          </Text>
          <Text type="secondary">
            {group.totalCount} audio item · {group.items.length} bản ghi chi tiết
          </Text>
        </Space>
      ),
    },
    {
      title: 'Kết quả',
      width: 180,
      render: (_, group) => (
        <Space wrap size={4}>
          <Tag color="success">{group.succeededCount} tạo xong</Tag>
          <Tag color="warning">{group.skippedCount} bỏ qua</Tag>
          {group.failedCount > 0 ? <Tag color="error">{group.failedCount} lỗi</Tag> : null}
        </Space>
      ),
    },
    {
      title: 'Trạng thái',
      width: 130,
      render: (_, group) => {
        if (group.failedCount > 0) return <Tag color="error">Có lỗi</Tag>;
        if (group.processingCount > 0) return <Tag color="processing">Đang tạo</Tag>;
        if (group.pendingCount > 0) return <Tag color="default">Đang chờ</Tag>;
        return <Tag color="success">Đã xử lý</Tag>;
      },
    },
  ];

  questionColumns.push({
    title: 'Nghe lại',
    width: 150,
    render: (_, group) => {
      const isListened = group.reviewableCount > 0 && group.listenedCount >= group.reviewableCount;
      return (
        <Space direction="vertical" size={6}>
          <Tag color={isListened ? 'success' : 'default'}>
            {group.listenedCount}/{group.reviewableCount} đã nghe
          </Tag>
          <Button
            size="small"
            type={isListened ? 'default' : 'primary'}
            disabled={isListened || group.reviewableCount === 0}
            loading={updatingReviewItemId === group.questionId}
            onClick={() => handleMarkQuestionListened(group)}
          >
            Đã nghe câu này
          </Button>
        </Space>
      );
    },
  });

  return (
    <Modal
      centered
      className="bulk-voice-modal"
      destroyOnClose
      footer={null}
      open={open}
      style={{ top: 24 }}
      title="Tạo voice hàng loạt"
      width="min(1120px, calc(100vw - 80px))"
      onCancel={handleCloseModal}
    >
      <div className="bulk-voice-modal__content">
        <Alert
          className="bulk-voice-modal__alert"
          showIcon
          type="info"
          message="BE sẽ tạo voice nền, lưu audio lên S3 và cập nhật audio key vào câu hỏi. Màn hình này chỉ dùng để tạo job, theo dõi tiến trình và lưu trạng thái kiểm tra của admin."
        />

        <div className="bulk-voice-modal__history">
          <Text strong>Mở lại job đã tạo</Text>
          <Select
            allowClear
            loading={isLoadingJobs}
            placeholder="Chọn job kiểm tra voice"
            value={job?.id}
            onChange={handleOpenExistingJob}
            options={recentJobs.map((recentJob) => ({
              value: recentJob.id,
              label: `Chuyên đề ${recentJob.topicNumber} · ${JOB_STATUS_LABEL[recentJob.status] || recentJob.status} · ${new Date(String(recentJob.createdAt || '')).toLocaleString('vi-VN')}`,
            }))}
          />
          <Button loading={isLoadingJobs} onClick={loadRecentJobs}>
            Làm mới job
          </Button>
        </div>

        <Form className="bulk-voice-modal__form" form={form} layout="vertical">
          <div className="bulk-voice-modal__config-grid">
            <Form.Item
              className="bulk-voice-modal__field"
              label="Chuyên đề"
              name="topicNumber"
              rules={[{ required: true, message: 'Vui lòng chọn chuyên đề.' }]}
            >
              <Select
                options={QUESTION_TOPICS.map((topic) => ({
                  label: topic.label,
                  value: topic.value,
                }))}
              />
            </Form.Item>


            <Form.Item label="Chế độ" name="mode">
              <Radio.Group
                buttonStyle="solid"
                optionType="button"
                options={MODE_OPTIONS}
              />
            </Form.Item>

            <Form.Item label="Tốc độ đọc" name="speedRate">
              <InputNumber min={0.5} max={2} step={0.05} />
            </Form.Item>

            <Form.Item className="bulk-voice-modal__submit">
              <Button block type="primary" loading={isCreating} onClick={handleCreateJob}>
              Bắt đầu tạo
              </Button>
            </Form.Item>
          </div>

          <div className="bulk-voice-modal__choice-grid">
          <Form.Item
            className="bulk-voice-modal__choice-section"
            label="Ngôn ngữ"
            name="languages"
            rules={[{ required: true, message: 'Vui lòng chọn ít nhất một ngôn ngữ.' }]}
          >
            <Checkbox.Group className="bulk-voice-modal__checkbox-group" options={DEFAULT_LANGUAGE_OPTIONS} />
          </Form.Item>

          <Form.Item
            className="bulk-voice-modal__choice-section"
            label="Nội dung cần tạo"
            name="targetTypes"
            rules={[{ required: true, message: 'Vui lòng chọn ít nhất một loại nội dung.' }]}
          >
            <Checkbox.Group className="bulk-voice-modal__checkbox-group" options={TARGET_TYPE_OPTIONS} />
          </Form.Item>
          </div>
        </Form>

        {job ? (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Space wrap>
              <Tag color={ITEM_STATUS_COLOR[job.status] || 'default'}>{JOB_STATUS_LABEL[job.status] || job.status}</Tag>
              <Text>Chuyên đề {job.topicNumber}</Text>
              <Text>Câu hỏi cần tạo: {questionGroups.length}</Text>
              <Text>Voice cần tạo: {visibleItemCount}</Text>
              <Text>Thành công: {job.succeededCount}</Text>
              <Text>Lỗi: {job.failedCount}</Text>
              {job.mode === 'regenerate' || hiddenSkippedItemCount > 0 ? (
                <Text>Bỏ qua: {hiddenSkippedItemCount || job.skippedCount}</Text>
              ) : null}
            </Space>

            {job.errorSummary ? (
              <Alert type="warning" showIcon message={job.errorSummary} />
            ) : null}

            <Space wrap>
              <Button
                disabled={!job.failedCount || isJobRunning}
                loading={isMutatingJob}
                onClick={handleRetryFailed}
              >
                Tạo lại lỗi
              </Button>
              <Button
                danger
                disabled={!isJobRunning}
                loading={isMutatingJob}
                onClick={handleCancelJob}
              >
                Hủy job
              </Button>
              <Button onClick={() => refreshJob(job.id)}>
                Làm mới
              </Button>
              <Button
                type="primary"
                disabled={isJobRunning || listenedApprovalItemCount === 0}
                loading={isSubmittingApproval}
                onClick={handleSubmitApproval}
              >
                Gửi duyệt production ({listenedApprovalItemCount})
              </Button>
            </Space>

            <Table
              className="bulk-voice-modal__question-table"
              bordered={false}
              columns={questionColumns}
              dataSource={questionGroups}
              expandable={{
                expandedRowRender: renderVoiceDetailPanel,
                expandIcon: ({ expanded, onExpand, record }) => (
                  <Button
                    aria-label={expanded ? 'Ẩn chi tiết voice' : 'Xem chi tiết voice'}
                    className={[
                      'bulk-voice-modal__expand-button',
                      expanded ? 'bulk-voice-modal__expand-button--expanded' : '',
                    ].filter(Boolean).join(' ')}
                    icon={expanded ? <MinusOutlined /> : <PlusOutlined />}
                    shape="circle"
                    size="small"
                    onClick={(event) => onExpand(record, event)}
                  />
                ),
                rowExpandable: (group) => group.items.length > 0,
              }}
              loading={isLoadingItems}
              pagination={{
                defaultPageSize: 10,
                showTotal: (total) => `${total} câu hỏi`,
                showSizeChanger: true,
              }}
              rowKey="questionId"
              scroll={{ x: 980, y: 420 }}
              size="middle"
              tableLayout="fixed"
            />
          </Space>
        ) : null}

        <Input.TextArea
          readOnly
          value={job?.id ? `Mã job: ${job.id}` : 'Tạo job để xem tiến trình và kiểm tra các file voice đã tạo.'}
        />
      </div>
    </Modal>
  );
};

export default QuestionBulkVoiceModal;
