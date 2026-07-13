import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Input, Space, Flex, Table, Tag, Popconfirm, Typography } from 'antd';
import { PlusOutlined, ReloadOutlined, EditOutlined, DeleteOutlined, CopyOutlined, EyeOutlined } from '@ant-design/icons';
import { toast } from 'react-toastify';
import courseBuilderApi from '../api/courseBuilderApi';
import PageHeader from '../../../components/common/PageHeader';

// Interface dữ liệu dự án trả về từ backend
interface Project {
  _id: string;
  id?: string;
  name: string;
  subdomain?: string;
  status: 'draft' | 'published' | 'archived';
  createdAt: string;
  updatedAt: string;
}

const CourseBuilderDashboard: React.FC = () => {
  const navigate = useNavigate();
  
  // State quản lý danh sách dự án và trạng thái tải dữ liệu
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(false);
  
  // State quản lý phân trang cho Table Ant Design
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 });
  
  // State lưu trữ từ khóa tìm kiếm để lọc danh sách
  const [searchTerm, setSearchTerm] = useState('');

  /**
   * Gọi API lấy danh sách dự án dựa theo phân trang hiện tại.
   * Cập nhật lại state projects và pagination sau khi nhận phản hồi từ Backend.
   * @param page Trang hiện tại cần lấy
   * @param limit Số lượng bản ghi trên mỗi trang
   */
  const fetchProjects = async (page = 1, limit = 10) => {
    setLoading(true);
    try {
      const response: any = await courseBuilderApi.getAll({ page, limit });
      
      if (response && response.data) {
        // Tùy thuộc vào Interceptor của Backend, dữ liệu có thể bị lồng 2 cấp.
        // Ví dụ: response.data = { data: [...], pagination: {...} }
        const innerData = response.data.data || response.data.items;
        const projectsArray = Array.isArray(innerData) 
          ? innerData 
          : (Array.isArray(response.data) ? response.data : []);
          
        // Cập nhật danh sách dự án
        setProjects(projectsArray);
        
        // Đồng bộ hóa thông tin phân trang từ metadata của API
        setPagination({
          current: page,
          pageSize: limit,
          total: response.data?.pagination?.totalItems 
            || response.data?.meta?.totalItems 
            || response.data?.total 
            || projectsArray.length 
            || 0,
        });
      }
    } catch (error: any) {
      console.error('Lỗi khi tải danh sách dự án:', error);
      toast.error('Không thể tải danh sách dự án. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  /**
   * Effect tự động fetch dữ liệu mỗi khi người dùng chuyển trang
   * hoặc thay đổi số lượng bản ghi hiển thị trên một trang.
   */
  useEffect(() => {
    fetchProjects(pagination.current, pagination.pageSize);
  }, [pagination.current, pagination.pageSize]);

  /**
   * Hàm gọi lại API lấy danh sách với tham số phân trang hiện tại.
   * Dùng cho nút "Làm mới" hoặc gọi lại sau khi có thao tác thêm/sửa/xóa thành công.
   */
  const handleRefresh = () => {
    fetchProjects(pagination.current, pagination.pageSize);
  };

  /**
   * Xử lý gọi API xóa dự án theo ID.
   * Sau khi xóa thành công sẽ tự động làm mới danh sách hiển thị.
   * @param id Mã định danh của dự án cần xóa
   */
  const handleDelete = async (id: string) => {
    try {
      await courseBuilderApi.deleteProject(id);
      toast.success('Xóa dự án thành công.');
      handleRefresh(); // Cập nhật lại UI sau khi dữ liệu thay đổi
    } catch (error) {
      console.error('Lỗi khi xóa dự án:', error);
      toast.error('Xóa dự án thất bại. Vui lòng kiểm tra lại.');
    }
  };

  /**
   * Xử lý gọi API sao chép một dự án đang có.
   * Tên bản sao sẽ được tự động thêm hậu tố "(Copy)".
   * @param id Mã định danh của dự án gốc
   * @param name Tên của dự án gốc
   */
  const handleClone = async (id: string, name: string) => {
    try {
      const cloneName = `${name} (Copy)`;
      await courseBuilderApi.cloneProject(id, cloneName);
      toast.success('Sao chép dự án thành công.');
      handleRefresh();
    } catch (error) {
      console.error('Lỗi khi sao chép dự án:', error);
      toast.error('Sao chép dự án thất bại.');
    }
  };

  /**
   * Lọc danh sách dự án dựa trên từ khóa tìm kiếm (chỉ lọc ở phía Client).
   * Do danh sách thường không quá lớn nên việc lọc nội bộ giúp cải thiện trải nghiệm người dùng (nhanh hơn gọi API).
   */
  const filteredProjects = projects.filter((project) =>
    project.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  /**
   * Cấu hình các cột (Columns) cho bảng Ant Design Table.
   * Gồm: Tên, Trạng thái, Tên miền (Subdomain), Thời gian cập nhật và Các nút thao tác.
   */
  const columns = [
    {
      title: 'Tên dự án',
      dataIndex: 'name',
      key: 'name',
      render: (text: string, record: Project) => (
        <Typography.Text strong>{text}</Typography.Text>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => {
        let color = 'default';
        let label = 'Bản nháp';
        
        // Phân loại màu sắc thẻ Tag dựa vào trạng thái hiện tại
        if (status === 'published') {
          color = 'success';
          label = 'Đã xuất bản';
        } else if (status === 'archived') {
          color = 'error';
          label = 'Đã lưu trữ';
        }
        
        return <Tag color={color}>{label}</Tag>;
      },
    },
    {
      title: 'Subdomain',
      dataIndex: 'subdomain',
      key: 'subdomain',
      render: (text: string) => text ? <Tag color="blue">{text}</Tag> : '-',
    },
    {
      title: 'Cập nhật lần cuối',
      dataIndex: 'updatedAt',
      key: 'updatedAt',
      render: (date: string) => new Date(date).toLocaleString('vi-VN'),
    },
    {
      title: 'Hành động',
      key: 'action',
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
                onClick={() => window.open(`http://${record.subdomain}.localhost:5173`, '_blank')}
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
    <div style={{ padding: '24px' }}>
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
              onClick={() => navigate('/course-builder/editor')}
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
            ...pagination,
            onChange: (page, pageSize) => {
              setPagination((prev) => ({ ...prev, current: page, pageSize }));
            },
            showSizeChanger: true,
            showTotal: (total) => `Tổng cộng ${total} dự án`,
          }}
        />
      </Card>
    </div>
  );
};

export default CourseBuilderDashboard;
