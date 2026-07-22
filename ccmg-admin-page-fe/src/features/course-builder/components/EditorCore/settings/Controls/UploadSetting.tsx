import { useEffect, useState } from "react";
import {
  Button,
  message,
  Tooltip,
  Typography,
  Upload,
} from "antd";
import {
  Eye,
  Link,
  Trash2,
  Upload as UploadIcon,
} from "lucide-react";

import uploadApi from "../../../../api/courseBuilderApi";
import { useData } from "../../contexts/dataContextState";
import { parseText } from "../../utils/textParser";
import { VariableInputSetting } from "./VariableInputSetting";

const { Text } = Typography;

type ImageUploadSettingProps = {
  label?: string;
  value: string;
  onChange: (url: string) => void;
  onFileSelect?: (file: File) => void;
};

type UploadFileResponse = {
  success?: boolean;
  data?: {
    url?: string;
  };
  message?: string;
};

export const ImageUploadSetting = ({
  label,
  value,
  onChange,
  onFileSelect,
}: ImageUploadSettingProps) => {
  // State để toggle giữa chế độ xem Input URL
  const [showUrlInput, setShowUrlInput] = useState(false);
  // Get user data
  const userData = useData();
  const previewUrl = parseText(value, userData);

  const handleUpload = async (file: File) => {
    // 1. Validate File
    const isImage = file.type.startsWith("image/");
    if (!isImage) {
      message.error("Chỉ chấp nhận file ảnh!");
      return Upload.LIST_IGNORE;
    }

    const isLt5M = file.size / 1024 / 1024 < 5;
    if (!isLt5M) {
      message.error("Ảnh phải nhỏ hơn 5MB!");
      return Upload.LIST_IGNORE;
    }

    // 2. Upload API Call
    try {
      const hide = message.loading("Đang tải ảnh lên...", 0);
      const res = await uploadApi.uploadFile(file) as UploadFileResponse;
      hide();

      if (res && res.success && res.data?.url) {
        onChange(res.data.url);
        setShowUrlInput(false);
        if (onFileSelect) {
          onFileSelect(file);
        }
        message.success("Upload thành công!");
      } else {
        message.error(
          "Upload thất bại: " + (res?.message || "Lỗi không xác định")
        );
      }
    } catch (error) {
      message.destroy();
      message.error("Lỗi kết nối server!");
      console.error("Upload error:", error);
    }

    return false; // Prevent AntD auto upload
  };

  // Cleanup Blob URL để tránh leak memory
  useEffect(() => {
    return () => {
      if (value && value.startsWith("blob:")) {
        URL.revokeObjectURL(value);
      }
    };
  }, [value]);

  return (
    <div className="mb-4">
      <style>
        {`
          /* Class mặc định của Antd Color Picker Popup */
          .ant-upload.ant-upload-select {
            display:block !important;
          }
        `}
      </style>
      {/* HEADER: Label + Toggle URL Button */}
      <div className="flex justify-between items-center mb-2">
        {label && (
          <Text className="text-xs font-semibold text-gray-700 min-w-[80px] flex-shrink-0">
            {label}
          </Text>
        )}
        {/* Nút bật/tắt nhập link thủ công */}
        <Tooltip title="Nhập URL ảnh">
          <button
            onClick={() => setShowUrlInput(!showUrlInput)}
            className={`p-1 rounded transition-colors ${
              showUrlInput
                ? "bg-blue-100 text-blue-600"
                : "text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            }`}
          >
            <Link size={14} />
          </button>
        </Tooltip>
      </div>

      {/* BODY */}
      <div className="space-y-2">
        {showUrlInput && (
          <VariableInputSetting
            layout="vertical"
            label="URL / Variable"
            value={value}
            onChange={(val) => onChange(val)}
            placeholder="https://... or {{variable}}"
          />
        )}

        {!value ? (
          <Upload
            beforeUpload={handleUpload}
            showUploadList={false}
            accept="image/*"
            maxCount={1}
            className="block w-full"
          >
            <div className="border border-dashed border-gray-300 rounded-md p-4 hover:border-blue-400 hover:bg-blue-50/30 transition-all cursor-pointer bg-gray-50 flex flex-col items-center justify-center gap-2 group">
              <div className="w-10 h-10 rounded-full bg-white border border-gray-100 shadow-sm flex items-center justify-center group-hover:scale-110 transition-transform">
                <UploadIcon size={18} className="text-blue-500" />
              </div>
              <div className="text-center">
                <span className="text-xs font-medium text-gray-600">
                  Click to upload
                </span>
                <span className="text-[10px] text-gray-400 block mt-0.5">
                  SVG, PNG, JPG (max 5MB)
                </span>
              </div>
            </div>
          </Upload>
        ) : (
          <div className="relative group border border-gray-200 rounded-md overflow-hidden bg-white shadow-sm">
            <div className="absolute inset-0 bg-[url('https://t3.ftcdn.net/jpg/03/65/62/59/360_F_365625906_6QO45la7Z4k1a7A8d7a1.jpg')] opacity-10 bg-repeat bg-[length:10px_10px]"></div>

            {/* Ảnh Preview */}
            <div className="h-32 w-full flex items-center justify-center bg-gray-50/50 relative z-10">
              <img
                src={previewUrl}
                alt="Preview"
                className="max-w-full max-h-full object-contain"
              />
            </div>

            {/* Action Overlay (Hiện khi Hover) */}
            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 z-20 backdrop-blur-[2px]">
              <Upload
                beforeUpload={handleUpload}
                showUploadList={false}
                accept="image/*"
                maxCount={1}
              >
                <Tooltip title="Thay ảnh">
                  <Button
                    type="default"
                    shape="circle"
                    icon={<UploadIcon size={14} />}
                    size="small"
                    className="border-none bg-white/90 hover:bg-white text-gray-700"
                  />
                </Tooltip>
              </Upload>

              {/* Nút Xem Full (Optional) */}
              <Tooltip title="Xem ảnh">
                <Button
                  type="default"
                  shape="circle"
                  icon={<Eye size={14} />}
                  size="small"
                  className="border-none bg-white/90 hover:bg-white text-gray-700"
                  onClick={() => window.open(previewUrl, "_blank")}
                />
              </Tooltip>

              {/* Nút Xóa */}
              <Tooltip title="Xóa ảnh">
                <Button
                  danger
                  type="primary"
                  shape="circle"
                  icon={<Trash2 size={14} />}
                  size="small"
                  onClick={() => onChange("")}
                />
              </Tooltip>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
