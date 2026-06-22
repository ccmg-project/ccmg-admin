import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Empty, Image, Input, Space, Table, Typography, Flex } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  FileImageOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { toast } from 'react-toastify';

import topicApi from '../../../../services/topicApi';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import RowActionButton, { RowActionLink } from '../../../../components/common/RowActionButton';
import useSearch from '../../../../hooks/useSearch';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import { normalizeSpaces } from '../../../../utils/stringUtils';
import type { Lesson, Topic } from '../../types';

const { Title, Text } = Typography;

type DeleteModalState = {
  isOpen: boolean;
  lessonId: string | null;
  lessonName: string;
};

const LessonListPage: React.FC = () => {
  const { topicId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const courseId = searchParams.get('courseId') || '';
  const [deleteModal, setDeleteModal] = useState<DeleteModalState>({
    isOpen: false,
    lessonId: null,
    lessonName: '',
  });
  const [isDeleting, setIsDeleting] = useState(false);
  const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
  const { refresh, invalidate } = useAppRefresh();
  const navigate = useNavigate();

  // Lấy chi tiết chủ đề
  const { data: topicData = {} as Topic } = useQuery({
    queryKey: [QUERY_KEYS.TOPIC_DETAIL, courseId, topicId],
    queryFn: () => topicApi.getTopic(courseId, topicId),
    enabled: Boolean(courseId && topicId),
    refetchOnMount: 'always',
  });

  // Lấy danh sách bài học
  const { data: lessons = [], isLoading, isRefetching, isError } = useQuery({
    queryKey: [QUERY_KEYS.LESSONS, courseId, topicId],
    queryFn: () => topicApi.getLessons(courseId, topicId),
    enabled: Boolean(courseId && topicId),
  });

  useEffect(() => {
    if (isError) {
      toast.error('Không thể tải danh sách bài học.');
    }
  }, [isError]);

  // Bộ lọc tìm kiếm
  const filteredLessons = useMemo(() => {
    if (!debouncedSearchTerm) return lessons;

    const lowerSearch = normalizeSpaces(debouncedSearchTerm).toLowerCase();
    return lessons.filter(
      (lesson: Lesson) =>
        normalizeSpaces(lesson.lessonName || '').toLowerCase().includes(lowerSearch) ||
        normalizeSpaces(lesson.description || '').toLowerCase().includes(lowerSearch),
    );
  }, [debouncedSearchTerm, lessons]);

  // Làm mới danh sách
  const handleRefresh = () => {
    refresh([QUERY_KEYS.LESSONS, courseId, topicId]);
    invalidate([QUERY_KEYS.TOPIC_DETAIL, courseId, topicId]);
  };

  // Xác nhận xóa
  const handleDelete = (lessonId: string) => {
    const lesson = lessons.find((item: Lesson) => item.id === lessonId);
    if (lesson) {
      setDeleteModal({ isOpen: true, lessonId, lessonName: lesson.lessonName });
    }
  };

  const onConfirmDelete = async () => {
    const { lessonId } = deleteModal;
    if (!lessonId) return;

    setIsDeleting(true);
    try {
      await topicApi.deleteLesson(courseId, topicId, lessonId);
      toast.success('Xóa bài học thành công.');
      invalidate([QUERY_KEYS.LESSONS, courseId, topicId]);
      setDeleteModal({ isOpen: false, lessonId: null, lessonName: '' });
    } catch (error) {
      console.error('Lỗi khi xóa bài học:', error);
      toast.error('Không thể xóa bài học.');
      setDeleteModal({ isOpen: false, lessonId: null, lessonName: '' });
    } finally {
      setIsDeleting(false);
    }
  };

  // Cấu hình cột cho AntD Table
  const columns: ColumnsType<Lesson> = [
    {
      title: '#',
      align: 'center',
      width: 72,
      render: (_, __, index) => (
        <div style={{
          background: 'rgba(var(--color-primary-rgb), 0.15)', color: 'var(--color-primary)',
          borderRadius: 8, display: 'inline-flex',
          fontWeight: 600, minWidth: 32, padding: '4px 8px',
          justifyContent: 'center',
        }}>
          {index + 1}
        </div>
      ),
    },
    {
      title: 'Tên Bài học',
      dataIndex: 'lessonName',
      width: '36%',
      render: (_: string, lesson) => (
        <Space size={16}>
          {lesson.imageUrl ? (
            <Image
              src={lesson.imageUrl}
              alt={lesson.lessonName}
              width={64}
              height={64}
              style={{ borderRadius: 12, objectFit: 'cover' }}
              preview={false}
            />
          ) : (
            <div style={{
              width: 64, height: 64, borderRadius: 12,
              background: 'var(--bg-surface-soft)', color: 'var(--text-secondary)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 24, flexShrink: 0
            }}>
              <FileImageOutlined />
            </div>
          )}
          <Text strong style={{ fontSize: 15 }}>{lesson.lessonName}</Text>
        </Space>
      ),
    },
    {
      title: 'Mô tả',
      dataIndex: 'description',
      render: (description?: string) => (
        <Typography.Paragraph
          ellipsis={{ rows: 2, tooltip: description || 'Không có mô tả' }}
          style={{ marginBottom: 0, color: '#595959' }}
        >
          {description || 'Không có mô tả'}
        </Typography.Paragraph>
      ),
    },
    {
      title: 'Thao tác',
      align: 'center',
      width: 180,
      render: (_, lesson) => (
        <Space size="small">
          <RowActionLink
            to={`/topics/${topicId}/lessons/${lesson.id}?courseId=${courseId}`}
            variant="view"
            icon={<EyeOutlined />}
            title="Xem chi tiết"
          />
          <RowActionLink
            to={`/topics/${topicId}/lessons/${lesson.id}/edit?courseId=${courseId}`}
            variant="edit"
            icon={<EditOutlined />}
            title="Chỉnh sửa"
          />
          <RowActionButton
            variant="delete"
            icon={<DeleteOutlined />}
            title="Xóa"
            onClick={() => handleDelete(lesson.id)}
          />
        </Space>
      ),
    },
  ];

  if (!courseId) {
    return (
      <div style={{ padding: 24, textAlign: 'center', color: '#ff4d4f' }}>
        Thiếu CourseID. Vui lòng quay lại danh sách chủ đề.
      </div>
    );
  }

  return (
    <div style={{ padding: 24, maxWidth: 1600, margin: '0 auto' }}>
      {/* Tiêu đề & Nút thao tác */}
      <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <Title level={2} style={{ margin: 0, fontWeight: 700, color: '#1f1f1f' }}>
            {topicData.topicName || 'Đang tải chủ đề...'}
          </Title>
          <Text type="secondary" style={{ fontSize: 16 }}>
            {topicData.description || 'Chưa có mô tả cho chủ đề này'}
          </Text>
        </div>
        <Space wrap size="middle">
          <Button 
            icon={<ArrowLeftOutlined />} 
            size="large" 
            style={{ borderRadius: 8 }}
            onClick={() => navigate('/topics')}
          >
            Quay lại danh sách Chủ đề
          </Button>
        </Space>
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
                placeholder="Tìm kiếm bài học..."
                allowClear
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ width: 320 }}
                size="large"
              />
            </Flex>
            <Space>
              <Button
                icon={<ReloadOutlined />}
                onClick={handleRefresh}
                loading={isRefetching}
                size="large"
                style={{ borderRadius: 8 }}
              >
                Làm mới
              </Button>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                size="large"
                style={{ borderRadius: 8 }}
                onClick={() => navigate(`/topics/${topicId}/lessons/new?courseId=${courseId}`)}
              >
                Thêm Bài học
              </Button>
            </Space>
          </Flex>
        </div>

        {/* Table */}
        <div style={{ padding: 24 }}>
          <Table
            rowKey="id"
            columns={columns}
            dataSource={filteredLessons}
            loading={isLoading}
            pagination={false}
            scroll={{ x: 840 }}
            rowClassName={() => 'hover-row-effect'}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={
                    searchTerm
                      ? 'Không tìm thấy bài học nào phù hợp.'
                      : 'Chưa có bài học nào trong chủ đề này.'
                  }
                />
              ),
            }}
          />
        </div>
      </Card>

      <ConfirmationModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, lessonId: null, lessonName: '' })}
        onConfirm={onConfirmDelete}
        title="Xóa bài học"
        message={`Bạn có chắc chắn muốn xóa bài học "${deleteModal.lessonName}"? Hành động này không thể hoàn tác.`}
        confirmLabel="Xóa bài học"
        isDanger
        isLoading={isDeleting}
      />
    </div>
  );
};

export default LessonListPage;
