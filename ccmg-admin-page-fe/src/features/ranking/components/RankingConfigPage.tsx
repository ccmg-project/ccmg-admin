import React, { useEffect, useState } from 'react';
import { Tabs, Form, Button, Spin, theme, Space } from 'antd';
import { SaveOutlined, ReloadOutlined } from '@ant-design/icons';
import { toast } from 'react-toastify';
import PageHeader from '../../../components/common/PageHeader';
import { getRankingConfig, updateRankingConfig, RankingConfigData } from 'features/ranking/api/rankingApi';
import { TierConfigTab } from './RankingConfigTabs/TierConfigTab';
import { PointRulesTab } from './RankingConfigTabs/PointRulesTab';
import { GeneralConfigTab } from './RankingConfigTabs/GeneralConfigTab';

type RankingConfigFormData = RankingConfigData & { tierGroups?: any[] };

const RankingConfigPage: React.FC = () => {
  const [form] = Form.useForm<RankingConfigFormData>();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const { token } = theme.useToken();

  // Hàm tải cấu hình xếp hạng
  const fetchConfig = async () => {
    setIsLoading(true);
    try {
      const config = await getRankingConfig();
      
      // Chuyển đổi mảng tiers phẳng thành các nhóm (tierGroups) để hiển thị trên giao diện
      const groupsMap: Record<string, any> = {};
      const nameMap: Record<string, string> = {
        bronze: 'Đồng (Bronze)',
        silver: 'Bạc (Silver)',
        gold: 'Vàng (Gold)',
        platinum: 'Bạch Kim (Platinum)',
        diamond: 'Kim Cương (Diamond)',
        master: 'Cao Thủ (Master)',
        legend: 'Huyền Thoại (Legend)',
      };

      (config.tiers || []).forEach(tier => {
        const prefix = tier.code.split('_')[0].toLowerCase();
        const groupName = nameMap[prefix] || prefix.toUpperCase();
        
        if (!groupsMap[groupName]) {
          groupsMap[groupName] = { groupName, tiers: [] };
        }
        groupsMap[groupName].tiers.push(tier);
      });

      const tierGroups = Object.values(groupsMap);
      
      form.setFieldsValue({ ...config, tierGroups });
      setIsDirty(false); // Xóa trạng thái thay đổi khi tải dữ liệu mới
    } catch (error: any) {
      toast.error(error.message || 'Lỗi khi tải cấu hình xếp hạng');
    } finally {
      setIsLoading(false);
    }
  };

  // Tải lần đầu
  useEffect(() => {
    fetchConfig();
  }, [form]);

  // Xử lý khi người dùng nhấn Lưu thay đổi
  const handleSave = async (values: any) => {
    setIsSaving(true);
    try {
      // Làm phẳng tierGroups trở lại thành mảng tiers phẳng để gửi lên API
      let flatTiers: any[] = [];
      if (values.tierGroups) {
        flatTiers = values.tierGroups.flatMap((g: any) => g.tiers || []);
      }

      // Tự động sắp xếp các bậc theo Điểm yêu cầu (threshold) và gán lại Thứ tự (order) 
      if (flatTiers.length > 0) {
        flatTiers.sort((a, b) => (a.threshold || 0) - (b.threshold || 0));
        flatTiers.forEach((tier, index) => {
          tier.order = index + 1;
        });
      }

      const payload = { ...values, tiers: flatTiers };
      delete payload.tierGroups;

      await updateRankingConfig(payload);
      toast.success('Cập nhật cấu hình xếp hạng thành công');
      setIsDirty(false); // Lưu thành công thì đưa form về trạng thái chưa sửa
      fetchConfig(); // Tải lại để form cập nhật order mới nhất
    } catch (error: any) {
      toast.error(error.message || 'Lỗi khi lưu cấu hình xếp hạng');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <Spin size="large" />
      </div>
    );
  }

  // Cấu hình các Tabs
  const items = [
    {
      key: 'tiers',
      label: 'Cấp bậc (Tiers)',
      children: <TierConfigTab />,
    },
    {
      key: 'pointRules',
      label: 'Quy tắc cộng điểm',
      children: <PointRulesTab />,
    },
    {
      key: 'general',
      label: 'Cài đặt chung',
      children: <GeneralConfigTab />,
    },
  ];

  return (
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 24 }}>
      <PageHeader
        title="Cấu hình Xếp hạng & Điểm số"
        description="Thiết lập các cấp bậc, điều kiện và quy tắc cộng điểm xếp hạng"
        actions={
          <Space>
            <Button 
              icon={<ReloadOutlined />} 
              onClick={fetchConfig}
              loading={isLoading}
            >
              Làm mới
            </Button>
            <Button 
              type="primary" 
              icon={<SaveOutlined />} 
              loading={isSaving} 
              onClick={() => form.submit()}
              disabled={!isDirty} // Nút chỉ sáng lên khi người dùng có thao tác chỉnh sửa
            >
              Lưu thay đổi
            </Button>
          </Space>
        }
      />

      <Form
        form={form}
        layout="vertical"
        onFinish={handleSave}
        onValuesChange={() => setIsDirty(true)} // Đánh dấu form đã bị thay đổi
      >
        <Tabs 
          defaultActiveKey="tiers" 
          items={items}
          type="card"
        />
      </Form>
    </div>
  );
};

export default RankingConfigPage;
