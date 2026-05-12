import React, { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { FiUploadCloud, FiX } from 'react-icons/fi';
import { toast } from 'react-toastify';
import { QUESTION_CATEGORY_OPTIONS, QUESTION_IMPORT_ACCEPT, QUESTION_IMPORT_HINT } from '../../constants';
import { downloadQuestionImportTemplate } from '../../../../services/questionApi';
import './QuestionImportModal.css';

const EMPTY_LOG_VALUE = '-';

const toLogValue = (value) => {
    if (value === undefined || value === null) return EMPTY_LOG_VALUE;
    const normalized = String(value).trim();
    return normalized ? normalized : EMPTY_LOG_VALUE;
};

const getLogFileName = () => {
    const now = new Date();
    const pad = (value) => String(value).padStart(2, '0');
    const day = pad(now.getDate());
    const month = pad(now.getMonth() + 1);
    const year = String(now.getFullYear()).slice(-2);
    const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

    return `import_qbroker_${day}_${month}_${year}_${time}.log`;
};

const downloadLogFile = (content, fileName) => {
    // Thêm BOM UTF-8 để mở tiếng Việt ổn định trên Notepad/Windows.
    const blob = new Blob(['\uFEFF', content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
};

const STATUS_LABELS = {
    ok: 'OK',
    error: 'Lỗi',
    skip: 'Bỏ qua',
};

const QuestionImportModal = ({
    isOpen,
    onClose,
    onPreview,
    onConfirm,
    isLoading,
    previewResult,
    commitResult,
    onResetResult,
}) => {
    const [category, setCategory] = useState('');
    const [selectedFile, setSelectedFile] = useState(null);
    const [selectedSheetName, setSelectedSheetName] = useState('');
    const [showConfirmSave, setShowConfirmSave] = useState(false);
    const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
    const fileInputRef = React.useRef(null);

    useEffect(() => {
        if (isOpen) {
            setCategory('');
            setSelectedFile(null);
            setSelectedSheetName('');
            setShowConfirmSave(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    }, [isOpen]);

    const hasPreview = Boolean(previewResult?.previewId);
    const hasCommit = typeof commitResult?.summary?.imported === 'number';
    const noValidRows = hasPreview && !hasCommit
        && Number(previewResult?.summary?.savable ?? previewResult?.summary?.valid ?? 0) === 0;
    const activeResult = useMemo(() => {
        if (hasCommit) return commitResult;
        if (hasPreview) return previewResult;
        return null;
    }, [hasCommit, hasPreview, commitResult, previewResult]);
    const availableSheets = Array.isArray(previewResult?.availableSheets) ? previewResult.availableSheets : [];
    const selectedSheetFromResult = previewResult?.selectedSheet || '';
    const needsRescanForSheet = Boolean(
        hasPreview &&
        !hasCommit &&
        selectedSheetName &&
        selectedSheetFromResult &&
        selectedSheetName !== selectedSheetFromResult
    );
    const canExportLog = Boolean(activeResult?.summary);
    const savableCount = Number(previewResult?.summary?.savable ?? previewResult?.summary?.valid ?? 0);
    const shouldShowConfirmBox = hasPreview && !hasCommit && !needsRescanForSheet && !noValidRows && showConfirmSave;

    useEffect(() => {
        if (!hasPreview) return;
        if (!availableSheets.length) return;

        if (!selectedSheetName || !availableSheets.includes(selectedSheetName)) {
            setSelectedSheetName(selectedSheetFromResult || availableSheets[0]);
        }
    }, [hasPreview, availableSheets, selectedSheetFromResult, selectedSheetName]);

    if (!isOpen) return null;

    const handleFileChange = (event) => {
        const file = event.target.files?.[0] || null;
        setSelectedFile(file);
        setSelectedSheetName('');
        setShowConfirmSave(false);
        if (typeof onResetResult === 'function') {
            onResetResult();
        }
    };

    const handleCategoryChange = (event) => {
        setCategory(event.target.value);
        setShowConfirmSave(false);
        if (typeof onResetResult === 'function') {
            onResetResult();
        }
    };

    const handleSheetChange = (event) => {
        setSelectedSheetName(event.target.value);
        setShowConfirmSave(false);
    };

    const resetImportState = ({ clearFile = false } = {}) => {
        if (typeof onResetResult === 'function') {
            onResetResult();
        }
        setSelectedSheetName('');
        setShowConfirmSave(false);
        if (clearFile) {
            setSelectedFile(null);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    };

    const handleMainAction = async () => {
        if (hasCommit) {
            resetImportState({ clearFile: true });
            return;
        }

        if (!hasPreview && !category) {
            return;
        }

        if (!hasPreview || needsRescanForSheet) {
            setShowConfirmSave(false);
            if (typeof onPreview === 'function') {
                await onPreview(selectedFile, category, selectedSheetName);
            }
            return;
        }

        if (noValidRows) {
            // Tránh giữ sheet cũ sau khi bấm "Quét file mới", nhất là với CSV/TSV.
            resetImportState();
            return;
        }

        setShowConfirmSave(true);
    };

    const handleConfirmSave = async () => {
        if (!hasPreview || hasCommit || noValidRows) return;
        if (typeof onConfirm === 'function') {
            await onConfirm(previewResult.previewId, previewResult.category || category);
            setShowConfirmSave(false);
        }
    };

    const handleExportLog = () => {
        if (!canExportLog) return;

        const summary = activeResult?.summary || {};
        const rows = Array.isArray(activeResult?.results) ? activeResult.results : [];
        const categoryLabel = QUESTION_CATEGORY_OPTIONS.find((option) => option.value === category)?.label || category;
        const sheetName = hasCommit ? (selectedSheetFromResult || selectedSheetName) : (activeResult?.selectedSheet || selectedSheetName);
        const queued = Number(summary.queued || 0);
        const created = Number(summary.created || 0);
        const updated = Number(summary.updated || 0);
        const logLines = [
            '=== NHAT KY IMPORT CAU HOI ===',
            `Thoi gian: ${new Date().toLocaleString('vi-VN')}`,
            `Trang thai: ${hasCommit ? (queued > 0 ? 'Da gui duyet' : 'Da luu vao he thong') : 'Da quet va kiem tra'}`,
            `Danh muc: ${toLogValue(categoryLabel)}`,
            `Sheet: ${toLogValue(sheetName)}`,
            '',
            '--- TONG HOP ---',
            `Tong: ${Number(summary.total || 0)}`,
            hasCommit
                ? (queued > 0 ? `Da gui duyet: ${queued}` : `Da luu: ${Number(summary.imported || 0)}`)
                : `Co the luu: ${Number(summary.savable ?? summary.valid ?? 0)}`,
            hasCommit ? `Tao moi: ${created}` : null,
            hasCommit ? `Cap nhat: ${updated}` : null,
            `Canh bao: ${Number(summary.warnings || 0)}`,
            `Bo qua: ${Number(summary.skipped || 0)}`,
            `Loi: ${Number(summary.errors || 0)}`,
            '',
            '--- CHI TIET ---',
        ].filter(Boolean);

        if (!rows.length) {
            logLines.push('Khong co dong ket qua.');
        } else {
            rows.forEach((item, index) => {
                const statusLabel = item?.status === 'warning' ? 'Cảnh báo' : (STATUS_LABELS[item?.status] || 'OK');
                logLines.push(
                    `${index + 1}. STT=${toLogValue(item?.stt)} | Trang thai=${statusLabel} | Noi dung=${toLogValue(item?.message)}`
                );
            });
        }

        downloadLogFile(logLines.join('\n'), getLogFileName());
    };

    const handleDownloadTemplate = async () => {
        setIsDownloadingTemplate(true);
        try {
            await downloadQuestionImportTemplate();
            toast.success('Đã tải file Excel mẫu.');
        } catch (error) {
            toast.error(error.message || 'Không thể tải file Excel mẫu.');
        } finally {
            setIsDownloadingTemplate(false);
        }
    };

    const getSummaryText = () => {
        const summary = activeResult?.summary;
        if (!summary) return null;

        if (hasCommit) {
            const queued = Number(summary.queued || 0);
            const imported = Number(summary.imported || 0);
            const created = Number(summary.created || 0);
            const updated = Number(summary.updated || 0);
            return (
                <>
                    <div><strong>Tổng:</strong> {summary.total || 0}</div>
                    {queued > 0 ? (
                        <div><strong>Đã gửi duyệt:</strong> {queued}</div>
                    ) : (
                        <div><strong>Đã lưu:</strong> {imported}</div>
                    )}
                    <div><strong>Tạo mới:</strong> {created}</div>
                    <div><strong>Cập nhật:</strong> {updated}</div>
                    <div><strong>Bỏ qua:</strong> {summary.skipped || 0}</div>
                    <div><strong>Lỗi:</strong> {summary.errors || 0}</div>
                </>
            );
        }

        return (
            <>
                <div><strong>Tổng:</strong> {summary.total || 0}</div>
                <div><strong>Hợp lệ:</strong> {summary.valid || 0}</div>
                <div><strong>Bỏ qua:</strong> {summary.skipped || 0}</div>
                <div><strong>Lỗi:</strong> {summary.errors || 0}</div>
            </>
        );
    };

    const actionLabel = hasCommit
        ? 'Quét file mới'
        : needsRescanForSheet
            ? 'Quét sheet đã chọn'
        : noValidRows
            ? 'Quét file mới'
        : hasPreview
            ? 'Xác nhận lưu câu hợp lệ'
            : 'Quét file';

    return (
        <div className="question-import-modal-overlay" onClick={onClose}>
            <div className="question-import-modal" onClick={(event) => event.stopPropagation()}>
                <div className="question-import-modal__header">
                    <div>
                        <h3>Import câu hỏi từ Excel</h3>
                        <p className="text-muted">{QUESTION_IMPORT_HINT}</p>
                    </div>
                    <button type="button" className="modal-close-btn" onClick={onClose}>
                        <FiX />
                    </button>
                </div>

                <div className="question-import-modal__body">
                    <div className="import-form">
                        <label className="form-label">Danh mục câu hỏi</label>
                        <select
                            className="form-select"
                            value={category}
                            onChange={handleCategoryChange}
                            disabled={hasPreview && !hasCommit}
                        >
                            <option value="">-- Chọn danh mục câu hỏi --</option>
                            {QUESTION_CATEGORY_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>

                        <label className="form-label">Chọn file dữ liệu</label>
                        <div className={`file-input-wrapper ${(hasPreview && !hasCommit) ? 'is-disabled' : ''}`}>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept={QUESTION_IMPORT_ACCEPT}
                                onChange={handleFileChange}
                                disabled={hasPreview && !hasCommit}
                            />
                            <div className="file-input-preview">
                                <FiUploadCloud />
                                <span>{selectedFile?.name || 'Chưa chọn file'}</span>
                            </div>
                        </div>
                        {availableSheets.length > 0 && (
                            <>
                                <label className="form-label">Sheet dữ liệu</label>
                                <select
                                    className="form-select"
                                    value={selectedSheetName}
                                    onChange={handleSheetChange}
                                    disabled={hasCommit}
                                >
                                    {availableSheets.map((sheetName) => (
                                        <option key={sheetName} value={sheetName}>
                                            {sheetName}
                                        </option>
                                    ))}
                                </select>
                            </>
                        )}
                        <p className="import-note">
                            Vui lòng đảm bảo các cột: STT, Câu Hỏi, Đáp án, Đáp án đúng, Giải thích, Sửa đổi, Ưu tiên, Chuyên đề, Import, Status (tùy chọn).
                        </p>
                        <div className="import-template-actions">
                            <button
                                type="button"
                                className="btn btn-outline-secondary btn-sm"
                                onClick={handleDownloadTemplate}
                                disabled={isDownloadingTemplate}
                            >
                                {isDownloadingTemplate ? 'Đang tải file mẫu...' : 'Tải file Excel mẫu'}
                            </button>
                        </div>
                    </div>

                    {activeResult?.summary && (
                        <div className="import-result">
                            <div className="import-summary">
                                {getSummaryText()}
                                <div>
                                    <strong>Có thể lưu:</strong> {activeResult.summary?.savable ?? activeResult.summary?.valid ?? 0}
                                </div>
                                <div>
                                    <strong>Cảnh báo:</strong> {activeResult.summary?.warnings || 0}
                                </div>
                            </div>
                            <div className="import-result-list">
                                {Array.isArray(activeResult.results) && activeResult.results.length > 0 ? (
                                    activeResult.results.map((item, index) => (
                                        <div
                                            key={`${item.stt}-${index}`}
                                            className={`import-result-item status-${item.status}`}
                                        >
                                            <span className="import-result-index">{item.stt}.</span>
                                            <span className="import-result-status">
                                                {item.status === 'warning' ? 'Cảnh báo' : (STATUS_LABELS[item.status] || 'OK')}
                                            </span>
                                            {item.message && (
                                                <span className="import-result-message">{item.message}</span>
                                            )}
                                        </div>
                                    ))
                                ) : (
                                    <p className="text-muted">Chưa có dữ liệu quét.</p>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {shouldShowConfirmBox && (
                    <div className="import-confirm-box">
                        <p className="import-confirm-box__text">
                            Xác nhận lưu <strong>{savableCount}</strong> câu hỏi có thể lưu?
                        </p>
                        <div className="import-confirm-box__actions">
                            <button
                                type="button"
                                className="btn btn-light"
                                onClick={() => setShowConfirmSave(false)}
                                disabled={isLoading}
                            >
                                Hủy
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary"
                                onClick={handleConfirmSave}
                                disabled={isLoading}
                            >
                                {isLoading ? 'Đang lưu...' : `Xác nhận lưu ${savableCount} câu`}
                            </button>
                        </div>
                    </div>
                )}

                <div className="question-import-modal__footer">
                    <button
                        type="button"
                        className="btn btn-light"
                        onClick={handleExportLog}
                        disabled={!canExportLog}
                    >
                        Xuất .log
                    </button>
                    <button type="button" className="btn btn-light" onClick={onClose}>
                        Đóng
                    </button>
                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleMainAction}
                        disabled={isLoading || (!hasPreview && (!selectedFile || !category))}
                    >
                        {isLoading ? 'Đang xử lý...' : actionLabel}
                    </button>
                </div>
            </div>
        </div>
    );
};

QuestionImportModal.propTypes = {
    isOpen: PropTypes.bool.isRequired,
    onClose: PropTypes.func.isRequired,
    onPreview: PropTypes.func.isRequired,
    onConfirm: PropTypes.func.isRequired,
    isLoading: PropTypes.bool,
    previewResult: PropTypes.shape({
        previewId: PropTypes.string,
        category: PropTypes.string,
        selectedSheet: PropTypes.string,
        availableSheets: PropTypes.arrayOf(PropTypes.string),
        summary: PropTypes.object,
        results: PropTypes.arrayOf(
            PropTypes.shape({
                stt: PropTypes.string,
                status: PropTypes.string,
                message: PropTypes.string,
            })
        ),
    }),
    commitResult: PropTypes.shape({
        summary: PropTypes.object,
        results: PropTypes.arrayOf(
            PropTypes.shape({
                stt: PropTypes.string,
                status: PropTypes.string,
                message: PropTypes.string,
            })
        ),
    }),
    onResetResult: PropTypes.func,
};

QuestionImportModal.defaultProps = {
    isLoading: false,
    previewResult: null,
    commitResult: null,
    onResetResult: null,
};

export default QuestionImportModal;
