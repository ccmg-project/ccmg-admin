import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Alert, Button, Card, Form, Input, InputNumber, Space, Typography } from 'antd';
import {
  ArrowLeftOutlined,
  FileImageOutlined,
  OrderedListOutlined,
  SaveOutlined,
} from '@ant-design/icons';
import { toast } from 'react-toastify';

import RichTextEditor from '../../../../components/common/RichTextEditor';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import topicApi from '../../../../services/topicApi';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import type { Lesson, LessonFormValues } from '../../types';
import './LessonFormPage.css';

const EMPTY_VALUES: LessonFormValues = {
  lessonName: '',
  description: '',
  content: '',
  imageUrl: '',
  order: 1,
};

const LessonFormPage = () => {
  const { topicId = '', lessonId = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const courseId = searchParams.get('courseId') || '';
  const isEditMode = Boolean(lessonId);
  const { invalidate } = useAppRefresh();
  const [form] = Form.useForm<LessonFormValues>();
  const [isLoading, setIsLoading] = useState(false);
  const [existingLessons, setExistingLessons] = useState<Lesson[]>([]);
  const editorContent = Form.useWatch('content', form) || '';

  useEffect(() => {
    if (!courseId || !topicId) return;

    const fetchExistingLessons = async () => {
      try {
        const lessons = await topicApi.getLessons(courseId, topicId);
        setExistingLessons(lessons.map((lesson) => ({
          id: lesson.id,
          order: lesson.order,
          lessonName: lesson.lessonName,
        })));

        // Bài học mới lấy thứ tự kế tiếp để tránh người dùng phải nhập thủ công.
        if (!isEditMode) {
          const maxOrder = lessons.length > 0
            ? Math.max(...lessons.map((lesson) => lesson.order || 0))
            : 0;
          form.setFieldValue('order', maxOrder + 1);
        }
      } catch (error) {
        console.error('Failed to fetch existing lessons for validation:', error);
      }
    };

    fetchExistingLessons();
  }, [courseId, form, isEditMode, topicId]);

  useEffect(() => {
    if (!isEditMode || !courseId || !topicId || !lessonId) {
      form.setFieldsValue(EMPTY_VALUES);
      return;
    }

    const fetchLessonData = async () => {
      try {
        const data = await topicApi.getLesson(courseId, topicId, lessonId);
        form.setFieldsValue({
          lessonName: data.lessonName,
          description: data.description || '',
          content: data.content || '',
          imageUrl: data.imageUrl || '',
          order: data.order || 0,
        });
      } catch (error) {
        console.error(error);
        toast.error('Không thể tải thông tin bài học.');
      }
    };

    fetchLessonData();
  }, [courseId, form, isEditMode, lessonId, topicId]);

  const validateLessonName = (_: unknown, value?: string) => {
    const normalizedValue = (value || '').trim().toLowerCase();
    const duplicate = existingLessons.find(
      (lesson) =>
        (lesson.lessonName || '').trim().toLowerCase() === normalizedValue &&
        lesson.id !== lessonId,
    );

    return duplicate
      ? Promise.reject(new Error('Tên bài học đã tồn tại trong chủ đề này.'))
      : Promise.resolve();
  };

  const validateOrder = (_: unknown, value?: number | null) => {
    const order = Number(value || 0);
    const duplicate = existingLessons.find(
      (lesson) => Number(lesson.order || 0) === order && lesson.id !== lessonId,
    );

    return duplicate
      ? Promise.reject(new Error('Thứ tự này đã được sử dụng bởi bài học khác.'))
      : Promise.resolve();
  };

  const onSubmit = async (values: LessonFormValues) => {
    setIsLoading(true);
    try {
      const payload: LessonFormValues = {
        ...values,
        order: values.order ? Number(values.order) : 0,
      };

      if (isEditMode) {
        await topicApi.updateLesson(courseId, topicId, lessonId, payload);
        toast.success('Cập nhật bài học thành công.');
      } else {
        await topicApi.createLesson(courseId, topicId, payload);
        toast.success('Tạo bài học thành công.');
      }

      invalidate([QUERY_KEYS.LESSONS, courseId, topicId]);
      navigate(`/topics/${topicId}/lessons?courseId=${courseId}`);
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Có lỗi xảy ra.');
    } finally {
      setIsLoading(false);
    }
  };

  if (!courseId) {
    return <Alert type="error" message="Thiếu thông tin khóa học. Vui lòng quay lại." />;
  }

  return (
    <div className="lesson-form-page">
      <Card className="lesson-form-header" bordered={false}>
        <Space direction="vertical" size={12}>
          <Button 
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate(`/topics/${topicId}/lessons?courseId=${courseId}`)}
          >
            Quay lại danh sách
          </Button>
          <Typography.Title level={2}>
            {isEditMode ? 'Cập nhật Bài học' : 'Thêm Bài học Mới'}
          </Typography.Title>
          <Typography.Text type="secondary">
            {isEditMode
              ? 'Chỉnh sửa thông tin bài học hiện có'
              : 'Nhập thông tin để tạo bài học mới cho chủ đề này'}
          </Typography.Text>
        </Space>
      </Card>

      <Card className="lesson-form-card" bordered={false}>
        <Form
          form={form}
          layout="vertical"
          initialValues={EMPTY_VALUES}
          onFinish={onSubmit}
          className="lesson-form"
        >
          <div className="lesson-form-grid">
            <Card title="Thông tin chính" bordered={false} className="lesson-form-section">
              <Form.Item
                label="Tên Bài học"
                name="lessonName"
                rules={[
                  { required: true, message: 'Tên bài học là bắt buộc' },
                  { validator: validateLessonName },
                ]}
              >
                <Input placeholder="Nhập tên bài học..." maxLength={180} showCount />
              </Form.Item>

              <Form.Item
                label="Mô tả ngắn"
                name="description"
                rules={[{ required: true, message: 'Mô tả là bắt buộc' }]}
              >
                <Input.TextArea rows={4} placeholder="Mô tả ngắn gọn về nội dung bài học..." maxLength={600} showCount />
              </Form.Item>
            </Card>

            <Card
              title={
                <Space>
                  <OrderedListOutlined />
                  Cấu hình & Media
                </Space>
              }
              bordered={false}
              className="lesson-form-section"
            >
              <Form.Item
                label="Thứ tự hiển thị"
                name="order"
                rules={[{ validator: validateOrder }]}
                extra={isEditMode ? 'Nhập số thứ tự, tránh trùng lặp.' : 'Tự động lấy số lớn nhất tiếp theo.'}
              >
                <InputNumber min={1} className="lesson-order-input" readOnly={!isEditMode} />
              </Form.Item>

              <Form.Item
                label="URL Hình ảnh"
                name="imageUrl"
                rules={[
                  { required: true, message: 'URL hình ảnh là bắt buộc' },
                  { type: 'url', message: 'Đường dẫn ảnh không hợp lệ' },
                ]}
              >
                <Input prefix={<FileImageOutlined />} placeholder="https://example.com/image.jpg" />
              </Form.Item>
            </Card>
          </div>

          <Card title="Soạn thảo nội dung" bordered={false} className="lesson-form-section">
            <Form.Item
              label="Nội dung chi tiết"
              name="content"
              rules={[{ required: true, message: 'Nội dung bài học là bắt buộc' }]}
            >
              <RichTextEditor
                value={editorContent}
                onChange={(value: string) => form.setFieldValue('content', value)}
                placeholder="Viết nội dung bài học tại đây (hỗ trợ chèn ảnh, bảng...)"
                height={600}
              />
            </Form.Item>
          </Card>

          <div className="lesson-form-footer">
            <Button onClick={() => navigate(-1)}>Hủy bỏ</Button>
            <Button type="primary" htmlType="submit" loading={isLoading} icon={<SaveOutlined />}>
              {isEditMode ? 'Lưu thay đổi' : 'Tạo bài học'}
            </Button>
          </div>
        </Form>
      </Card>
    </div>
  );
};

export default LessonFormPage;
