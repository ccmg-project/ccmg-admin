import React from 'react';
import { List, Space, Typography } from 'antd';
import StatusTag from '../../../../components/common/StatusTag';
import type { QuestionImportResult } from '../../types';
import { getResultStatusLabel, getResultStatusValue, toLogValue } from './import-log.util';

// Fix import
const { Text } = Typography;

type ImportResultListProps = {
    activeResult: QuestionImportResult | null;
};

/**
 * Hiển thị danh sách kết quả chi tiết từng câu hỏi.
 */
const ImportResultList = ({ activeResult }: ImportResultListProps) => {
    if (!activeResult?.summary) return null;

    const dataSource = Array.isArray(activeResult.results) ? activeResult.results : [];

    return (
        <List
            size="small"
            bordered
            locale={{ emptyText: 'Chưa có dữ liệu quét.' }}
            dataSource={dataSource}
            style={{ maxHeight: 300, overflowY: 'auto', backgroundColor: 'var(--bg-surface)' }}
            renderItem={(item, index) => (
                <List.Item>
                    <Space align="start" size={16}>
                        <div style={{ minWidth: 50, whiteSpace: 'nowrap' }}>
                            <Text strong>{toLogValue(item?.stt || index + 1)}.</Text>
                        </div>
                        <div style={{ minWidth: 100 }}>
                            <StatusTag status={getResultStatusValue(item)} label={getResultStatusLabel(item)} />
                        </div>
                        <Text type="secondary">{item?.message || 'Không có ghi chú.'}</Text>
                    </Space>
                </List.Item>
            )}
        />
    );
};

export default ImportResultList;
