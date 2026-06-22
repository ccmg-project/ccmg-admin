import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Input, Select, Space, Flex } from 'antd';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { toast } from 'react-toastify';

import topicApi from '../../../../services/topicApi';
import useSearch from '../../../../hooks/useSearch';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import useClampedPagination from '../../../../hooks/useClampedPagination';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import { normalizeSpaces } from '../../../../utils/stringUtils';
import TopicTable from './TopicTable';
import TopicModal from './TopicModal';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import Pagination from '../../../../components/common/Pagination';
import PageHeader from '../../../../components/common/PageHeader';
import { TOPIC_CATEGORY_OPTIONS } from '../../constants';
import type { Topic, TopicCategory, TopicFormValues } from '../../types';
import './TopicListPage.css';

const ITEMS_PER_PAGE = 8;

const TopicListPage = () => {
  const [selectedCategory, setSelectedCategory] = useState<TopicCategory>('CO_SO');
  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isViewing, setIsViewing] = useState(false);
  const [currentTopic, setCurrentTopic] = useState<Topic | null>(null);
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    topic: Topic | null;
  }>({ isOpen: false, topic: null });
  const [isDeleting, setIsDeleting] = useState(false);

  const { refresh, invalidate } = useAppRefresh();
  const queryClient = useQueryClient();
  const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
  const navigate = useNavigate();
  const courseId = selectedCategory;

  useEffect(() => {
    setSearchTerm('');
  }, [selectedCategory, setSearchTerm]);

  const { data: topics = [], isLoading, isRefetching, isError } = useQuery({
    queryKey: [QUERY_KEYS.TOPICS, courseId],
    queryFn: () => topicApi.getTopics(courseId),
  });

  useEffect(() => {
    if (isError) {
      toast.error('Không thể tải danh sách chủ đề.');
    }
  }, [isError]);

  const filteredTopics = useMemo(() => {
    if (!debouncedSearchTerm) return topics;

    const lowerSearch = normalizeSpaces(debouncedSearchTerm).toLowerCase();
    return topics.filter(
      (topic: Topic) =>
        normalizeSpaces(topic.topicName || '').toLowerCase().includes(lowerSearch) ||
        normalizeSpaces(topic.description || '').toLowerCase().includes(lowerSearch),
    );
  }, [debouncedSearchTerm, topics]);

  const {
    currentPage,
    setCurrentPage,
    paginatedItems: paginatedTopics,
  } = useClampedPagination(filteredTopics, {
    pageSize: ITEMS_PER_PAGE,
    resetKey: `${selectedCategory}|${debouncedSearchTerm}`,
  });

  const handleRefresh = () => refresh([QUERY_KEYS.TOPICS, courseId]);

  const handleOpenModal = (topic: Topic | null = null) => {
    setIsViewing(false);
    setIsEditing(Boolean(topic));
    setCurrentTopic(topic);
    setShowModal(true);
  };

  const handleViewModal = (topic: Topic) => {
    setIsViewing(true);
    setIsEditing(false);
    setCurrentTopic(topic);
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setIsViewing(false);
    setIsEditing(false);
    setCurrentTopic(null);
  };

  const handleSubmit = async (formData: TopicFormValues & Partial<Topic>) => {
    try {
      if (isEditing) {
        const editedTopicId = formData.id || currentTopic?.id;
        if (!editedTopicId) return;

        const updatedTopic = await topicApi.updateTopic(courseId, editedTopicId, formData);
        toast.success('Cập nhật chủ đề thành công.');

        const mergedTopic: Topic = {
          ...updatedTopic,
          id: updatedTopic?.id || editedTopicId,
          topicName: updatedTopic?.topicName ?? formData.topicName,
          description: updatedTopic?.description ?? formData.description,
          category: updatedTopic?.category ?? courseId,
        };

        // Đồng bộ cache detail/list để màn lesson nhận tên chủ đề mới mà không cần reload.
        queryClient.setQueryData([QUERY_KEYS.TOPIC_DETAIL, courseId, editedTopicId], mergedTopic);
        queryClient.setQueryData<Topic[]>([QUERY_KEYS.TOPICS, courseId], (oldTopics = []) =>
          Array.isArray(oldTopics)
            ? oldTopics.map((topic) => (topic.id === editedTopicId ? { ...topic, ...mergedTopic } : topic))
            : oldTopics,
        );
        invalidate([QUERY_KEYS.TOPIC_DETAIL, courseId, editedTopicId]);
      } else {
        await topicApi.createTopic(courseId, formData);
        toast.success('Tạo chủ đề thành công.');
      }

      invalidate([QUERY_KEYS.TOPICS, courseId]);
      handleCloseModal();
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Có lỗi xảy ra.');
    }
  };

  const handleDelete = (topicId: string) => {
    const topic = topics.find((item: Topic) => item.id === topicId);
    if (topic) {
      setDeleteModal({ isOpen: true, topic });
    }
  };

  const onConfirmDelete = async () => {
    const { topic } = deleteModal;
    if (!topic) return;

    setIsDeleting(true);
    try {
      await topicApi.deleteTopic(courseId, topic.id);
      toast.success('Xóa chủ đề thành công.');
      invalidate([QUERY_KEYS.TOPICS, courseId]);
      setDeleteModal({ isOpen: false, topic: null });
    } catch (error) {
      console.error(error);
      toast.error('Không thể xóa chủ đề.');
      setDeleteModal({ isOpen: false, topic: null });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="topic-list-page">
      <PageHeader
        className="topic-header"
        infoClassName="topic-header-info"
        title="Quản Lý Chủ Đề"
        description="Danh sách các chủ đề và bài học trong hệ thống"
      />

      <Card className="topic-toolbar" bordered={false}>
        <Flex gap="middle" wrap="wrap" justify="space-between" align="center" className="topic-toolbar-content">
          <Space wrap size={12}>
            <Select
              value={selectedCategory}
              onChange={(value) => setSelectedCategory(value as TopicCategory)}
              options={TOPIC_CATEGORY_OPTIONS.map((item) => ({
                label: (
                  <Space>
                    <item.icon />
                    {item.label}
                  </Space>
                ),
                value: item.value,
              }))}
              style={{ minWidth: 160 }}
            />
            <Input.Search
              allowClear
              value={searchTerm}
              className="topic-search-box"
              placeholder="Tìm kiếm chủ đề..."
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </Space>
          <Space wrap size={12}>
            <Button
              icon={<ReloadOutlined spin={isRefetching} />}
              onClick={handleRefresh}
              disabled={isRefetching}
            >
              Làm mới
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => handleOpenModal()}>
              Thêm Chủ Đề Mới
            </Button>
          </Space>
        </Flex>
      </Card>

      <Card className="topic-table-card" bordered={false}>
        <TopicTable
          topics={paginatedTopics}
          isLoading={isLoading}
          courseId={courseId}
          onView={handleViewModal}
          onEdit={handleOpenModal}
          onDelete={handleDelete}
        />

        <Pagination
          total={filteredTopics.length}
          page={currentPage}
          limit={ITEMS_PER_PAGE}
          onPageChange={(page) => setCurrentPage(page)}
        />
      </Card>

      <TopicModal
        show={showModal}
        isEditing={isEditing}
        isViewing={isViewing}
        topic={currentTopic}
        category={selectedCategory}
        courseId={courseId}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <ConfirmationModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, topic: null })}
        onConfirm={onConfirmDelete}
        title="Xóa chủ đề"
        message={`Bạn có chắc chắn muốn xóa chủ đề "${deleteModal.topic?.topicName || ''}"? Tất cả bài học bên trong cũng sẽ bị xóa vĩnh viễn.`}
        confirmLabel="Xóa chủ đề"
        isDanger
        isLoading={isDeleting}
      />
    </div>
  );
};

export default TopicListPage;
