import React, { useState } from "react";
import {
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import {
  Button,
  Card,
  Flex,
  Input,
  Popconfirm,
  Space,
  Table,
  Tag,
  Typography,
} from "antd";
import { useNavigate } from "react-router-dom";

import PageHeader from "../../../components/common/PageHeader";
import CourseBuilderCreateModal from "../components/CourseBuilderCreateModal";
import {
  useCloneCourseBuilderProject,
  useDeleteCourseBuilderProject,
  useGetCourseBuilderProjects,
} from "../index";
import type { DesignType } from "../types/editorDesign";

// Interface dữ liệu dự án trả về từ backend
interface Project {
  _id: string;
  id?: string;
  name: string;
  subdomain?: string;
  status: "draft" | "published" | "archived";
  createdBy?: { _id: string; name: string; email: string };
  createdAt: string;
  updatedAt: string;
}

const CourseBuilderDashboard: React.FC = () => {
  const navigate = useNavigate();
  
  // State quản lý phân trang và tìm kiếm
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10 });
  const [searchTerm, setSearchTerm] = useState("");
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // 1. Data Fetching bằng Custom Hook
  const {
    data: queryData,
    isLoading: loading,
    refetch,
  } = useGetCourseBuilderProjects(pagination.current, pagination.pageSize);

  const projects: Project[] = queryData?.projects || [];
  const totalItems = queryData?.total || 0;

  const handleRefresh = () => {
    refetch();
  };

  // 2. Mutations bằng Custom Hook
  const deleteMutation = useDeleteCourseBuilderProject();
  const cloneMutation = useCloneCourseBuilderProject();

  const handleDelete = (id: string) => deleteMutation.mutate(id);
  const handleClone = (id: string, name: string) =>
    cloneMutation.mutate({ id, name });

  const handleCreateProject = (values: {
    name?: string;
    designType: DesignType;
  }) => {
    navigate("/course-builder/editor", {
      state: {
        projectName: values.name,
        designType: values.designType,
      },
    });
  };

  /**
   * Lọc danh sách dự án dựa trên từ khóa tìm kiếm (chỉ lọc ở phía Client).
   * Do danh sách thường không quá lớn nên việc lọc nội bộ giúp cải thiện trải nghiệm người dùng (nhanh hơn gọi API).
   */
  const filteredProjects = projects.filter((project) =>
    project.name.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  /**
   * Cấu hình các cột (Columns) cho bảng Ant Design Table.
   * Gồm: Tên, Trạng thái, Tên miền (Subdomain), Thời gian cập nhật và Các nút thao tác.
   */
  const columns = [
    {
      title: "Tên dự án",
      dataIndex: "name",
      key: "name",
      render: (text: string, record: Project) => (
        <Typography.Text strong>{text}</Typography.Text>
      ),
    },
    {
      title: "Trạng thái",
      dataIndex: "status",
      key: "status",
      render: (status: string) => {
        let color = "default";
        let label = "Bản nháp";
        
        // Phân loại màu sắc thẻ Tag dựa vào trạng thái hiện tại
        if (status === "published") {
          color = "success";
          label = "Đã xuất bản";
        } else if (status === "archived") {
          color = "error";
          label = "Đã lưu trữ";
        }
        
        return <Tag color={color}>{label}</Tag>;
      },
    },
    {
      title: "Người tạo",
      dataIndex: "createdBy",
      key: "createdBy",
      render: (creator: any) => {
        if (!creator || !creator.name) return <Typography.Text type="secondary">N/A</Typography.Text>;
        return <Typography.Text>{creator.name}</Typography.Text>;
      }
    },
    {
      title: "subdomain",
      dataIndex: "subdomain",
      key: "subdomain",
      render: (text: string) => text ? <Tag color="blue">{text}</Tag> : "-",
    },
    {
      title: "Cập nhật lần cuối",
      dataIndex: "updatedAt",
      key: "updatedAt",
      render: (date: string) => new Date(date).toLocaleString("vi-VN"),
    },
    {
      title: "Hành động",
      key: "action",
      render: (_: any, record: Project) => {
        // Xử lý lấy ID tương thích với cả MongoDB ObjectID (_id) hoặc UUID (id)
        const projectId = record.id || record._id;
        
        return (
          <Space size="middle">
            {/* Nút chuyển hướng sang giao diện Editor */}
            <Button
              type="text"
              icon={<EditOutlined />}
              onClick={() => navigate(`/course-builder/editor/${projectId}`)}
              title="Chỉnh sửa"
            />
            
            {/* Nút xem trực tiếp trang web thật nếu đã có tên miền xuất bản */}
            {record.subdomain && (
              <Button
                type="text"
                icon={<EyeOutlined />}
                onClick={() => window.open(`http://${record.subdomain}.localhost:5173`, "_blank")}
                title="Xem trang thực tế"
              />
            )}
            
            {/* Cảnh báo xác nhận trước khi sao chép để tránh spam dữ liệu */}
            <Popconfirm
              title="Sao chép dự án này?"
              description="Bạn có muốn tạo một bản sao của dự án này không?"
              onConfirm={() => handleClone(projectId, record.name)}
              okText="Đồng ý"
              cancelText="Hủy"
            >
              <Button type="text" icon={<CopyOutlined />} title="Sao chép" />
            </Popconfirm>
            
            {/* Cảnh báo nghiêm ngặt trước khi xóa vĩnh viễn */}
            <Popconfirm
              title="Xóa dự án"
              description="Bạn có chắc chắn muốn xóa dự án này? Thao tác này không thể hoàn tác."
              onConfirm={() => handleDelete(projectId)}
              okText="Xóa"
              cancelText="Hủy"
              okButtonProps={{ danger: true }}
            >
              <Button type="text" danger icon={<DeleteOutlined />} title="Xóa" />
            </Popconfirm>
          </Space>
        );
      },
    },
  ];

  return (
    <div style={{ padding: "24px" }}>
      <PageHeader
        title="Quản Lý Khóa Học (Landing Page)"
        description="Quản lý danh sách các trang giới thiệu khóa học, tạo trang mới hoặc chỉnh sửa các trang đang có."
      />

      <Card bordered={false} style={{ marginBottom: 24, marginTop: 24 }}>
        <Flex gap="middle" wrap="wrap" justify="space-between" align="center">
          <Space wrap size={12}>
            <Input.Search
              allowClear
              placeholder="Tìm kiếm dự án..."
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ width: 300 }}
            />
          </Space>
          <Space wrap size={12}>
            <Button icon={<ReloadOutlined />} onClick={handleRefresh} loading={loading}>
              Làm mới
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setIsCreateModalOpen(true)}
            >
              Tạo Mới Dự Án
            </Button>
          </Space>
        </Flex>
      </Card>

      <Card bordered={false}>
        <Table
          columns={columns}
          dataSource={filteredProjects}
          rowKey={(record) => record.id || record._id}
          loading={loading}
          pagination={{
            current: pagination.current,
            pageSize: pagination.pageSize,
            total: totalItems,
            onChange: (page, pageSize) => {
              setPagination({ current: page, pageSize });
            },
            showSizeChanger: true,
            showTotal: (total) => `Tổng cộng ${total} dự án`,
          }}
        />
      </Card>

      <CourseBuilderCreateModal
        open={isCreateModalOpen}
        onCancel={() => setIsCreateModalOpen(false)}
        onConfirm={handleCreateProject}
      />
    </div>
  );
};

export default CourseBuilderDashboard;



