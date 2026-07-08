import React, { useMemo } from 'react';
import { Alert, Button, Flex, Select, Typography } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import UploadField from '../../../../components/common/UploadField';
import { QUESTION_CATEGORY_OPTIONS, QUESTION_IMPORT_ACCEPT } from '../../constants';

const { Text } = Typography;

type ImportConfigFormProps = {
    category: string;
    selectedFile: File | null;
    selectedSheetName: string;
    availableSheets: string[];
    hasPreview: boolean;
    hasCommit: boolean;
    isDownloadingTemplate: boolean;
    onCategoryChange: (category: string) => void;
    onFileChange: (file: File | null) => void;
    onSheetChange: (sheetName: string) => void;
    onDownloadTemplate: () => void;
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

/**
 * Form cấu hình cơ bản cho chức năng import: chọn file, danh mục, sheet.
 */
const ImportConfigForm = ({
    category,
    selectedFile,
    selectedSheetName,
    availableSheets,
    hasPreview,
    hasCommit,
    isDownloadingTemplate,
    onCategoryChange,
    onFileChange,
    onSheetChange,
    onDownloadTemplate,
}: ImportConfigFormProps) => {
    const categoryOptions = useMemo(buildCategoryOptions, []);
    const sheetOptions = useMemo(() => buildSheetOptions(availableSheets), [availableSheets]);

    return (
        <Flex vertical gap={16} style={{ backgroundColor: 'var(--bg-surface)', padding: 16, borderRadius: 8, border: '1px solid var(--border-color)' }}>
            <Flex vertical gap={4}>
                <Text strong><span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span> Danh mục câu hỏi</Text>
                <Select
                    options={categoryOptions}
                    value={category || undefined}
                    placeholder="Chọn danh mục câu hỏi"
                    onChange={onCategoryChange}
                    disabled={hasPreview && !hasCommit}
                    style={{ width: '100%' }}
                />
            </Flex>

            <Flex vertical gap={4}>
                <Text strong><span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span> Chọn file dữ liệu</Text>
                <UploadField
                    value={selectedFile}
                    onFileChange={onFileChange}
                    accept={QUESTION_IMPORT_ACCEPT}
                    disabled={hasPreview && !hasCommit}
                    dragger
                    buttonLabel={selectedFile?.name || 'Kéo thả hoặc chọn file import'}
                />
            </Flex>

            {availableSheets.length > 0 && (
                <Flex vertical gap={4}>
                    <Text strong><span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span> Sheet dữ liệu</Text>
                    <Select
                        options={sheetOptions}
                        value={selectedSheetName || undefined}
                        placeholder="Chọn sheet dữ liệu"
                        onChange={onSheetChange}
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
                    onClick={onDownloadTemplate}
                    loading={isDownloadingTemplate}
                >
                    Tải file Excel mẫu
                </Button>
            </div>
        </Flex>
    );
};

export default ImportConfigForm;
