import React from 'react';
import { Card, Col, Row, Typography } from 'antd';
import type { QuestionImportResult, QuestionImportSummary } from '../../types';
import { getSavableCount, getSummaryNumber } from './import-log.util';

const { Text, Title } = Typography;

type ImportSummaryCardsProps = {
    activeResult: QuestionImportResult | null;
    hasCommit: boolean;
};

/**
 * Hiển thị thống kê số lượng câu hỏi sau khi quét/import.
 */
const ImportSummaryCards = ({ activeResult, hasCommit }: ImportSummaryCardsProps) => {
    const summary = activeResult?.summary;
    if (!summary) return null;

    const summaryItems = hasCommit
        ? [
            ['Tổng', getSummaryNumber(summary, 'total')],
            [getSummaryNumber(summary, 'queued') > 0 ? 'Đã gửi duyệt' : 'Đã lưu', getSummaryNumber(summary, 'queued') || getSummaryNumber(summary, 'imported')],
            ['Tạo mới', getSummaryNumber(summary, 'created')],
            ['Cập nhật', getSummaryNumber(summary, 'updated')],
            ['Bỏ qua', getSummaryNumber(summary, 'skipped')],
            ['Lỗi', getSummaryNumber(summary, 'errors')],
        ]
        : [
            ['Tổng', getSummaryNumber(summary, 'total')],
            ['Hợp lệ', getSummaryNumber(summary, 'valid')],
            ['Có thể lưu', getSavableCount(summary)],
            ['Cảnh báo', getSummaryNumber(summary, 'warnings')],
            ['Bỏ qua', getSummaryNumber(summary, 'skipped')],
            ['Lỗi', getSummaryNumber(summary, 'errors')],
        ];

    return (
        <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
            {summaryItems.map(([label, value], index) => (
                <Col xs={12} sm={8} md={4} key={index}>
                    <Card
                        size="small"
                        style={{
                            textAlign: 'center',
                            backgroundColor: 'var(--bg-surface-soft)',
                            border: '1px solid var(--border-color)',
                            height: '100%',
                        }}
                        bodyStyle={{ padding: '12px 8px' }}
                    >
                        <Text type="secondary" style={{ fontSize: 12 }}>{label}</Text>
                        <Title level={4} style={{ margin: 0, marginTop: 4, color: '#1890ff' }}>{value}</Title>
                    </Card>
                </Col>
            ))}
        </Row>
    );
};

export default ImportSummaryCards;
