// Form tạo/chỉnh sửa bài học - hỗ trợ markdown content
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { toast } from 'react-toastify';
import { FaArrowLeft, FaSave, FaPen, FaImage, FaListOl } from 'react-icons/fa';
import RichTextEditor from '../../../../components/common/RichTextEditor';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import topicApi from '../../../../services/topicApi';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import './LessonFormPage.css';

const LessonFormPage = () => {
    const { topicId, lessonId } = useParams();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const courseId = searchParams.get('courseId');
    const isEditMode = !!lessonId;
    const { invalidate } = useAppRefresh();

    const { register, handleSubmit, setValue, watch, formState: { errors } } = useForm({ mode: 'onChange' });
    const [isLoading, setIsLoading] = useState(false);
    const [existingLessons, setExistingLessons] = useState([]);

    // Theo dõi giá trị nội dung content 
    const editorContent = watch('content', '');

    // Load danh sách bài học để validate trùng tên/thứ tự
    useEffect(() => {
        if (courseId && topicId) {
            fetchExistingLessons();
        }
    }, [courseId, topicId]);

    // Load dữ liệu bài học khi chỉnh sửa
    useEffect(() => {
        if (isEditMode && courseId) {
            fetchLessonData();
        }
    }, [isEditMode, courseId, lessonId]);

    const fetchExistingLessons = async () => {
        try {
            const lessons = await topicApi.getLessons(courseId, topicId);
            setExistingLessons(lessons.map(l => ({ id: l.id, order: l.order, lessonName: l.lessonName })));

            // Tự động set order cho bài học mới
            if (!isEditMode) {
                if (lessons && lessons.length > 0) {
                    const maxOrder = Math.max(...lessons.map(l => l.order || 0));
                    setValue('order', maxOrder + 1);
                } else {
                    setValue('order', 1);
                }
            }
        } catch (error) {
            console.error('Failed to fetch existing lessons for validation:', error);
        }
    };

    const fetchLessonData = async () => {
        try {
            const data = await topicApi.getLesson(courseId, topicId, lessonId);
            setValue('lessonName', data.lessonName);
            setValue('description', data.description);
            setValue('content', data.content);
            setValue('imageUrl', data.imageUrl);
            setValue('order', data.order);
        } catch (error) {
            console.error(error);
            toast.error('Không thể tải thông tin bài học.');
        }
    };



    // Submit form
    const onSubmit = async (data) => {
        setIsLoading(true);
        try {
            const payload = {
                ...data,
                order: data.order ? parseInt(data.order) : 0
            };

            if (isEditMode) {
                await topicApi.updateLesson(courseId, topicId, lessonId, payload);
                toast.success('Cập nhật bài học thành công!');
            } else {
                await topicApi.createLesson(courseId, topicId, payload);
                toast.success('Tạo bài học thành công!');
            }
            invalidate([QUERY_KEYS.LESSONS, courseId, topicId]);
            navigate(`/topics/${topicId}/lessons?courseId=${courseId}`);
        } catch (error) {
            console.error(error);
            toast.error(error.message || 'Có lỗi xảy ra.');
        } finally {
            setIsLoading(false);
        }
    };

    if (!courseId) {
        return <div className="alert alert-danger m-4">Thiếu thông tin khóa học. Vui lòng quay lại.</div>;
    }

    return (
        <div className="lesson-form-page">
            {/* Header */}
            <div className="form-header">
                <div className="container-fluid px-3 px-lg-5">
                    <Link to={`/topics/${topicId}/lessons?courseId=${courseId}`} className="back-link">
                        <FaArrowLeft /> Quay lại danh sách
                    </Link>
                    <h1>{isEditMode ? 'Cập nhật Bài học' : 'Thêm Bài học Mới'}</h1>
                    <p>{isEditMode ? 'Chỉnh sửa thông tin bài học hiện có' : 'Nhập thông tin để tạo bài học mới cho chủ đề này'}</p>
                </div>
            </div>

            <div className="container-fluid px-3 px-lg-5">
                <div className="form-card">
                    <form onSubmit={handleSubmit(onSubmit)}>
                        <div className="row g-4">
                            {/* Cột chính - thông tin bài học */}
                            <div className="col-lg-8">
                                <div className="section-title">
                                    <FaPen className="text-primary" /> Thông tin chính
                                </div>

                                {/* Tên bài học */}
                                <div className="mb-4">
                                    <label className="form-label">Tên Bài học <span className="text-danger">*</span></label>
                                    <input
                                        type="text"
                                        className={`form-control ${errors.lessonName ? 'is-invalid' : ''}`}
                                        placeholder="Nhập tên bài học..."
                                        {...register('lessonName', {
                                            required: 'Tên bài học là bắt buộc',
                                            validate: (value) => {
                                                const duplicate = existingLessons.find(l => (l.lessonName || '').toLowerCase() === value.trim().toLowerCase() && l.id !== lessonId);
                                                if (duplicate) return 'Tên bài học đã tồn tại trong chủ đề này.';
                                                return true;
                                            }
                                        })}
                                    />
                                    {errors.lessonName && <div className="invalid-feedback">{errors.lessonName.message}</div>}
                                </div>

                                {/* Mô tả */}
                                <div className="mb-4">
                                    <label className="form-label">Mô tả ngắn <span className="text-danger">*</span></label>
                                    <textarea
                                        className={`form-control ${errors.description ? 'is-invalid' : ''}`}
                                        rows="3"
                                        placeholder="Mô tả ngắn gọn về nội dung bài học..."
                                        {...register('description', { required: 'Mô tả là bắt buộc' })}
                                    ></textarea>
                                    {errors.description && <div className="invalid-feedback">{errors.description.message}</div>}
                                </div>


                            </div>

                            {/* Cột phụ - cấu hình */}
                            <div className="col-lg-4">
                                <div className="section-title">
                                    <FaListOl className="text-secondary" /> Cấu hình & Media
                                </div>

                                <div className="bg-light p-4 rounded-4 mb-4">
                                    {/* Thứ tự */}
                                    <div className="mb-4">
                                        <label className="form-label">Thứ tự hiển thị</label>
                                        <input
                                            type="number"
                                            className={`form-control ${errors.order ? 'is-invalid' : ''}`}
                                            {...register('order', {
                                                validate: (value) => {
                                                    const newOrder = parseInt(value);
                                                    const duplicate = existingLessons.find(l => l.order === newOrder && l.id !== lessonId);
                                                    if (duplicate) return 'Thứ tự này đã được sử dụng bởi bài học khác.';
                                                    return true;
                                                }
                                            })}
                                            readOnly={!isEditMode}
                                            style={!isEditMode ? { backgroundColor: '#e9ecef', cursor: 'not-allowed' } : {}}
                                        />
                                        {errors.order && <div className="invalid-feedback">{errors.order.message}</div>}
                                        <div className="form-text">
                                            {isEditMode
                                                ? 'Nhập số thứ tự (tránh trùng lặp).'
                                                : 'Mặc định là số lớn nhất tiếp theo (Tự động).'}
                                        </div>
                                    </div>

                                    {/* URL hình ảnh */}
                                    <div className="mb-3">
                                        <label className="form-label">URL Hình ảnh <span className="text-danger">*</span></label>
                                        <div className="input-group">
                                            <span className={`input-group-text bg-white border-end-0 ${errors.imageUrl ? 'border-danger' : ''}`}>
                                                <FaImage className={errors.imageUrl ? 'text-danger' : 'text-muted'} />
                                            </span>
                                            <input
                                                type="url"
                                                className={`form-control border-start-0 ps-0 ${errors.imageUrl ? 'is-invalid' : ''}`}
                                                placeholder="https://example.com/image.jpg"
                                                {...register('imageUrl', {
                                                    required: 'URL hình ảnh là bắt buộc',
                                                    pattern: {
                                                        value: /^(http|https):\/\/[^ "]+$/,
                                                        message: 'Đường dẫn ảnh không hợp lệ'
                                                    }
                                                })}
                                            />
                                        </div>
                                        {errors.imageUrl && <div className="text-danger mt-1 small">{errors.imageUrl.message}</div>}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Hàng 2: Nội dung chi tiết full width */}
                        <div className="row mt-4">
                            <div className="col-12">
                                <div className="section-title">
                                    <FaPen className="text-primary" /> Soạn thảo nội dung
                                </div>

                                <div className="mb-3">
                                    <div className="d-flex justify-content-between align-items-center mb-2">
                                        <label className="form-label mb-0">Nội dung chi tiết <span className="text-danger">*</span></label>
                                        <span className="badge bg-light text-primary border">Rich Text Editor</span>
                                    </div>

                                    <div className={`editor-container ${errors.content ? 'border border-danger rounded' : ''}`}>
                                        <RichTextEditor
                                            value={editorContent}
                                            onChange={(val) => setValue('content', val, { shouldValidate: true, shouldDirty: true })}
                                            placeholder="Viết nội dung bài học tại đây (Hỗ trợ chèn ảnh, bảng...)"
                                            height={600}
                                        />
                                    </div>

                                    {/* Input ẩn để react-hook-form có thể validate */}
                                    <input
                                        type="hidden"
                                        {...register('content', { required: 'Nội dung bài học là bắt buộc' })}
                                    />
                                    {errors.content && <div className="text-danger small mt-1">{errors.content.message}</div>}
                                </div>
                            </div>
                        </div>

                        {/* Footer buttons */}
                        <div className="d-flex justify-content-end gap-3 mt-5 pt-4 border-top">
                            <button type="button" className="btn-cancel" onClick={() => navigate(-1)}>Hủy bỏ</button>
                            <button type="submit" className="btn-submit" disabled={isLoading}>
                                <FaSave />
                                {isLoading ? 'Đang lưu...' : (isEditMode ? 'Lưu thay đổi' : 'Tạo bài học')}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default LessonFormPage;
