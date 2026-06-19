export type ApprovalViewMode = 'batch' | 'request';

export type ApprovalRequestStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'APPLIED'
  | 'FAILED'
  | 'REJECTED';

export type ApprovalBatchStatus =
  | ''
  | 'PENDING_ALL'
  | 'PENDING_PARTIAL'
  | 'APPLIED_ALL'
  | 'REJECTED_ALL'
  | 'PARTIAL_DONE';

export type ApprovalOperation = 'CREATE' | 'UPDATE' | 'DELETE';

export type ApprovalActionMode = 'best_effort' | 'strict';

export type ApprovalUserRef = {
  displayName?: string;
  username?: string;
};

export type ApprovalDependencyState = {
  isBlocked?: boolean;
  reason?: string;
};

export type ApprovalRequestItem = {
  requestId?: string;
  module?: string;
  category?: string;
  targetId?: string;
  targetLabel?: string;
  operation?: ApprovalOperation | string;
  status?: ApprovalRequestStatus | string;
  summary?: string;
  createdAt?: string | number | Date;
  requestedBy?: ApprovalUserRef;
  dependencyState?: ApprovalDependencyState;
  apply?: {
    lastError?: string;
  };
  rollback?: {
    status?: string;
    lastError?: string;
  };
  review?: {
    reviewedBy?: ApprovalUserRef;
    reviewedAt?: string | number | Date;
  };
};

export type ApprovalBatchSummary = {
  total?: number;
  createCount?: number;
  updateCount?: number;
  pendingCount?: number;
  appliedCount?: number;
  rejectedCount?: number;
  failedCount?: number;
  skippedCount?: number;
};

export type ApprovalBatchItem = {
  batchId?: string;
  module?: string;
  category?: string;
  fileName?: string;
  sheetName?: string;
  status?: ApprovalBatchStatus | string;
  summary?: ApprovalBatchSummary;
  createdBy?: ApprovalUserRef;
  createdAt?: string | number | Date;
};

export type ApprovalBatchRequestItem = ApprovalRequestItem & {
  batchStt?: string | number | null;
  batchOrder?: string | number | null;
};

export type ApprovalBatchDetail = ApprovalBatchItem & {
  requests?: ApprovalBatchRequestItem[];
};

export type ApprovalPaginatedData<T> = {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type ApprovalBatchActionPayload = {
  mode?: ApprovalActionMode;
  requestIds?: string[];
};

export type ApprovalActionState = {
  canApprove: boolean;
  canReject: boolean;
  canRetry: boolean;
  isBlocked: boolean;
};
