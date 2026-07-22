import React, { useCallback, useEffect, useState } from 'react';
import { Tabs, Form, Button, Spin, Space } from 'antd';
import { SaveOutlined, ReloadOutlined } from '@ant-design/icons';
import { toast } from 'react-toastify';
import PageHeader from '../../../components/common/PageHeader';
import { getRankingConfig, updateRankingConfig, RankingConfigData, RankingPointRules } from 'features/ranking/api/rankingApi';
import { TierConfigTab } from './RankingConfigTabs/TierConfigTab';
import { PointRulesTab } from './RankingConfigTabs/PointRulesTab';
import { GeneralConfigTab } from './RankingConfigTabs/GeneralConfigTab';

type TierGroup = {
  groupName: string;
  tiers: RankingConfigData['tiers'];
};

type MockExamMilestone = {
  threshold: number;
  points: number;
};

type LearningStreakMilestone = {
  days: number;
  points: number;
};

type RankingConfigFormData = Omit<RankingConfigData, 'pointRules'> & { 
  tierGroups?: TierGroup[];
  pointRules: RankingPointRules & {
    mockExamMilestonesArray?: MockExamMilestone[];
    learningStreakArray?: LearningStreakMilestone[];
  };
};

const getErrorMessage = (error: unknown, fallback: string) => (
  error instanceof Error ? error.message || fallback : fallback
);

const RankingConfigPage: React.FC = () => {
  const [form] = Form.useForm<RankingConfigFormData>();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  // Hàm tải cấu hình xếp hạng
  const fetchConfig = useCallback(async () => {
    setIsLoading(true);
    try {
      const config = await getRankingConfig();
      
      // Chuyển đổi mảng tiers phẳng thành các nhóm (tierGroups) để hiển thị trên giao diện
      const groupsMap: Record<string, TierGroup> = {};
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
      
      // Chuyển đổi Record<string, number> thành Array<{ threshold: string, points: number }> cho Form.List
      const mockExamMilestonesArray = Object.entries(config.pointRules?.mockExamMilestones || {}).map(([threshold, points]) => ({
        threshold: Number(threshold),
        points: Number(points)
      }));

      const learningStreakArray = Object.entries(config.pointRules?.learningStreak || {}).map(([days, points]) => ({
        days: Number(days),
        points: Number(points)
      }));
      
      form.setFieldsValue({ 
        ...config, 
        tierGroups,
        pointRules: {
          ...config.pointRules,
          mockExamMilestonesArray,
          learningStreakArray
        }
      });
      setIsDirty(false); // Xóa trạng thái thay đổi khi tải dữ liệu mới
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Lỗi khi tải cấu hình xếp hạng'));
    } finally {
      setIsLoading(false);
    }
  }, [form]);

  // Tải lần đầu
  useEffect(() => {
    fetchConfig();
  }, [fetchConfig]);

  // Xử lý khi người dùng nhấn Lưu thay đổi
  const handleSave = async (values: RankingConfigFormData) => {
    setIsSaving(true);
    try {
      // Làm phẳng tierGroups trở lại thành mảng tiers phẳng để gửi lên API
      let flatTiers: RankingConfigData['tiers'] = [];
      if (values.tierGroups) {
        flatTiers = values.tierGroups.flatMap((group) => group.tiers || []);
      }

      // Tự động sắp xếp các bậc theo Điểm yêu cầu (threshold) và gán lại Thứ tự (order) 
      if (flatTiers.length > 0) {
        flatTiers.sort((a, b) => (a.threshold || 0) - (b.threshold || 0));
        flatTiers.forEach((tier, index) => {
          tier.order = index + 1;
        });
      }

      // Chuyển đổi lại Array từ Form.List thành Record<string, number> cho Backend
      const mockExamMilestones = (values.pointRules?.mockExamMilestonesArray || []).reduce<Record<string, number>>((acc, item) => {
        if (item && item.threshold !== undefined) {
          acc[item.threshold.toString()] = item.points || 0;
        }
        return acc;
      }, {});

      const learningStreak = (values.pointRules?.learningStreakArray || []).reduce<Record<string, number>>((acc, item) => {
        if (item && item.days !== undefined) {
          acc[item.days.toString()] = item.points || 0;
        }
        return acc;
      }, {});

      const payload = { 
        ...values, 
        tiers: flatTiers,
        pointRules: {
          ...values.pointRules,
          mockExamMilestones,
          learningStreak
        }
      };
      
      delete payload.tierGroups;
      delete payload.pointRules.mockExamMilestonesArray;
      delete payload.pointRules.learningStreakArray;

      await updateRankingConfig(payload);
      toast.success('Cập nhật cấu hình xếp hạng thành công');
      setIsDirty(false); // Lưu thành công thì đưa form về trạng thái chưa sửa
      fetchConfig(); // Tải lại để form cập nhật order mới nhất
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Lỗi khi lưu cấu hình xếp hạng'));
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
