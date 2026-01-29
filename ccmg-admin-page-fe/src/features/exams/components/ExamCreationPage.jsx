// Trang tạo/sửa bộ đề - chọn câu hỏi từ ngân hàng
import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { listQuestionsByCategory, listEssayQuestions } from '../../../services/questionApi';
import { createExam, getExamById, updateExam } from '../../../services/examApi';
import {
    FiSearch, FiCheckSquare, FiSquare, FiList, FiClock,
    FiFileText, FiX, FiTrash2, FiShuffle, FiRefreshCw, FiArrowLeft, FiEdit3, FiBook, FiZap
} from 'react-icons/fi';
import EditModeBadge from '../../../components/common/EditModeBadge';
import './ExamCreationPage.css';

const ExamCreationPage = () => {
    const { id: examId } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const isEditMode = Boolean(examId) && location.pathname.includes('/edit');
    const isViewMode = Boolean(examId) && !isEditMode;

    // State chính
    const [questionType, setQuestionType] = useState('multiple-choice');
    const [category, setCategory] = useState('co-so');
    const [name, setName] = useState('');
    const [duration, setDuration] = useState(60);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedQuestions, setSelectedQuestions] = useState([]);

    // Load bộ đề hiện có khi chỉnh sửa
    const { data: existingExam, isLoading: isLoadingExam } = useQuery({
        queryKey: ['exam', examId],
        queryFn: async () => {
            const hintCategory = location.state?.category;
            const hintType = location.state?.type;
            return getExamById(examId, hintCategory, hintType);
        },
        enabled: isEditMode || isViewMode,
        staleTime: 0,
    });

    // Đổ dữ liệu vào form khi load xong
    useEffect(() => {
        if (existingExam) {
            setName(existingExam.name);
            setDuration(existingExam.durationMinutes);
            setCategory(existingExam.category || 'co-so');
            setQuestionType(existingExam.type || 'multiple-choice');

            if (Array.isArray(existingExam.questions)) {
                const mapped = existingExam.questions.map(q => {
                    if (typeof q === 'object') return q;
                    return { id: q, content: 'Đang tải nội dung...' };
                });
                setSelectedQuestions(mapped);
            }
        }
    }, [existingExam]);

    // Lấy danh sách câu hỏi từ ngân hàng
    const { data: questions = [], isLoading: isLoadingPool, refetch } = useQuery({
        queryKey: ['questions', questionType, category],
        queryFn: () => {
            if (questionType === 'essay') {
                return listEssayQuestions(category);
            }
            return listQuestionsByCategory(category);
        },
        staleTime: 5 * 60 * 1000,
    });

    // Hydrate nội dung câu hỏi đã chọn
    useEffect(() => {
        if (questions.length > 0 && selectedQuestions.length > 0) {
            const needsHydration = selectedQuestions.some(sel => sel.content === 'Đang tải nội dung...' || !sel.content);

            if (needsHydration) {
                setSelectedQuestions(prev => {
                    let hasChanges = false;
                    const newQuestions = prev.map(sel => {
                        const found = questions.find(q => q.id === sel.id);
                        if (found && found.content !== sel.content) {
                            hasChanges = true;
                            return found;
                        }
                        return sel;
                    });
                    return hasChanges ? newQuestions : prev;
                });
            }
        }
    }, [questions, selectedQuestions]);


    const [selectedSearchTerm, setSelectedSearchTerm] = useState('');

    // Lọc câu hỏi trong kho theo từ khóa
    const filteredQuestions = useMemo(() => {
        if (!searchTerm.trim()) return questions;
        const toSearchableString = (str) => {
            return (str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/\s+/g, ' ');
        };
        const rawTerm = searchTerm.toLowerCase().trim();
        const searchTerms = [rawTerm, toSearchableString(rawTerm)];
        return questions.filter(q => {
            if (q.id && q.id.toLowerCase().includes(rawTerm)) return true;
            const contentRaw = (q.content || '').toLowerCase();
            const contentnormalized = toSearchableString(q.content);
            return contentRaw.includes(rawTerm) || contentnormalized.includes(searchTerms[1]);
        });
    }, [questions, searchTerm]);

    // Lọc câu hỏi đã chọn
    const filteredSelectedQuestions = useMemo(() => {
        if (!selectedSearchTerm.trim()) return selectedQuestions;
        const toSearchableString = (str) => {
            return (str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/\s+/g, ' ');
        };
        const rawTerm = selectedSearchTerm.toLowerCase().trim();
        const searchTerms = [rawTerm, toSearchableString(rawTerm)];
        return selectedQuestions.filter(q => {
            if (q.id && q.id.toLowerCase().includes(rawTerm)) return true;
            const contentRaw = (q.content || '').toLowerCase();
            const contentnormalized = toSearchableString(q.content);
            return contentRaw.includes(rawTerm) || contentnormalized.includes(searchTerms[1]);
        });
    }, [selectedQuestions, selectedSearchTerm]);

    const selectedIds = useMemo(() => new Set(selectedQuestions.map(q => q.id)), [selectedQuestions]);

    // Toggle chọn/bỏ chọn câu hỏi
    const toggleSelection = (question) => {
        if (isViewMode) return;
        if (selectedIds.has(question.id)) {
            setSelectedQuestions(prev => prev.filter(q => q.id !== question.id));
        } else {
            setSelectedQuestions(prev => [...prev, question]);
        }
    };

    // Chọn tất cả
    const handleSelectAll = () => {
        if (isViewMode) return;
        if (selectedIds.size === filteredQuestions.length && filteredQuestions.length > 0) {
            const filteredIds = new Set(filteredQuestions.map(q => q.id));
            setSelectedQuestions(prev => prev.filter(q => !filteredIds.has(q.id)));
        } else {
            const newSelections = filteredQuestions.filter(q => !selectedIds.has(q.id));
            setSelectedQuestions(prev => [...prev, ...newSelections]);
        }
    };

    const removeFromSelection = (id) => setSelectedQuestions(prev => prev.filter(q => q.id !== id));
    const clearSelection = () => setSelectedQuestions([]);

    // Random chọn 50 câu
    const handleRandomSelect = () => {
        if (questions.length === 0) {
            toast.warning('Không có câu hỏi nào để chọn');
            return;
        }
        const shuffled = [...questions];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        const newSelections = [];
        const existingIds = new Set(selectedQuestions.map(q => q.id));
        for (const q of shuffled) {
            if (!existingIds.has(q.id)) {
                newSelections.push(q);
                existingIds.add(q.id);
            }
            if (existingIds.size >= 50) break;
        }
        setSelectedQuestions(prev => [...prev, ...newSelections]);
        toast.success(`Đã thêm ${newSelections.length} câu hỏi ngẫu nhiên`);
    };

    // Đổi loại câu hỏi
    const handleTypeChange = (type) => {
        if (isEditMode && type !== existingExam?.type) {
            if (!window.confirm("Thay đổi loại câu hỏi sẽ xóa các câu đã chọn. Bạn có chắc không?")) return;
        }
        setQuestionType(type);
        setSelectedQuestions([]);
        setSearchTerm('');
    };

    // Đổi lĩnh vực
    const handleCategoryChange = (cat) => {
        if (isEditMode && cat !== existingExam?.category) {
            if (!window.confirm("Thay đổi lĩnh vực sẽ xóa các câu đã chọn. Bạn có chắc không?")) return;
        }
        setCategory(cat);
        setSelectedQuestions([]);
        setSearchTerm('');
    };

    // Mutation lưu bộ đề
    const mutation = useMutation({
        mutationFn: (payload) => isEditMode ? updateExam(payload) : createExam(payload),
        onSuccess: () => {
            toast.success(isEditMode ? `Đã cập nhật bộ đề "${name}"` : `Đã tạo bộ đề "${name}"`);
            navigate('/exams');
        },
        onError: (error) => {
            console.error(error);
            toast.error(error.message || 'Có lỗi xảy ra');
        }
    });

    // Lưu bộ đề
    const handleSave = () => {
        if (!name.trim()) return toast.warning('Vui lòng nhập tên bộ đề');
        if (selectedQuestions.length === 0) return toast.warning('Vui lòng chọn ít nhất 1 câu hỏi');

        const payload = {
            id: examId,
            category,
            name,
            durationMinutes: Number(duration),
            questions: selectedQuestions.map(q => q.id),
            type: questionType
        };
        mutation.mutate(payload);
    };

    const currentCount = selectedQuestions.length;
    const categoryLabel = category === 'co-so' ? 'Cơ sở' : 'Chuyên môn';
    const typeLabel = questionType === 'multiple-choice' ? 'Trắc nghiệm' : 'Tự luận';

    if (isLoadingExam) return (
        <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '80vh', flexDirection: 'column', gap: '1rem' }}>
            <div className="spinner-border text-primary" role="status" style={{ width: '3rem', height: '3rem' }}>
                <span className="visually-hidden">Đang tải...</span>
            </div>
            <p className="text-muted fw-bold">Đang tải thông tin bộ đề...</p>
        </div>
    );

    return (
        <div className="exam-page exam-creation-page">
            {/* Header */}
            <div className="exam-header">
                <div className="exam-header-content">
                    <button className="back-btn-simple" onClick={() => navigate('/exams')}>
                        <FiArrowLeft /> Quay lại
                    </button>
                    <div className="exam-title-section mt-2">
                        <h1 className="exam-title">
                            {isViewMode ? 'Chi Tiết Bộ Đề' : (isEditMode ? 'Cập Nhật Bộ Đề' : 'Tạo Bộ Đề Mới')}
                            {isEditMode && <EditModeBadge />}
                        </h1>
                        <p className="exam-subtitle">
                            {isViewMode ? 'Xem thông tin chi tiết và danh sách câu hỏi' : (isEditMode ? 'Chỉnh sửa thông tin và danh sách câu hỏi' : 'Tạo bộ đề từ ngân hàng câu hỏi có sẵn')}
                        </p>
                    </div>

                    {/* Toggle loại và lĩnh vực */}
                    <div className="exam-toggles">
                        {(isEditMode || isViewMode) ? (
                            <div className="d-flex gap-2">
                                <div className="info-chip">
                                    {questionType === 'multiple-choice' ? <FiCheckSquare /> : <FiEdit3 />}
                                    {typeLabel}
                                </div>
                                <div className="info-chip primary">
                                    {category === 'co-so' ? <FiBook /> : <FiZap />}
                                    {categoryLabel}
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="toggle-group type-toggle">
                                    <button
                                        className={`toggle-btn ${questionType === 'multiple-choice' ? 'active' : ''}`}
                                        onClick={() => handleTypeChange('multiple-choice')}
                                    >
                                        <FiCheckSquare /> Trắc nghiệm
                                    </button>
                                    <button
                                        className={`toggle-btn ${questionType === 'essay' ? 'active' : ''}`}
                                        onClick={() => handleTypeChange('essay')}
                                    >
                                        <FiEdit3 /> Tự luận
                                    </button>
                                </div>

                                <div className="toggle-group category-toggle">
                                    <button
                                        className={`toggle-btn ${category === 'co-so' ? 'active primary' : ''}`}
                                        onClick={() => handleCategoryChange('co-so')}
                                    >
                                        <FiBook /> Cơ sở
                                    </button>
                                    <button
                                        className={`toggle-btn ${category === 'chuyen-mon' ? 'active primary' : ''}`}
                                        onClick={() => handleCategoryChange('chuyen-mon')}
                                    >
                                        <FiZap /> Chuyên môn
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* Nội dung chính */}
            <div className="exam-content">
                {/* Cột kho câu hỏi */}
                <div className="exam-column question-pool">
                    <div className="column-card">
                        <div className="column-header">
                            <div className="column-title">
                                <FiList className="icon" />
                                <span>Kho câu hỏi ({questions.length})</span>
                            </div>
                            <div className="header-actions">
                                {!isViewMode && (
                                    <>
                                        <button className="refresh-btn" onClick={() => refetch()} title="Làm mới">
                                            <FiRefreshCw size={18} />
                                        </button>
                                        <button className="random-btn" onClick={handleRandomSelect}>
                                            <FiShuffle /> Random 50
                                        </button>
                                    </>
                                )}
                                <div className="exam-search-box">
                                    <FiSearch className="search-icon" />
                                    <input
                                        type="text"
                                        placeholder="Tìm kiếm..."
                                        value={searchTerm}
                                        onChange={e => setSearchTerm(e.target.value)}
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="question-list">
                            {isLoadingPool ? (
                                <div className="empty-state"><div className="spinner"></div></div>
                            ) : filteredQuestions.length === 0 ? (
                                <div className="empty-state"><p>Không tìm thấy câu hỏi</p></div>
                            ) : (
                                <>
                                    <div className="question-row header-row" onClick={handleSelectAll}>
                                        <div className="checkbox-col">
                                            {selectedIds.size > 0 && selectedIds.size === filteredQuestions.length ? <FiCheckSquare className="text-primary" /> : <FiSquare />}
                                        </div>
                                        <div className="content-col">Chọn tất cả ({filteredQuestions.length})</div>
                                    </div>
                                    {filteredQuestions.map(q => {
                                        const isSelected = selectedIds.has(q.id);
                                        return (
                                            <div key={q.id} className={`question-row ${isSelected ? 'selected' : ''}`} onClick={() => !isViewMode && toggleSelection(q)} style={isViewMode ? { cursor: 'default' } : {}}>
                                                <div className="checkbox-col">
                                                    {isSelected ? <FiCheckSquare className="text-primary" /> : <FiSquare className="text-muted" />}
                                                </div>
                                                <div className="content-col">
                                                    <p className="question-text">{q.content}</p>
                                                    <span className="question-id">{q.id}</span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* Cột cấu hình và câu đã chọn */}
                <div className="exam-column exam-config">
                    <div className="column-card config-card">
                        <div className="column-header">
                            <div className="column-title"><FiFileText className="icon" /><span>Cấu hình đề thi</span></div>
                        </div>
                        <div className="config-body">
                            <div className="form-group">
                                <label>Tên bộ đề</label>
                                <input type="text" placeholder="Ví dụ: Đề thi thử số 1" value={name} onChange={e => setName(e.target.value)} disabled={isViewMode} />
                            </div>
                            <div className="form-group">
                                <label>Thời gian (giây)</label>
                                <div className="modern-input-group">
                                    <span className="input-group-addon">
                                        <FiClock />
                                    </span>
                                    <input
                                        type="number"
                                        value={duration}
                                        onChange={e => setDuration(e.target.value)}
                                        min="1"
                                        className="no-border-input"
                                        placeholder="Nhập giây"
                                        disabled={isViewMode}
                                    />
                                </div>
                            </div>
                            <div className="info-badge">
                                <span>{typeLabel} • {categoryLabel}</span>
                            </div>
                        </div>
                    </div>

                    {/* Danh sách câu đã chọn */}
                    <div className="column-card selected-card">
                        <div className="column-header">
                            <div className="column-title" style={{ flex: 1 }}>
                                <FiCheckSquare className="icon" />
                                <span>Đã chọn</span>
                                <span className="count-badge">{currentCount}</span>
                            </div>

                            <div className="exam-search-box" style={{ width: '180px', padding: '0.4rem 0.8rem', marginRight: '0.5rem' }}>
                                <FiSearch className="search-icon" style={{ fontSize: '0.9rem' }} />
                                <input
                                    type="text"
                                    placeholder="Tìm câu đã chọn..."
                                    value={selectedSearchTerm}
                                    onChange={e => setSelectedSearchTerm(e.target.value)}
                                    style={{ fontSize: '0.85rem' }}
                                />
                            </div>

                            {currentCount > 0 && !isViewMode && <button className="clear-btn" onClick={clearSelection}><FiTrash2 /> Xóa hết</button>}
                        </div>
                        <div className="selected-list">
                            {currentCount === 0 ? <div className="empty-state small"><p>Chưa chọn câu hỏi nào</p></div> :
                                filteredSelectedQuestions.length === 0 ? <div className="empty-state small"><p>Không tìm thấy câu hỏi phù hợp</p></div> :
                                    filteredSelectedQuestions.map((q, i) => (
                                        <div key={q.id || i} className="selected-item">
                                            <span className="item-number">{selectedQuestions.findIndex(sq => sq.id === q.id) + 1}</span>
                                            <p className="item-content">{q.content}</p>
                                            {!isViewMode && <button className="remove-btn" onClick={(e) => { e.stopPropagation(); removeFromSelection(q.id) }}><FiX /></button>}
                                        </div>
                                    ))
                            }
                        </div>
                        <div className="save-section">
                            <button className="save-btn" onClick={handleSave} disabled={mutation.isPending || currentCount === 0 || isViewMode} style={isViewMode ? { display: 'none' } : {}}>
                                {mutation.isPending ? 'Đang lưu...' : (isEditMode ? 'Cập nhật bộ đề' : 'Lưu bộ đề mới')}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ExamCreationPage;
