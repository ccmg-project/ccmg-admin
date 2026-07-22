import React from 'react';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  List,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
  Upload,
  type UploadProps,
} from 'antd';
import { DownloadOutlined, FileExcelOutlined, UploadOutlined } from '@ant-design/icons';
import { toast } from 'react-toastify';
import { downloadDictionaryImportTemplate } from 'features/dictionaries/api/dictionaryApi';
import type {
  DictionaryImportConfirmResult,
  DictionaryImportPreviewResult,
  DictionaryImportRowResult,
  DictionaryImportSummary,
  DictionaryStatus,
} from '../../types';

const IMPORT_ACCEPT = '.xlsx,.xls,.xlsm,.xlsb,.csv,.tsv,.ods';
const IMPORT_HINT = 'Hỗ trợ .xlsx, .xls, .xlsm, .xlsb, .csv, .tsv, .ods';
const EMPTY_LOG_VALUE = '-';

const STATUS_LABELS: Record<DictionaryStatus, string> = {
  ok: 'OK',
  warning: 'Cảnh báo',
  error: 'Lỗi',
  skip: 'Bỏ qua',
};

const STATUS_TAG_COLORS: Record<DictionaryStatus, string> = {
  ok: 'success',
  warning: 'warning',
  error: 'error',
  skip: 'default',
};

type DictionaryImportModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onPreview: (file: File | null, sheetName?: string) => Promise<void> | void;
  onConfirm: (previewId: string) => Promise<void> | void;
  isLoading?: boolean;
  previewResult?: DictionaryImportPreviewResult | null;
  commitResult?: DictionaryImportConfirmResult | null;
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
  return `import_dictionary_${day}_${month}_${year}_${time}.log`;
};

const downloadLogFile = (content: string, fileName: string) => {
  // BOM giúp Notepad/Windows đọc tiếng Việt trong file log ổn định.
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

const getStatusLabel = (status?: string) => {
  const normalizedStatus = String(status || 'ok') as DictionaryStatus;
  return STATUS_LABELS[normalizedStatus] || STATUS_LABELS.ok;
};

const getStatusColor = (status?: string) => {
  const normalizedStatus = String(status || 'ok') as DictionaryStatus;
  return STATUS_TAG_COLORS[normalizedStatus] || STATUS_TAG_COLORS.ok;
};

const getSummaryNumber = (summary: DictionaryImportSummary | undefined, key: keyof DictionaryImportSummary) => (
  Number(summary?.[key] || 0)
);

const buildSummaryItems = ({
  summary,
  hasCommit,
}: {
  summary?: DictionaryImportSummary;
  hasCommit: boolean;
}) => {
  if (!summary) return [];

  const queued = getSummaryNumber(summary, 'queued');
  const imported = getSummaryNumber(summary, 'imported');

  // Summary được chuẩn hóa ở một nơi để phần preview và commit hiển thị nhất quán.
  return [
    { label: 'Tổng', value: getSummaryNumber(summary, 'total') },
    hasCommit
      ? { label: queued > 0 ? 'Đã gửi duyệt' : 'Đã lưu', value: queued > 0 ? queued : imported }
      : { label: 'Có thể lưu', value: Number(summary.savable ?? summary.valid ?? 0) },
    { label: 'Tạo mới', value: getSummaryNumber(summary, 'created'), hidden: !hasCommit },
    { label: 'Cập nhật', value: getSummaryNumber(summary, 'updated'), hidden: !hasCommit },
    { label: 'Cảnh báo', value: getSummaryNumber(summary, 'warnings') },
    { label: 'Bỏ qua', value: getSummaryNumber(summary, 'skipped') },
    { label: 'Lỗi', value: getSummaryNumber(summary, 'errors') },
  ].filter((item) => !item.hidden);
};

const DictionaryImportModal = ({
  isOpen,
  onClose,
  onPreview,
  onConfirm,
  isLoading = false,
  previewResult = null,
  commitResult = null,
  onResetResult = null,
}: DictionaryImportModalProps) => {
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [selectedSheetName, setSelectedSheetName] = React.useState('');
  const [showConfirmSave, setShowConfirmSave] = React.useState(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = React.useState(false);

  const hasPreview = Boolean(previewResult?.previewId);
  const hasCommit = typeof commitResult?.summary?.imported === 'number' || typeof commitResult?.summary?.queued === 'number';
  const activeResult = React.useMemo(
    () => (hasCommit ? commitResult : hasPreview ? previewResult : null),
    [commitResult, hasCommit, hasPreview, previewResult]
  );
  const availableSheets = React.useMemo(
    () => (Array.isArray(previewResult?.availableSheets) ? previewResult.availableSheets : []),
    [previewResult?.availableSheets]
  );
  const selectedSheetFromResult = previewResult?.selectedSheet || '';
  const needsRescanForSheet = Boolean(
    hasPreview &&
      !hasCommit &&
      selectedSheetName &&
      selectedSheetFromResult &&
      selectedSheetName !== selectedSheetFromResult
  );
  const savableCount = Number(previewResult?.summary?.savable ?? previewResult?.summary?.valid ?? 0);
  const noValidRows = hasPreview && !hasCommit && savableCount === 0;
  const canExportLog = Boolean(activeResult?.summary);
  const shouldShowConfirmBox =
    hasPreview && !hasCommit && !needsRescanForSheet && !noValidRows && showConfirmSave;
  const resultRows = Array.isArray(activeResult?.results) ? activeResult.results : [];

  React.useEffect(() => {
    if (!isOpen) return;

    // Mỗi lần mở modal bắt đầu từ trạng thái chọn file sạch để tránh dùng nhầm preview cũ.
    setSelectedFile(null);
    setSelectedSheetName('');
    setShowConfirmSave(false);
  }, [isOpen]);

  React.useEffect(() => {
    if (!hasPreview || !availableSheets.length) return;

    // Khi backend trả danh sách sheet, chọn sheet đã scan để người dùng thấy đúng ngữ cảnh preview.
    if (!selectedSheetName || !availableSheets.includes(selectedSheetName)) {
      setSelectedSheetName(selectedSheetFromResult || availableSheets[0]);
    }
  }, [availableSheets, hasPreview, selectedSheetFromResult, selectedSheetName]);

  const resetImportState = ({ clearFile = false } = {}) => {
    if (typeof onResetResult === 'function') onResetResult();
    setSelectedSheetName('');
    setShowConfirmSave(false);

    if (clearFile) {
      setSelectedFile(null);
    }
  };

  const handleBeforeUpload: UploadProps['beforeUpload'] = (file) => {
    const nextFile = file as File;
    setSelectedFile(nextFile);
    setSelectedSheetName('');
    setShowConfirmSave(false);
    if (typeof onResetResult === 'function') onResetResult();

    // Không upload tự động; file chỉ được gửi khi người dùng bấm quét.
    return false;
  };

  const handleMainAction = async () => {
    if (hasCommit) {
      resetImportState({ clearFile: true });
      return;
    }

    if (!hasPreview || needsRescanForSheet) {
      setShowConfirmSave(false);
      await onPreview(selectedFile, selectedSheetName);
      return;
    }

    if (noValidRows) {
      resetImportState();
      return;
    }

    setShowConfirmSave(true);
  };

  const handleConfirmSave = async () => {
    if (!previewResult?.previewId || hasCommit || noValidRows) return;

    await onConfirm(previewResult.previewId);
    setShowConfirmSave(false);
  };

  const handleExportLog = () => {
    if (!canExportLog) return;

    const summary = activeResult?.summary || {};
    const sheetName = hasCommit
      ? selectedSheetFromResult || selectedSheetName
      : activeResult?.selectedSheet || selectedSheetName;
    const queued = Number(summary.queued || 0);
    const imported = Number(summary.imported || 0);
    const created = Number(summary.created || 0);
    const updated = Number(summary.updated || 0);

    // Nội dung log giữ ASCII để dễ đọc ở nhiều môi trường, còn BOM xử lý tương thích tiếng Việt khi cần.
    const logLines = [
      '=== NHAT KY IMPORT TU DIEN ===',
      `Thoi gian: ${new Date().toLocaleString('vi-VN')}`,
      `Trang thai: ${hasCommit ? (queued > 0 ? 'Da gui duyet' : 'Da luu vao he thong') : 'Da quet va kiem tra'}`,
      `Sheet: ${toLogValue(sheetName)}`,
      '',
      '--- TONG HOP ---',
      `Tong: ${Number(summary.total || 0)}`,
      hasCommit ? (queued > 0 ? `Da gui duyet: ${queued}` : `Da luu: ${imported}`) : `Co the luu: ${Number(summary.savable ?? summary.valid ?? 0)}`,
      hasCommit ? `Tao moi: ${created}` : null,
      hasCommit ? `Cap nhat: ${updated}` : null,
      `Canh bao: ${Number(summary.warnings || 0)}`,
      `Bo qua: ${Number(summary.skipped || 0)}`,
      `Loi: ${Number(summary.errors || 0)}`,
      '',
      '--- CHI TIET ---',
    ].filter(Boolean) as string[];

    if (!resultRows.length) {
      logLines.push('Khong co dong ket qua.');
    } else {
      resultRows.forEach((item: DictionaryImportRowResult, index) => {
        logLines.push(
          `${index + 1}. STT=${toLogValue(item?.stt)} | Trang thai=${getStatusLabel(item?.status)} | Noi dung=${toLogValue(item?.message)}`
        );
      });
    }

    downloadLogFile(logLines.join('\n'), getLogFileName());
  };

  const handleDownloadTemplate = async () => {
    setIsDownloadingTemplate(true);
    try {
      await downloadDictionaryImportTemplate();
      toast.success('Đã tải file Excel mẫu.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể tải file Excel mẫu.';
      toast.error(message);
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const actionLabel = hasCommit
    ? 'Quét file mới'
    : needsRescanForSheet
      ? 'Quét sheet đã chọn'
      : noValidRows
        ? 'Quét file mới'
        : hasPreview
          ? 'Xác nhận lưu thuật ngữ hợp lệ'
          : 'Quét file';

  return (
    <Modal
      open={isOpen}
      title={(
        <Space direction="vertical" size={2}>
          <Typography.Title level={3} style={{ margin: 0 }}>
            Import thuật ngữ từ Excel
          </Typography.Title>
          <Typography.Text type="secondary">{IMPORT_HINT}</Typography.Text>
        </Space>
      )}
      width={920}
      onCancel={onClose}
      footer={(
        <Space wrap>
          <Button onClick={handleExportLog} disabled={!canExportLog}>
            Xuất .log
          </Button>
          <Button onClick={onClose}>
            Đóng
          </Button>
          <Button
            type="primary"
            loading={isLoading}
            onClick={handleMainAction}
            disabled={isLoading || (!hasPreview && !selectedFile)}
          >
            {actionLabel}
          </Button>
        </Space>
      )}
      destroyOnHidden
      maskClosable={!isLoading}
    >
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Card size="small">
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Typography.Text strong>Chọn file dữ liệu</Typography.Text>
            <Upload.Dragger
              accept={IMPORT_ACCEPT}
              beforeUpload={handleBeforeUpload}
              fileList={selectedFile ? [{
                uid: selectedFile.name,
                name: selectedFile.name,
                status: 'done',
              }] : []}
              maxCount={1}
              disabled={hasPreview && !hasCommit}
              onRemove={() => {
                setSelectedFile(null);
                resetImportState();
              }}
            >
              <p className="ant-upload-drag-icon"><UploadOutlined /></p>
              <p className="ant-upload-text">{selectedFile?.name || 'Bấm hoặc kéo file vào đây'}</p>
              <p className="ant-upload-hint">File cần có 2 cột: Thuật ngữ và Nội dung thuật ngữ.</p>
            </Upload.Dragger>

            {availableSheets.length > 0 && (
              <Space direction="vertical" size={6} style={{ width: '100%' }}>
                <Typography.Text strong>Sheet dữ liệu</Typography.Text>
                <Select
                  value={selectedSheetName}
                  options={availableSheets.map((sheetName) => ({
                    label: sheetName,
                    value: sheetName,
                  }))}
                  disabled={hasCommit}
                  onChange={(value) => {
                    setSelectedSheetName(value);
                    setShowConfirmSave(false);
                  }}
                  style={{ width: '100%' }}
                />
              </Space>
            )}

            <Button
              icon={<DownloadOutlined />}
              loading={isDownloadingTemplate}
              onClick={handleDownloadTemplate}
            >
              Tải file Excel mẫu
            </Button>
          </Space>
        </Card>

        {activeResult?.summary && (
          <Card size="small" title="Kết quả xử lý">
            <Space direction="vertical" size={16} style={{ width: '100%' }}>
              <Descriptions
                bordered
                size="small"
                column={{ xs: 1, sm: 2, md: 4 }}
                items={buildSummaryItems({
                  summary: activeResult.summary,
                  hasCommit,
                }).map((item) => ({
                  key: item.label,
                  label: item.label,
                  children: item.value,
                }))}
              />

              <List
                size="small"
                bordered
                locale={{ emptyText: 'Chưa có dữ liệu quét.' }}
                dataSource={resultRows}
                renderItem={(item, index) => (
                  <List.Item>
                    <Space align="start">
                      <FileExcelOutlined />
                      <Typography.Text strong>{item?.stt || index + 1}.</Typography.Text>
                      <Tag color={getStatusColor(item?.status)}>{getStatusLabel(item?.status)}</Tag>
                      <Typography.Text>{item?.message || 'Không có ghi chú.'}</Typography.Text>
                    </Space>
                  </List.Item>
                )}
                style={{ maxHeight: 260, overflow: 'auto' }}
              />
            </Space>
          </Card>
        )}

        {shouldShowConfirmBox && (
          <Alert
            type="info"
            showIcon
            message={`Xác nhận lưu ${savableCount} thuật ngữ có thể lưu?`}
            action={(
              <Space>
                <Button size="small" onClick={() => setShowConfirmSave(false)} disabled={isLoading}>
                  Hủy
                </Button>
                <Button size="small" type="primary" loading={isLoading} onClick={handleConfirmSave}>
                  Xác nhận lưu
                </Button>
              </Space>
            )}
          />
        )}
      </Space>
    </Modal>
  );
};

export default DictionaryImportModal;
