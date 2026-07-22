import {
  Modal,
  Input,
  Button,
  Form,
  message,
  QRCode,
  Tooltip,
  notification,
} from "antd";
import { useEffect, useState } from "react";
import {
  Globe,
  Copy,
  ExternalLink,
  CheckCircle,
  Sparkles,
  Smartphone,
} from "lucide-react";

import projectApi from "../../../../api/courseBuilderApi";
import { getAppConfig } from "config/runtimeConfig";
import type { ApiErrorLike } from "../../types";

interface PublishModalProps {
  visible: boolean;
  onClose: () => void;
  projectId: string;
  initialSubdomain: string;
}

type ApiErrorWithStatus = ApiErrorLike & {
  response?: ApiErrorLike["response"] & {
    status?: number;
  };
};

const getPublishError = (error: unknown): ApiErrorWithStatus =>
  error as ApiErrorWithStatus;

export const PublishModal = ({
  visible,
  onClose,
  projectId,
  initialSubdomain,
}: PublishModalProps) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);
  const [currentSubdomain, setCurrentSubdomain] = useState(initialSubdomain);

  // Domain hệ thống
  const systemDomain = getAppConfig("VITE_SYSTEM_DOMAIN", "lvh.me:5173");

  useEffect(() => {
    if (visible) {
      form.setFieldsValue({ subdomain: initialSubdomain });
      setCurrentSubdomain(initialSubdomain);
    }
  }, [visible, initialSubdomain, form]);

  const handleSubdomainChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCurrentSubdomain(e.target.value);
  };

  const onFinish = async (values: { subdomain: string }) => {
    setLoading(true);
    try {
      const res = await projectApi.publishProject(projectId, values.subdomain);

      const liveUrl =
        res.data?.data?.liveUrl || `https://${values.subdomain}.${systemDomain}`;
      setPublishedUrl(liveUrl); // Chuyển sang màn hình Success
    } catch (error: unknown) {
      const publishError = getPublishError(error);
      const msg = publishError.response?.data?.message || "Có lỗi xảy ra.";

      // Kiểm tra nếu lỗi liên quan đến trùng subdomain (Backend trả về 400)
      if (publishError.response?.status === 400) {
        // Gán lỗi trực tiếp vào ô input "subdomain"
        form.setFields([
          {
            name: "subdomain",
            errors: [msg], // Dòng chữ đỏ sẽ hiện dưới ô input
          },
        ]);
      } else {
        notification.error({
          message: "Lỗi xuất bản",
          description: msg,
        });
      }
    } finally {
      if (!publishedUrl) setLoading(false);
    }
  };

  const previewUrl = `https://${currentSubdomain || "site"}.${systemDomain}`;

  // --- FOOTER ĐỘNG ---
  // Nếu đã publish -> Ẩn footer mặc định để custom UI bên trong
  // Nếu chưa publish -> Hiện nút Hủy/Xuất bản
  const footer = publishedUrl ? null : (
    <div className="flex justify-end gap-3 pt-2">
      <Button key="cancel" size="large" onClick={onClose} disabled={loading}>
        Hủy bỏ
      </Button>
      <Button
        key="submit"
        type="primary"
        size="large"
        loading={loading}
        onClick={form.submit}
        icon={<Sparkles size={18} />}
        className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:shadow-lg transition-all"
      >
        {loading ? "Đang xử lý..." : "Xuất bản ngay"}
      </Button>
    </div>
  );

  return (
    <Modal
      open={visible}
      onCancel={onClose}
      footer={footer}
      destroyOnClose
      centered
      width={publishedUrl ? 600 : 520} // Mở rộng chiều ngang một chút khi hiện kết quả
      zIndex={9999}
      maskClosable={false} // Không cho click ra ngoài khi đang ở màn hình success
      title={
        !publishedUrl && ( // Ẩn title mặc định khi ở màn hình success
          <div className="flex items-center gap-2 py-1 border-b border-gray-100 pb-4 mb-4">
            <div className="p-2 bg-blue-50 rounded-lg">
              <Globe className="text-blue-600" size={20} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-800 m-0 leading-tight">
                Xuất bản Dự án
              </h3>
              <p className="text-xs text-gray-400 font-normal m-0">
                Đưa thiết kế của bạn đến với thế giới
              </p>
            </div>
          </div>
        )
      }
    >
      {!publishedUrl ? (
        <Form
          form={form}
          layout="vertical"
          onFinish={onFinish}
          initialValues={{ subdomain: initialSubdomain }}
          requiredMark={false}
        >
          {/* Browser Mockup */}
          <div className="mb-6 bg-gray-50 rounded-xl p-4 border border-gray-100">
            <div className="flex items-center gap-2 mb-3">
              <div className="flex gap-1.5">
                <div className="w-2.5 h-2.5 rounded-full bg-red-400"></div>
                <div className="w-2.5 h-2.5 rounded-full bg-yellow-400"></div>
                <div className="w-2.5 h-2.5 rounded-full bg-green-400"></div>
              </div>
              <div className="text-[10px] text-gray-400 font-medium ml-2 uppercase tracking-wider">
                Live Preview
              </div>
            </div>
            <div className="bg-white border border-gray-200 rounded-md py-2 px-3 flex items-center gap-2 shadow-sm text-sm text-gray-600 font-mono overflow-hidden">
              <Globe size={14} className="text-gray-400 flex-shrink-0" />
              <span className="truncate">{previewUrl}</span>
            </div>
          </div>

          <Form.Item
            label={
              <span className="font-semibold text-gray-700">
                Địa chỉ trang web (Subdomain)
              </span>
            }
            name="subdomain"
            rules={[
              { required: true, message: "Vui lòng nhập đường dẫn!" },
              {
                pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
                message: "Chỉ chấp nhận chữ thường, số và dấu gạch ngang",
              },
              { min: 3, message: "Tối thiểu 3 ký tự" },
            ]}
          >
            <Input
              size="large"
              prefix={
                <span className="text-gray-400 font-medium select-none">
                  https://
                </span>
              }
              addonAfter={
                <span className="text-gray-500 font-medium select-none">
                  .{systemDomain}
                </span>
              }
              onChange={handleSubdomainChange}
              placeholder="ten-du-an-cua-ban"
              className="font-medium"
            />
          </Form.Item>

          <div className="flex items-start gap-2 text-gray-500 text-xs mt-2 bg-blue-50/50 p-3 rounded-md">
            <div className="mt-0.5 min-w-[16px]">
              <CheckCircle size={14} className="text-blue-500" />
            </div>
            <p>
              Bạn có thể thay đổi địa chỉ này bất cứ lúc nào. Hệ thống sẽ tự
              động cập nhật nội dung mới nhất ngay lập tức.
            </p>
          </div>
        </Form>
      ) : (
        // --- SUCCESS UI ---
        <div className="relative pt-2">
          {/* Nút đóng góc phải */}
          <button
            onClick={onClose}
            className="absolute top-3 right-3 text-gray-400 hover:text-gray-600 p-2 rounded-full hover:bg-gray-100 transition-colors"
          ></button>

          {/* Header Chúc mừng */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-green-100 text-green-600 rounded-full mb-4">
              <CheckCircle size={32} strokeWidth={3} />
            </div>
            <h2 className="text-2xl font-bold text-gray-800 m-0">
              Xuất bản thành công!
            </h2>
            <p className="text-gray-500 mt-2">
              Trang Landing Page của bạn đã sẵn sàng hoạt động.
            </p>
          </div>

          {/* QR Code & Link Action */}
          <div className="flex flex-col md:flex-row gap-6 bg-gray-50 p-6 rounded-2xl border border-gray-100">
            {/* QR Code */}
            <div className="flex flex-col items-center justify-center border-r border-gray-200 pr-6 border-b md:border-b-0 md:border-r pb-6 md:pb-0">
              <div className="bg-white p-2 rounded-lg shadow-sm border border-gray-200">
                <QRCode
                  value={publishedUrl}
                  size={120}
                  iconSize={24}
                  errorLevel="M" // NẾU KHÔNG DÙNG LOGO => errorLevel="M"
                  // Mở rộng để thêm logo công ty
                  // icon="https://gw.alipayobjects.com/zos/rmsportal/KDpgvguMpGfqaHPjicRK.svg"
                />
              </div>
              <div className="flex items-center gap-1 mt-3 text-xs text-gray-500 font-medium">
                <Smartphone size={14} />
                <span>Quét để xem trên mobile</span>
              </div>
            </div>

            {/* Link & Actions */}
            <div className="flex-1 flex flex-col justify-center">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
                Liên kết công khai
              </label>
              <div className="flex items-center gap-2 mb-4">
                <div className="flex-1 bg-white border border-gray-300 text-gray-700 text-sm rounded-lg px-3 py-2.5 truncate font-medium select-all shadow-inner">
                  {publishedUrl}
                </div>
                <Tooltip title="Sao chép">
                  <Button
                    size="large"
                    icon={<Copy size={18} />}
                    onClick={() => {
                      navigator.clipboard.writeText(publishedUrl);
                      message.success("Đã sao chép liên kết!");
                    }}
                  />
                </Tooltip>
              </div>

              {/* Nút truy cập */}
              <Button
                type="primary"
                size="large"
                href={publishedUrl}
                target="_blank"
                icon={<ExternalLink size={18} />}
                className="w-full bg-blue-600 hover:bg-blue-700 h-11 text-base shadow-lg shadow-blue-200"
              >
                Truy cập trang ngay
              </Button>
            </div>
          </div>

          <div className="text-center mt-6">
            <Button
              type="link"
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              Quay lại chỉnh sửa
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};
