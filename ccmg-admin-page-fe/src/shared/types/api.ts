export type ApiResponse<T> = {
  message?: string;
  data?: T;
  approvalRequest?: {
    requestId?: string;
    [key: string]: unknown;
  } | null;
};

export type AsyncJobProgress = {
  total?: number;
  processed?: number;
  percent?: number;
  stage?: string;
  detail?: unknown;
};

export type AsyncJobResult<T> = {
  mode?: 'async';
  jobId?: string;
  status?: 'pending' | 'running' | 'completed' | 'failed';
  progress?: AsyncJobProgress | null;
  result?: T | null;
  error?: {
    message?: string;
    status?: number;
  } | null;
};
