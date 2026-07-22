import {
  Modal,
  Form,
  Input,
  Button,
  Upload,
  message,
} from "antd";
import type { UploadProps } from "antd";
import { useEffect, useState } from "react";
import { Upload as UploadIcon, Settings } from "lucide-react";
import projectApi from "../../../../api/courseBuilderApi";
import { useData } from "../../contexts/dataContextState";
import type { ApiErrorLike, EditorRecord } from "../../types";

type ProjectSettingsValues = EditorRecord & {
  name?: string;
  title?: string;
  description?: string;
  thumbnail?: string;
};

const getApiErrorMessage = (error: unknown, fallback: string) => {
  const apiError = error as ApiErrorLike;
  return apiError.response?.data?.message || apiError.message || fallback;
};

interface ProjectSettingsModalProps {
  visible: boolean;
  onClose: () => void;
  projectId: string;
  onSuccess?: (updatedData: ProjectSettingsValues) => void;
}

export const ProjectSettingsModal = ({
  visible,
  onClose,
  projectId,
  onSuccess,
}: ProjectSettingsModalProps) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const projectData = useData();

  useEffect(() => {
    if (visible && projectData) {
      form.setFieldsValue({
        name: projectData.name,
        title: projectData.title,
        description: projectData.description,
        thumbnail: projectData.thumbnail,
      });
    }
  }, [visible, projectData, form]);

  const handleUpload: UploadProps["customRequest"] = async (options) => {
    const { file, onSuccess: uploadSuccess, onError } = options;
    setUploading(true);
    try {
      const res = await projectApi.uploadFile(file as File);
      const fileUrl = res?.data?.data?.url || res?.data?.url;
      if (fileUrl) {
        form.setFieldsValue({ thumbnail: fileUrl });
        uploadSuccess?.("ok");
        message.success("Tải ảnh lên thành công");
      } else {
        throw new Error("Không lấy được URL ảnh");
      }
    } catch (error: unknown) {
      onError?.(error instanceof Error ? error : new Error("Lỗi tải ảnh"));
      message.error(getApiErrorMessage(error, "Lỗi tải ảnh"));
    } finally {
      setUploading(false);
    }
  };

  const onFinish = async (values: ProjectSettingsValues) => {
    setLoading(true);
    try {
      await projectApi.updateProject(projectId, values);
      message.success("Cập nhật cài đặt thành công");
      if (onSuccess) {
        onSuccess(values); // Truyền dữ liệu mới ra ngoài để update UI nếu cần
      }
      onClose();
    } catch (error: unknown) {
      message.error(getApiErrorMessage(error, "Có lỗi xảy ra khi lưu"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      title={
        <div className="flex items-center gap-2">
          <Settings size={20} className="text-gray-500" />
          <span>Cài đặt SEO & Dự án</span>
        </div>
      }
      open={visible}
      onCancel={onClose}
      onOk={form.submit}
      confirmLoading={loading}
      okText="Lưu thay đổi"
      cancelText="Hủy"
      width={600}
      centered
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={onFinish}
        className="mt-4"
      >
        <Form.Item
          label="Tên dự án (Nội bộ)"
          name="name"
          rules={[{ required: true, message: "Vui lòng nhập tên dự án" }]}
          extra="Tên dùng để quản lý trong hệ thống, không hiển thị cho người dùng."
        >
          <Input placeholder="Nhập tên dự án..." />
        </Form.Item>

        <div className="border-t border-gray-100 my-6 pt-4">
          <h3 className="text-sm font-semibold text-gray-700 mb-4 uppercase tracking-wider">Thông tin SEO & Mạng xã hội</h3>
          
          <Form.Item
            label="Tiêu đề trang (Title)"
            name="title"
            extra="Tiêu đề xuất hiện trên tab trình duyệt và kết quả tìm kiếm (Google, Facebook, Zalo...)"
          >
            <Input placeholder="Ví dụ: Khóa học Lập trình Web Toàn diện" />
          </Form.Item>

          <Form.Item
            label="Mô tả trang (Description)"
            name="description"
            extra="Đoạn mô tả ngắn hiển thị bên dưới tiêu đề trên Google hoặc khi chia sẻ link."
          >
            <Input.TextArea 
              rows={3} 
              placeholder="Ví dụ: Khóa học giúp bạn nắm vững kiến thức từ cơ bản đến nâng cao..." 
            />
          </Form.Item>

          <Form.Item
            label="Ảnh đại diện (Thumbnail)"
            extra="Hình ảnh hiển thị khi chia sẻ link qua Facebook, Zalo, Telegram..."
          >
            <div className="flex gap-2">
              <Form.Item name="thumbnail" noStyle>
                <Input placeholder="URL hình ảnh hoặc tải lên..." className="flex-1" />
              </Form.Item>
              <Upload
                customRequest={handleUpload}
                showUploadList={false}
                accept="image/*"
              >
                <Button loading={uploading} icon={<UploadIcon size={16} />}>
                  Tải ảnh lên
                </Button>
              </Upload>
            </div>
            
            {/* Preview ảnh thu nhỏ */}
            <Form.Item
              shouldUpdate={(prev, current) => prev.thumbnail !== current.thumbnail}
              noStyle
            >
              {({ getFieldValue }) => {
                const url = getFieldValue("thumbnail");
                if (!url) return null;
                return (
                  <div className="mt-3">
                    <img
                      src={url}
                      alt="Thumbnail preview"
                      className="h-32 object-cover rounded-md border border-gray-200"
                    />
                  </div>
                );
              }}
            </Form.Item>
          </Form.Item>
        </div>
      </Form>
    </Modal>
  );
};
