import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Divider, Flex, Space } from 'antd';
import { FileTextOutlined, ReloadOutlined, SaveOutlined, ScanOutlined } from '@ant-design/icons';
import { toast } from 'react-toastify';
import FormModal from '../../../../components/common/FormModal';
import { QUESTION_IMPORT_HINT } from '../../constants';
import { downloadQuestionImportTemplate } from 'features/questions/api/questionApi';
import type { QuestionImportResult } from '../../types';
import { exportImportLog, getSavableCount } from './import-log.util';
import ImportConfigForm from './ImportConfigForm';
import ImportSummaryCards from './ImportSummaryCards';
import ImportResultList from './ImportResultList';

type QuestionImportModalProps = {
    isOpen: boolean;
    onClose: () => void;
    onPreview: (file: File | null, category: string, sheetName?: string) => void | Promise<void>;
    onConfirm: (previewId: string, category: string) => void | Promise<void>;
    isLoading?: boolean;
    previewResult?: QuestionImportResult | null;
    commitResult?: QuestionImportResult | null;
    onResetResult?: (() => void) | null;
};

/**
 * Modal xử lý quá trình tải lên và import câu hỏi từ file Excel.
 * Được tách nhỏ các thành phần con để dễ bảo trì, tái sử dụng và đảm bảo Clean Code.
 */
const QuestionImportModal = ({
    isOpen,
    onClose,
    onPreview,
    onConfirm,
    isLoading = false,
    previewResult = null,
    commitResult = null,
    onResetResult = null,
}: QuestionImportModalProps) => {
    // Các state nội bộ quản lý thao tác của người dùng
    const [category, setCategory] = useState('');
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [selectedSheetName, setSelectedSheetName] = useState('');
    const [showConfirmSave, setShowConfirmSave] = useState(false);
    const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);

    // Reset toàn bộ state khi modal đóng/mở
    useEffect(() => {
        if (!isOpen) return;
        setCategory('');
        setSelectedFile(null);
        setSelectedSheetName('');
        setShowConfirmSave(false);
    }, [isOpen]);

    // Trích xuất các flag và dữ liệu dẫn xuất (derived state) để làm gọn logic hiển thị
    const hasPreview = Boolean(previewResult?.previewId);
    const hasCommit = typeof commitResult?.summary?.imported === 'number' || typeof commitResult?.summary?.queued === 'number';
    
    // Ưu tiên hiển thị kết quả commit nếu có, nếu không thì hiển thị kết quả preview
    const activeResult = useMemo<QuestionImportResult | null>(() => {
        if (hasCommit) return commitResult;
        if (hasPreview) return previewResult;
        return null;
    }, [commitResult, hasCommit, hasPreview, previewResult]);

    const availableSheets = Array.isArray(previewResult?.availableSheets) ? previewResult.availableSheets : [];
    const selectedSheetFromResult = previewResult?.selectedSheet || '';
    
    // Cần quét lại nếu người dùng đổi sheet khác với sheet đã preview
    const needsRescanForSheet = Boolean(
        hasPreview && !hasCommit && selectedSheetName && selectedSheetFromResult && selectedSheetName !== selectedSheetFromResult
    );
    
    const savableCount = getSavableCount(previewResult?.summary);
    const noValidRows = hasPreview && !hasCommit && savableCount === 0;
    const canExportLog = Boolean(activeResult?.summary);
    const shouldShowConfirmBox = hasPreview && !hasCommit && !needsRescanForSheet && !noValidRows && showConfirmSave;

    // Tự động chọn sheet đầu tiên nếu backend trả về danh sách sheet
    useEffect(() => {
        if (!hasPreview || !availableSheets.length) return;
        if (!selectedSheetName || !availableSheets.includes(selectedSheetName)) {
            setSelectedSheetName(selectedSheetFromResult || availableSheets[0]);
        }
    }, [availableSheets, hasPreview, selectedSheetFromResult, selectedSheetName]);

    /**
     * Khôi phục trạng thái kết quả, ẩn hộp thoại xác nhận.
     */
    const resetResult = () => {
        onResetResult?.();
        setShowConfirmSave(false);
    };

    /**
     * Khôi phục toàn bộ tiến trình import về ban đầu.
     */
    const resetImportState = ({ clearFile = false } = {}) => {
        onResetResult?.();
        setSelectedSheetName('');
        setShowConfirmSave(false);
        if (clearFile) setSelectedFile(null);
    };

    /**
     * Xử lý nút chức năng chính (Gửi file quét, Xác nhận lưu, Quét lại).
     */
    const handleMainAction = async () => {
        // Nếu đã commit xong, bấm nút sẽ reset để import file khác
        if (hasCommit) {
            resetImportState({ clearFile: true });
            return;
        }

        // Validate bắt buộc phải chọn file và danh mục trước khi quét
        if (!hasPreview && (!selectedFile || !category)) return;

        // Tiến hành preview (quét) file
        if (!hasPreview || needsRescanForSheet) {
            setShowConfirmSave(false);
            await onPreview(selectedFile, category, selectedSheetName);
            return;
        }

        // Nếu file không có dòng hợp lệ nào, quay lại trạng thái quét ban đầu
        if (noValidRows) {
            resetImportState();
            return;
        }

        // Nếu có dòng hợp lệ, hiển thị hộp thoại xác nhận lưu
        setShowConfirmSave(true);
    };

    /**
     * Người dùng đồng ý lưu sau khi xem hộp thoại xác nhận.
     */
    const handleConfirmSave = async () => {
        if (!hasPreview || hasCommit || noValidRows || !previewResult?.previewId) return;
        await onConfirm(previewResult.previewId, previewResult.category || category);
        setShowConfirmSave(false);
    };

    /**
     * Tải file Excel mẫu.
     */
    const handleDownloadTemplate = async () => {
        setIsDownloadingTemplate(true);
        try {
            await downloadQuestionImportTemplate();
            toast.success('Đã tải file Excel mẫu.');
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Không thể tải file Excel mẫu.';
            toast.error(message);
        } finally {
            setIsDownloadingTemplate(false);
        }
    };

    /**
     * Xác định tên cho nút hành động chính dựa theo trạng thái.
     */
    const actionLabel = hasCommit
        ? 'Quét file mới'
        : needsRescanForSheet
            ? 'Quét sheet đã chọn'
            : noValidRows
                ? 'Quét file mới'
                : hasPreview
                    ? 'Xác nhận lưu câu hợp lệ'
                    : 'Quét file';

    const footer = (
        <Flex justify="space-between" align="center" style={{ width: '100%' }}>
            <Button 
                icon={<FileTextOutlined />} 
                onClick={() => exportImportLog(activeResult!, hasCommit, category, hasCommit ? (selectedSheetFromResult || selectedSheetName) : (activeResult!.selectedSheet || selectedSheetName))} 
                disabled={!canExportLog}
            >
                Xuất .log
            </Button>
            <Space>
                <Button onClick={onClose} disabled={isLoading}>
                    Đóng
                </Button>
                <Button
                    type="primary"
                    icon={hasCommit || noValidRows ? <ReloadOutlined /> : hasPreview ? <SaveOutlined /> : <ScanOutlined />}
                    loading={isLoading}
                    onClick={handleMainAction}
                    disabled={isLoading || (!hasPreview && (!selectedFile || !category))}
                >
                    {actionLabel}
                </Button>
            </Space>
        </Flex>
    );

    return (
        <FormModal
            title="Import câu hỏi từ Excel"
            isOpen={isOpen}
            onClose={onClose}
            footer={footer}
            width={720} // Đã chỉnh kích thước vừa phải thay vì 820
            maskClosable={!isLoading}
        >
            {/* Vùng cuộn độc lập giúp form luôn ở giữa và không bị dãn tràn lấp khoảng trống trên/dưới */}
            <div style={{ maxHeight: 'calc(100vh - 200px)', overflowY: 'auto', overflowX: 'hidden', padding: '4px' }}>
                <Flex vertical gap={16}>
                    <Alert type="info" showIcon message={QUESTION_IMPORT_HINT} style={{ marginBottom: 8 }} />

                    <ImportConfigForm
                        category={category}
                        selectedFile={selectedFile}
                        selectedSheetName={selectedSheetName}
                        availableSheets={availableSheets}
                        hasPreview={hasPreview}
                        hasCommit={hasCommit}
                        isDownloadingTemplate={isDownloadingTemplate}
                        onCategoryChange={(cat) => { setCategory(cat); resetResult(); }}
                        onFileChange={(file) => { setSelectedFile(file); setSelectedSheetName(''); resetResult(); }}
                        onSheetChange={(sheet) => { setSelectedSheetName(sheet); setShowConfirmSave(false); }}
                        onDownloadTemplate={handleDownloadTemplate}
                    />

                    {activeResult?.summary && (
                        <>
                            <Divider style={{ margin: '8px 0' }} />
                            <Flex vertical gap={16}>
                                <ImportSummaryCards 
                                    activeResult={activeResult} 
                                    hasCommit={hasCommit} 
                                />
                                <ImportResultList 
                                    activeResult={activeResult} 
                                />
                            </Flex>
                        </>
                    )}

                    {shouldShowConfirmBox && (
                        <Alert
                            type="warning"
                            showIcon
                            message={`Xác nhận lưu ${savableCount} câu hỏi hợp lệ?`}
                            action={(
                                <Space>
                                    <Button size="small" onClick={() => setShowConfirmSave(false)} disabled={isLoading}>
                                        Hủy
                                    </Button>
                                    <Button size="small" type="primary" loading={isLoading} onClick={handleConfirmSave}>
                                        {`Lưu ${savableCount} câu`}
                                    </Button>
                                </Space>
                            )}
                            style={{ marginTop: 8 }}
                        />
                    )}
                </Flex>
            </div>
        </FormModal>
    );
};

export default QuestionImportModal;
