import React from 'react';
import { InboxOutlined, UploadOutlined } from '@ant-design/icons';
import { Button, Upload, type UploadProps } from 'antd';

type UploadFieldProps = Omit<UploadProps, 'beforeUpload' | 'onChange' | 'fileList'> & {
  value?: File | null;
  onFileChange?: (file: File | null) => void;
  buttonLabel?: React.ReactNode;
  dragger?: boolean;
};

const buildFileList = (file?: File | null): UploadProps['fileList'] => (
  file
    ? [{
      uid: file.name,
      name: file.name,
      status: 'done',
    }]
    : []
);

// Upload không tự gửi file; service của từng module chịu trách nhiệm gọi đúng API backend.
const UploadField = ({
  value = null,
  onFileChange,
  buttonLabel = 'Chọn file',
  dragger = false,
  maxCount = 1,
  ...uploadProps
}: UploadFieldProps) => {
  const commonUploadProps: UploadProps = {
    ...uploadProps,
    maxCount,
    fileList: buildFileList(value),
    beforeUpload: (file) => {
      onFileChange?.(file);
      return false;
    },
    onRemove: () => {
      onFileChange?.(null);
      return true;
    },
  };

  if (dragger) {
    return (
      <Upload.Dragger {...commonUploadProps}>
        <p className="ant-upload-drag-icon">
          <InboxOutlined />
        </p>
        <p className="ant-upload-text">{buttonLabel}</p>
      </Upload.Dragger>
    );
  }

  return (
    <Upload {...commonUploadProps}>
      <Button icon={<UploadOutlined />}>{buttonLabel}</Button>
    </Upload>
  );
};

export default UploadField;
