export type PreviewRecord = Record<string, unknown>;

export type ApprovalDetailRequest = {
    requestId?: string;
    module?: string;
    operation?: string;
    status?: string;
    targetLabel?: string;
    summary?: string;
    dependencyState?: {
        isBlocked?: boolean;
        reason?: string;
    };
    preview?: {
        before?: PreviewRecord | null;
        after?: PreviewRecord | null;
        changedFields?: unknown;
    };
    rollback?: {
        status?: string;
        lastError?: string;
    };
    review?: {
        reviewedBy?: {
            displayName?: string;
            username?: string;
        };
        reviewedAt?: string | number | Date;
    };
};
