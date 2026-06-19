import React from 'react';
import { Modal, List, Alert, Typography } from 'antd';

const { Text } = Typography;

/** Props cho modal hiển thị danh sách câu hỏi không tìm thấy khi import DOCX. */
interface ImportErrorModalProps {
  /** Trạng thái hiển thị modal. */
  open: boolean;
  /** Callback đóng modal. */
  onClose: () => void;
  /** Danh sách nội dung câu hỏi không tìm thấy trong ngân hàng dữ liệu. */
  missingQuestions: string[];
}

/**
 * Modal cảnh báo khi import DOCX phát hiện câu hỏi chưa tồn tại trong ngân hàng dữ liệu.
 * Hiển thị danh sách câu hỏi thiếu để người dùng biết cần tạo trước.
 */
const ImportErrorModal: React.FC<ImportErrorModalProps> = ({
  open,
  onClose,
  missingQuestions,
}) => (
  <Modal
    title="Không thể Import"
    open={open}
    onCancel={onClose}
    footer={null}
    width={640}
    centered
  >
    {/* Thông báo tổng quan số lượng câu hỏi thiếu */}
    <Alert
      type="warning"
      showIcon
      style={{ marginBottom: 16 }}
      message={
        <>
          Hệ thống phát hiện <Text strong>{missingQuestions.length} câu hỏi</Text> dưới
          đây CHƯA CÓ trong ngân hàng dữ liệu.
          <br />
          Để đảm bảo tính toàn vẹn, vui lòng tạo trước các câu hỏi này rồi thử lại.
        </>
      }
    />

    {/* Danh sách câu hỏi không tìm thấy, đánh số thứ tự */}
    <List
      size="small"
      bordered
      dataSource={missingQuestions}
      style={{ maxHeight: 400, overflow: 'auto' }}
      renderItem={(item, index) => (
        <List.Item>
          <Text type="secondary" style={{ marginRight: 8 }}>
            {index + 1}.
          </Text>
          <Text>{item}</Text>
        </List.Item>
      )}
    />
  </Modal>
);

export default ImportErrorModal;
