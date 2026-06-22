import { Button, Card, Flex, Input, Select, Space } from 'antd';
import { APPROVAL_VIEW_OPTIONS, BATCH_STATUS_OPTIONS, MODULE_OPTIONS, REQUEST_STATUS_OPTIONS } from '../constants';
import type { ApprovalBatchStatus, ApprovalRequestStatus, ApprovalViewMode } from '../types';

type ApprovalFilterBarProps = {
  viewMode: ApprovalViewMode;
  requestStatus: ApprovalRequestStatus;
  batchStatus: ApprovalBatchStatus;
  moduleName: string;
  searchInput: string;
  isApprovingAll: boolean;
  onViewModeChange: (value: ApprovalViewMode) => void;
  onRequestStatusChange: (value: ApprovalRequestStatus) => void;
  onBatchStatusChange: (value: ApprovalBatchStatus) => void;
  onModuleNameChange: (value: string) => void;
  onSearchInputChange: (value: string) => void;
  onApproveAll: () => void;
};

const ApprovalFilterBar = ({
  viewMode,
  requestStatus,
  batchStatus,
  moduleName,
  searchInput,
  isApprovingAll,
  onViewModeChange,
  onRequestStatusChange,
  onBatchStatusChange,
  onModuleNameChange,
  onSearchInputChange,
  onApproveAll,
}: ApprovalFilterBarProps) => {
  return (
    <Card className="approval-toolbar" bordered={false}>
      <Flex gap="middle" wrap="wrap" justify="space-between" align="center" className="approval-toolbar-content">
        <Space wrap size={12}>
          <Select
            value={viewMode}
            options={APPROVAL_VIEW_OPTIONS}
            onChange={onViewModeChange}
            style={{ minWidth: 150 }}
          />
          {viewMode === 'batch' ? (
            <Select
              value={batchStatus}
              options={BATCH_STATUS_OPTIONS}
              onChange={onBatchStatusChange}
              style={{ minWidth: 150 }}
            />
          ) : (
            <Select
              value={requestStatus}
              options={REQUEST_STATUS_OPTIONS}
              onChange={onRequestStatusChange}
              style={{ minWidth: 150 }}
            />
          )}
          <Select
            value={moduleName}
            options={MODULE_OPTIONS}
            onChange={onModuleNameChange}
            className="approval-module-select"
            style={{ minWidth: 150 }}
          />
          <Input.Search
            allowClear
            value={searchInput}
            className="approval-search-box"
            onChange={(event) => onSearchInputChange(event.target.value)}
            placeholder={
              viewMode === 'batch'
                ? 'Tìm theo batchId, file import, người tạo...'
                : 'Tìm theo requestId, targetId, người tạo...'
            }
          />
        </Space>
        <Space wrap size={12}>
          {viewMode === 'request' && ['PENDING', 'FAILED'].includes(requestStatus) && (
            <Button
              type="primary"
              loading={isApprovingAll}
              onClick={onApproveAll}
            >
              Duyệt tất cả
            </Button>
          )}
        </Space>
      </Flex>
    </Card>
  );
};

export default ApprovalFilterBar;
