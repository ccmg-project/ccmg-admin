import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS } from '../../../constants/queryKeys';
import { listApprovalBatches, listApprovalRequests } from 'features/approvals/api/approvalApi';
import type { ApprovalBatchStatus, ApprovalPaginatedData, ApprovalRequestItem, ApprovalRequestStatus, ApprovalViewMode } from '../types';
import useDebounce from '../../../hooks/useDebounce';

const LIMIT = 10;

export const useApprovalList = () => {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<ApprovalViewMode>('batch');
  const [requestStatus, setRequestStatus] = useState<ApprovalRequestStatus>('PENDING');
  const [batchStatus, setBatchStatus] = useState<ApprovalBatchStatus>('');
  const [moduleName, setModuleName] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebounce(searchInput, 300);

  const requestQuery = useQuery({
    queryKey: [
      QUERY_KEYS.APPROVAL_REQUESTS,
      requestStatus,
      moduleName,
      debouncedSearch,
      page,
      LIMIT,
    ],
    queryFn: () =>
      listApprovalRequests({
        status: requestStatus || undefined,
        module: moduleName || undefined,
        search: debouncedSearch || undefined,
        page,
        limit: LIMIT,
      }),
    enabled: viewMode === 'request',
  });

  const batchQuery = useQuery({
    queryKey: [
      QUERY_KEYS.APPROVAL_BATCHES,
      batchStatus,
      moduleName,
      debouncedSearch,
      page,
      LIMIT,
    ],
    queryFn: () =>
      listApprovalBatches({
        status: batchStatus || undefined,
        module: moduleName || undefined,
        search: debouncedSearch || undefined,
        page,
        limit: LIMIT,
      }),
    enabled: viewMode === 'batch',
  });

  const activeQuery = viewMode === 'batch' ? batchQuery : requestQuery;
  const items = activeQuery.data?.items || [];
  const total = Number(activeQuery.data?.total || 0);

  const currentRequestQueryKey = useMemo(
    () => [
      QUERY_KEYS.APPROVAL_REQUESTS,
      requestStatus,
      moduleName,
      debouncedSearch,
      page,
      LIMIT,
    ],
    [debouncedSearch, moduleName, page, requestStatus],
  );

  const refetchApprovalLists = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.APPROVAL_REQUESTS] }),
      queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.APPROVAL_BATCHES] }),
    ]);

    await Promise.all([
      queryClient.refetchQueries({ queryKey: [QUERY_KEYS.APPROVAL_REQUESTS], type: 'active' }),
      queryClient.refetchQueries({ queryKey: [QUERY_KEYS.APPROVAL_BATCHES], type: 'active' }),
    ]);
  };

  const removeRequestRowsFromCurrentCache = (requestIds: string[] = []) => {
    const removableIds = new Set(
      requestIds.map((requestId) => String(requestId || '').trim()).filter(Boolean),
    );
    if (removableIds.size === 0) return;

    queryClient.setQueryData<ApprovalPaginatedData<ApprovalRequestItem>>(
      currentRequestQueryKey,
      (previousData) => {
        if (!previousData || !Array.isArray(previousData.items)) return previousData;

        const nextItems = previousData.items.filter(
          (item) => !removableIds.has(String(item?.requestId || '')),
        );
        const removedCount = previousData.items.length - nextItems.length;
        if (removedCount <= 0) return previousData;

        return {
          ...previousData,
          items: nextItems,
          total: Math.max(Number(previousData.total || 0) - removedCount, 0),
        };
      },
    );
  };

  return {
    viewMode,
    setViewMode,
    requestStatus,
    setRequestStatus,
    batchStatus,
    setBatchStatus,
    moduleName,
    setModuleName,
    searchInput,
    setSearchInput,
    page,
    setPage,
    activeQuery,
    items,
    total,
    LIMIT,
    refetchApprovalLists,
    removeRequestRowsFromCurrentCache,
  };
};
