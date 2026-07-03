import React from 'react';
import { Form, Input, InputNumber, Button, Card, Typography, Row, Col, Collapse } from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';

const { Text } = Typography;

export const TierConfigTab: React.FC = () => {
  return (
    <Card bordered={false} className="ranking-config-card">
      <div style={{ marginBottom: 24 }}>
        <Typography.Title level={5} style={{ marginTop: 0 }}>Quản lý Cấp bậc (Tiers)</Typography.Title>
        <Text type="secondary">
          Cấu hình danh sách các cấp bậc, thứ tự tăng dần và số điểm cần đạt được để lên cấp.
        </Text>
      </div>

      <Form.List name="tierGroups">
        {(groupFields) => (
          <Collapse 
            defaultActiveKey={groupFields.map(f => f.key)} 
            style={{ marginBottom: 16 }}
            bordered={false}
          >
            {groupFields.map(({ key: groupKey, name: groupName, ...restGroupField }) => (
              <Collapse.Panel 
                key={groupKey} 
                header={
                  <Form.Item {...restGroupField} name={[groupName, 'groupName']} style={{ marginBottom: 0, display: 'inline-block' }}>
                    <Input bordered={false} readOnly style={{ fontWeight: 'bold', pointerEvents: 'none', color: 'inherit', padding: 0 }} />
                  </Form.Item>
                }
              >
                <Form.List name={[groupName, 'tiers']}>
                  {(tierFields, { add: addTier, remove: removeTier }) => (
                    <>
                      {/* Hàng tiêu đề cho danh sách Cấp bậc trong nhóm */}
                      {tierFields.length > 0 && (
                        <Row gutter={16} style={{ marginBottom: 8, fontWeight: 500 }}>
                          <Col span={5}>Mã cấp bậc</Col>
                          <Col span={6}>Tên hiển thị</Col>
                          <Col span={5}>Điểm yêu cầu</Col>
                          <Col span={4}>Thứ tự</Col>
                          <Col span={4}>Thao tác</Col>
                        </Row>
                      )}
                      
                      {tierFields.map(({ key: tierKey, name: tierName, ...restTierField }) => (
                        <Row key={tierKey} gutter={16} align="middle" style={{ marginBottom: 16 }}>
                          <Col span={5}>
                            <Form.Item
                              {...restTierField}
                              name={[tierName, 'code']}
                              rules={[{ required: true, message: 'Nhập mã' }]}
                              style={{ marginBottom: 0 }}
                            >
                              <Input placeholder="VD: bronze" />
                            </Form.Item>
                          </Col>
                          <Col span={6}>
                            <Form.Item
                              {...restTierField}
                              name={[tierName, 'name']}
                              rules={[{ required: true, message: 'Nhập tên' }]}
                              style={{ marginBottom: 0 }}
                            >
                              <Input placeholder="VD: Đồng" />
                            </Form.Item>
                          </Col>
                          <Col span={5}>
                            <Form.Item
                              {...restTierField}
                              name={[tierName, 'threshold']}
                              rules={[{ required: true, message: 'Nhập điểm' }]}
                              style={{ marginBottom: 0 }}
                            >
                              <InputNumber min={0} style={{ width: '100%' }} />
                            </Form.Item>
                          </Col>
                          <Col span={4}>
                            <Form.Item
                              {...restTierField}
                              name={[tierName, 'order']}
                              style={{ marginBottom: 0 }}
                              tooltip="Thứ tự được hệ thống tự động tính toán dựa trên Điểm yêu cầu khi Lưu"
                            >
                              <InputNumber style={{ width: '100%' }} disabled placeholder="Tự động" />
                            </Form.Item>
                          </Col>
                          <Col span={4}>
                            <Button
                              type="text"
                              danger
                              icon={<DeleteOutlined />}
                              onClick={() => removeTier(tierName)}
                            >
                              Xóa
                            </Button>
                          </Col>
                        </Row>
                      ))}
                      
                      <Form.Item style={{ marginBottom: 0 }}>
                        <Button type="dashed" onClick={() => addTier()} block icon={<PlusOutlined />}>
                          Thêm Cấp bậc vào nhóm này
                        </Button>
                      </Form.Item>
                    </>
                  )}
                </Form.List>
              </Collapse.Panel>
            ))}
          </Collapse>
        )}
      </Form.List>
    </Card>
  );
};
