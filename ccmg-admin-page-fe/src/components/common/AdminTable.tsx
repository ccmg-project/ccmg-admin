import React from 'react';
import { Empty, Table, type TableProps } from 'antd';

type AdminTableProps<RecordType extends object> = TableProps<RecordType> & {
  emptyText?: React.ReactNode;
  wrapperClassName?: string;
};

const DEFAULT_ROW_KEY = 'id';

// Bảng dữ liệu dùng chung cho các trang quản trị, mặc định tắt pagination nội bộ để dùng chung Pagination hiện có.
const AdminTable = <RecordType extends object>({
  emptyText = 'Không có dữ liệu.',
  wrapperClassName = '',
  rowKey = DEFAULT_ROW_KEY,
  pagination = false,
  locale,
  ...tableProps
}: AdminTableProps<RecordType>) => (
  <div className={['admin-table-wrapper', wrapperClassName].filter(Boolean).join(' ')}>
    <Table<RecordType>
      {...tableProps}
      rowKey={rowKey}
      pagination={pagination}
      locale={{
        // Empty state thống nhất giúp các màn list không phải tự viết lại ô rỗng.
        emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />,
        ...locale,
      }}
    />
  </div>
);

export default AdminTable;
