import React from 'react';
import type { PreviewRecord } from './types';
import { formatFieldLabel, formatValueByField, getRecordEntries } from './approval-format.util';

type PreviewBlockProps = {
    title: string;
    record?: PreviewRecord | null;
};

/**
 * Hiển thị khối nội dung dữ liệu (Trước/Sau thay đổi) trong màn hình duyệt.
 */
const ApprovalPreviewBlock = ({ title, record }: PreviewBlockProps) => {
    const entries = getRecordEntries(record);

    return (
        <div className="approval-detail-preview-block">
            <h4>{title}</h4>
            {entries.length === 0 && <div className="approval-detail-empty">Không có dữ liệu.</div>}
            
            {entries.length > 0 && (
                <div className="approval-detail-fields">
                    {entries.map(([field, value]) => {
                        const formattedValue = formatValueByField(field, value);
                        return (
                            <div key={field} className="approval-detail-field-row">
                                <div className="approval-detail-field-label">{formatFieldLabel(field)}</div>
                                <pre className="approval-detail-field-value">{formattedValue}</pre>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default ApprovalPreviewBlock;
