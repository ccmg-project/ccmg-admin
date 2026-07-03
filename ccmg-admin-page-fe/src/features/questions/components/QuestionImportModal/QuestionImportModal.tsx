import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Divider, List, Select, Space, Typography, Flex, Row, Col } from 'antd';
import { DownloadOutlined, FileTextOutlined, ReloadOutlined, SaveOutlined, ScanOutlined } from '@ant-design/icons';
import { toast } from 'react-toastify';
import FormModal from '../../../../components/common/FormModal';
import UploadField from '../../../../components/common/UploadField';
import StatusTag from '../../../../components/common/StatusTag';
import { QUESTION_CATEGORY_OPTIONS, QUESTION_IMPORT_ACCEPT, QUESTION_IMPORT_HINT } from '../../constants';
import { downloadQuestionImportTemplate } from 'features/questions/api/questionApi';
import type { QuestionImportResult, QuestionImportResultItem, QuestionImportSummary } from '../../types';

const { Text, Title } = Typography;
const EMPTY_LOG_VALUE = '-';

const STATUS_LABELS: Record<string, string> = {
    valid: 'Hợp lệ',
    error: 'Lỗi',
    skipped: 'Bỏ qua',
    warning: 'Cảnh báo',
};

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

const toLogValue = (value: unknown) => {
    if (value === undefined || value === null) return EMPTY_LOG_VALUE;
    const normalized = String(value).trim();
    return normalized ? normalized : EMPTY_LOG_VALUE;
};

const getLogFileName = () => {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, '0');
    const day = pad(now.getDate());
    const month = pad(now.getMonth() + 1);
    const year = String(now.getFullYear()).slice(-2);
    const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

    return `import_qbroker_${day}_${month}_${year}_${time}.log`;
};

const downloadLogFile = (content: string, fileName: string) => {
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

const getSummaryNumber = (summary: QuestionImportSummary | undefined, key: keyof QuestionImportSummary) => (
    Number(summary?.[key] || 0)
);

const getSavableCount = (summary: QuestionImportSummary | undefined) => (
    Number(summary?.savable ?? summary?.valid ?? 0)
);

const getResultStatusLabel = (item: QuestionImportResultItem) => (
    STATUS_LABELS[String(item?.status || 'valid')] || 'OK'
);

const getResultStatusValue = (item: QuestionImportResultItem) => {
    const status = String(item?.status || 'valid');
    if (status === 'warning') return 'outdated';
    if (status === 'error') return 'failed';
    if (status === 'skipped') return 'warning';
    return 'completed';
};

const buildCategoryOptions = () => (
    QUESTION_CATEGORY_OPTIONS.map((option) => ({
        label: option.label,
        value: option.value,
    }))
);

const buildSheetOptions = (sheetNames: string[]) => (
    sheetNames.map((sheetName) => ({
        label: sheetName,
        value: sheetName,
    }))
);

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
    const [category, setCategory] = useState('');
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [selectedSheetName, setSelectedSheetName] = useState('');
    const [showConfirmSave, setShowConfirmSave] = useState(false);
    const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);

    useEffect(() => {
        if (!isOpen) return;

        setCategory('');
        setSelectedFile(null);
        setSelectedSheetName('');
        setShowConfirmSave(false);
    }, [isOpen]);

    const hasPreview = Boolean(previewResult?.previewId);
    const hasCommit = typeof commitResult?.summary?.imported === 'number' || typeof commitResult?.summary?.queued === 'number';
    const activeResult = useMemo<QuestionImportResult | null>(() => {
        if (hasCommit) return commitResult;
        if (hasPreview) return previewResult;
        return null;
    }, [commitResult, hasCommit, hasPreview, previewResult]);
    const availableSheets = Array.isArray(previewResult?.availableSheets) ? previewResult.availableSheets : [];
    const selectedSheetFromResult = previewResult?.selectedSheet || '';
    const needsRescanForSheet = Boolean(
        hasPreview
        && !hasCommit
        && selectedSheetName
        && selectedSheetFromResult
        && selectedSheetName !== selectedSheetFromResult
    );
    const savableCount = getSavableCount(previewResult?.summary);
    const noValidRows = hasPreview && !hasCommit && savableCount === 0;
    const canExportLog = Boolean(activeResult?.summary);
    const shouldShowConfirmBox = hasPreview && !hasCommit && !needsRescanForSheet && !noValidRows && showConfirmSave;
    const categoryOptions = useMemo(buildCategoryOptions, []);
    const sheetOptions = useMemo(() => buildSheetOptions(availableSheets), [availableSheets]);

    useEffect(() => {
        if (!hasPreview || !availableSheets.length) return;

        if (!selectedSheetName || !availableSheets.includes(selectedSheetName)) {
            setSelectedSheetName(selectedSheetFromResult || availableSheets[0]);
        }
    }, [availableSheets, hasPreview, selectedSheetFromResult, selectedSheetName]);

    const resetResult = () => {
        onResetResult?.();
        setShowConfirmSave(false);
    };

    const handleFileChange = (file: File | null) => {
        setSelectedFile(file);
        setSelectedSheetName('');
        resetResult();
    };

    const handleCategoryChange = (nextCategory: string) => {
        setCategory(nextCategory);
        resetResult();
    };

    const handleSheetChange = (nextSheetName: string) => {
        setSelectedSheetName(nextSheetName);
        setShowConfirmSave(false);
    };

    const resetImportState = ({ clearFile = false } = {}) => {
        onResetResult?.();
        setSelectedSheetName('');
        setShowConfirmSave(false);
        if (clearFile) {
            setSelectedFile(null);
        }
    };

    const handleMainAction = async () => {
        if (hasCommit) {
            resetImportState({ clearFile: true });
            return;
        }

        if (!hasPreview && !category) return;

        if (!hasPreview || needsRescanForSheet) {
            setShowConfirmSave(false);
            await onPreview(selectedFile, category, selectedSheetName);
            return;
        }

        if (noValidRows) {
            resetImportState();
            return;
        }

        setShowConfirmSave(true);
    };

    const handleConfirmSave = async () => {
        if (!hasPreview || hasCommit || noValidRows || !previewResult?.previewId) return;

        await onConfirm(previewResult.previewId, previewResult.category || category);
        setShowConfirmSave(false);
    };

    const handleExportLog = () => {
        if (!canExportLog || !activeResult?.summary) return;

        const summary = activeResult.summary;
        const rows = Array.isArray(activeResult.results) ? activeResult.results : [];
        const categoryLabel = QUESTION_CATEGORY_OPTIONS.find((option) => option.value === category)?.label || category;
        const sheetName = hasCommit ? (selectedSheetFromResult || selectedSheetName) : (activeResult.selectedSheet || selectedSheetName);
        const queued = getSummaryNumber(summary, 'queued');
        const created = getSummaryNumber(summary, 'created');
        const updated = getSummaryNumber(summary, 'updated');
        const logLines = [
            '=== NHAT KY IMPORT CAU HOI ===',
            `Thoi gian: ${new Date().toLocaleString('vi-VN')}`,
            `Trang thai: ${hasCommit ? (queued > 0 ? 'Da gui duyet' : 'Da luu vao he thong') : 'Da quet va kiem tra'}`,
            `Danh muc: ${toLogValue(categoryLabel)}`,
            `Sheet: ${toLogValue(sheetName)}`,
            '',
            '--- TONG HOP ---',
            `Tong: ${getSummaryNumber(summary, 'total')}`,
            hasCommit
                ? (queued > 0 ? `Da gui duyet: ${queued}` : `Da luu: ${getSummaryNumber(summary, 'imported')}`)
                : `Co the luu: ${getSavableCount(summary)}`,
            hasCommit ? `Tao moi: ${created}` : null,
            hasCommit ? `Cap nhat: ${updated}` : null,
            `Canh bao: ${getSummaryNumber(summary, 'warnings')}`,
            `Bo qua: ${getSummaryNumber(summary, 'skipped')}`,
            `Loi: ${getSummaryNumber(summary, 'errors')}`,
            '',
            '--- CHI TIET ---',
        ].filter(Boolean);

        if (!rows.length) {
            logLines.push('Khong co dong ket qua.');
        } else {
            rows.forEach((item, index) => {
                logLines.push(
                    `${index + 1}. STT=${toLogValue(item?.stt)} | Trang thai=${getResultStatusLabel(item)} | Noi dung=${toLogValue(item?.message)}`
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
            const message = error instanceof Error ? error.message : 'Không thể tải file Excel mẫu.';
            toast.error(message);
        } finally {
            setIsDownloadingTemplate(false);
        }
    };

    const renderSummary = () => {
        const summary = activeResult?.summary;
        if (!summary) return null;

        const summaryItems = hasCommit
            ? [
                ['Tổng', getSummaryNumber(summary, 'total')],
                [getSummaryNumber(summary, 'queued') > 0 ? 'Đã gửi duyệt' : 'Đã lưu', getSummaryNumber(summary, 'queued') || getSummaryNumber(summary, 'imported')],
                ['Tạo mới', getSummaryNumber(summary, 'created')],
                ['Cập nhật', getSummaryNumber(summary, 'updated')],
                ['Bỏ qua', getSummaryNumber(summary, 'skipped')],
                ['Lỗi', getSummaryNumber(summary, 'errors')],
            ]
            : [
                ['Tổng', getSummaryNumber(summary, 'total')],
                ['Hợp lệ', getSummaryNumber(summary, 'valid')],
                ['Có thể lưu', getSavableCount(summary)],
                ['Cảnh báo', getSummaryNumber(summary, 'warnings')],
                ['Bỏ qua', getSummaryNumber(summary, 'skipped')],
                ['Lỗi', getSummaryNumber(summary, 'errors')],
            ];

        return (
            <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
                {summaryItems.map(([label, value], index) => (
                    <Col xs={12} sm={8} md={4} key={index}>
                        <Card 
                            size="small" 
                            style={{ 
                                textAlign: 'center', 
                                backgroundColor: 'var(--bg-surface-soft)', 
                                border: '1px solid var(--border-color)',
                                height: '100%',
                            }}
                            bodyStyle={{ padding: '12px 8px' }}
                        >
                            <Text type="secondary" style={{ fontSize: 12 }}>{label}</Text>
                            <Title level={4} style={{ margin: 0, marginTop: 4, color: '#1890ff' }}>{value}</Title>
                        </Card>
                    </Col>
                ))}
            </Row>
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

    const footer = (
        <Flex justify="space-between" align="center" style={{ width: '100%' }}>
            <Button icon={<FileTextOutlined />} onClick={handleExportLog} disabled={!canExportLog}>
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
            width={820}
            maskClosable={!isLoading}
        >
            <Flex vertical gap={16}>
                <Alert type="info" showIcon message={QUESTION_IMPORT_HINT} style={{ marginBottom: 8 }} />

                {/* Đồng bộ Dark Theme: Sử dụng biến màu nền và viền thay cho màu cứng */}
                <Flex vertical gap={16} style={{ backgroundColor: 'var(--bg-surface)', padding: 16, borderRadius: 8, border: '1px solid var(--border-color)' }}>
                    <Flex vertical gap={4}>
                        <Text strong>Danh mục câu hỏi</Text>
                        <Select
                            options={categoryOptions}
                            value={category || undefined}
                            placeholder="Chọn danh mục câu hỏi"
                            onChange={handleCategoryChange}
                            disabled={hasPreview && !hasCommit}
                            style={{ width: '100%' }}
                        />
                    </Flex>

                    <Flex vertical gap={4}>
                        <Text strong>Chọn file dữ liệu</Text>
                        <UploadField
                            value={selectedFile}
                            onFileChange={handleFileChange}
                            accept={QUESTION_IMPORT_ACCEPT}
                            disabled={hasPreview && !hasCommit}
                            dragger
                            buttonLabel={selectedFile?.name || 'Kéo thả hoặc chọn file import'}
                        />
                    </Flex>

                    {availableSheets.length > 0 && (
                        <Flex vertical gap={4}>
                            <Text strong>Sheet dữ liệu</Text>
                            <Select
                                options={sheetOptions}
                                value={selectedSheetName || undefined}
                                placeholder="Chọn sheet dữ liệu"
                                onChange={handleSheetChange}
                                disabled={hasCommit}
                                style={{ width: '100%' }}
                            />
                        </Flex>
                    )}

                    <Alert
                        type="warning"
                        showIcon
                        message="Cấu trúc file cần có các cột STT, Câu Hỏi, Đáp án, Đáp án đúng, Giải thích, Sửa đổi, Ưu tiên, Chuyên đề, Import, Status."
                    />

                    <div>
                        <Button
                            icon={<DownloadOutlined />}
                            onClick={handleDownloadTemplate}
                            loading={isDownloadingTemplate}
                        >
                            Tải file Excel mẫu
                        </Button>
                    </div>
                </Flex>

                {activeResult?.summary && (
                    <>
                        <Divider style={{ margin: '8px 0' }} />
                        <Flex vertical gap={16}>
                            {renderSummary()}

                            <List
                                size="small"
                                bordered
                                locale={{ emptyText: 'Chưa có dữ liệu quét.' }}
                                dataSource={Array.isArray(activeResult.results) ? activeResult.results : []}
                                style={{ maxHeight: 300, overflowY: 'auto', backgroundColor: 'var(--bg-surface)' }}
                                renderItem={(item, index) => (
                                    <List.Item>
                                        <Space align="start" size={16}>
                                            <div style={{ minWidth: 50, whiteSpace: 'nowrap' }}>
                                                <Text strong>{toLogValue(item?.stt || index + 1)}.</Text>
                                            </div>
                                            <div style={{ minWidth: 100 }}>
                                                <StatusTag status={getResultStatusValue(item)} label={getResultStatusLabel(item)} />
                                            </div>
                                            <Text type="secondary">{item?.message || 'Không có ghi chú.'}</Text>
                                        </Space>
                                    </List.Item>
                                )}
                            />
                        </Flex>
                    </>
                )}

                {shouldShowConfirmBox && (
                    <Alert
                        type="warning"
                        showIcon
                        message={`Xác nhận lưu ${savableCount} câu hỏi có thể lưu?`}
                        action={(
                            <Space>
                                <Button size="small" onClick={() => setShowConfirmSave(false)} disabled={isLoading}>
                                    Hủy
                                </Button>
                                <Button size="small" type="primary" loading={isLoading} onClick={handleConfirmSave}>
                                    {`Xác nhận lưu ${savableCount} câu`}
                                </Button>
                            </Space>
                        )}
                        style={{ marginTop: 8 }}
                    />
                )}
            </Flex>
        </FormModal>
    );
};

export default QuestionImportModal;
