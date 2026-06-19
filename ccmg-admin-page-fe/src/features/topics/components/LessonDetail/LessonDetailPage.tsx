import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Image, Space, Spin, Tag, Typography } from 'antd';
import { ArrowLeftOutlined, EditOutlined, FileTextOutlined } from '@ant-design/icons';

import topicApi from '../../../../services/topicApi';
import type { Lesson } from '../../types';
import './LessonDetailPage.css';

const LessonDetailPage = () => {
  const { topicId = '', lessonId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const courseId = searchParams.get('courseId') || '';
  const navigate = useNavigate();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!courseId || !topicId || !lessonId) return;

    const fetchLesson = async () => {
      setIsLoading(true);
      try {
        const data = await topicApi.getLesson(courseId, topicId, lessonId);
        setLesson(data);
      } catch (error) {
        console.error(error);
        setLesson(null);
      } finally {
        setIsLoading(false);
      }
    };

    fetchLesson();
  }, [courseId, lessonId, topicId]);

  if (!courseId) {
    return <Alert type="error" message="Thiếu thông tin khóa học." className="lesson-detail-alert" />;
  }

  if (isLoading) {
    return (
      <div className="lesson-detail-loading">
        <Spin size="large" />
      </div>
    );
  }

  if (!lesson) {
    return <Alert type="warning" message="Không tìm thấy bài học." className="lesson-detail-alert" />;
  }

  return (
    <div className="lesson-detail-page">
      <Card className="lesson-detail-header" bordered={false}>
        <Space direction="vertical" size={16} className="lesson-detail-header-content">
          <Button 
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate(`/topics/${topicId}/lessons?courseId=${courseId}`)}
          >
            Quay lại danh sách
          </Button>

          <div className="lesson-title-section">
            <div>
              <Typography.Title level={2}>{lesson.lessonName}</Typography.Title>
              <Tag color="blue">Thứ tự hiển thị: {lesson.order || 0}</Tag>
            </div>
            <Button 
              type="primary" 
              icon={<EditOutlined />}
              onClick={() => navigate(`/topics/${topicId}/lessons/${lessonId}/edit?courseId=${courseId}`)}
            >
              Chỉnh sửa
            </Button>
          </div>
        </Space>
      </Card>

      <Card className="lesson-info-card" bordered={false}>
        <Space align="start" size={18} className="lesson-info-layout">
          {lesson.imageUrl && (
            <Image
              src={lesson.imageUrl}
              alt={lesson.lessonName}
              width={220}
              className="lesson-thumbnail"
            />
          )}
          <div>
            <Typography.Title level={4}>Mô tả ngắn</Typography.Title>
            <Typography.Paragraph>
              {lesson.description || 'Chưa có mô tả cho bài học này.'}
            </Typography.Paragraph>
          </div>
        </Space>
      </Card>

      <Card
        className="lesson-content-container"
        bordered={false}
        title={
          <Space>
            <FileTextOutlined />
            Nội dung chi tiết
          </Space>
        }
      >
        <div className="markdown-body quill-content">
          {lesson.content ? (
            <div dangerouslySetInnerHTML={{ __html: lesson.content }} />
          ) : (
            <Typography.Text type="secondary">
              Bài học này chưa có nội dung chi tiết.
            </Typography.Text>
          )}
        </div>
      </Card>
    </div>
  );
};

export default LessonDetailPage;
