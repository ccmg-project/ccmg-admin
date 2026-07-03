import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
} from 'features/announcements/api/announcementApi';
import useSearch from '../../../hooks/useSearch';
import useClampedPagination from '../../../hooks/useClampedPagination';
import { QUERY_KEYS } from '../../../constants/queryKeys';
import { normalizeSpaces } from '../../../utils/stringUtils';
import { isAnnouncementVisible } from '../utils';
import type { Announcement, AnnouncementFilter } from '../types';

const ITEMS_PER_PAGE = 10;

const normalizeAnnouncementList = (payload: { data?: Announcement[] } | Announcement[]) =>
  Array.isArray(payload) ? payload : payload.data || [];

export const useAnnouncementList = () => {
  const queryClient = useQueryClient();
  const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
  const [filter, setFilter] = useState<AnnouncementFilter>('all');
  const [hasPendingReorder, setHasPendingReorder] = useState(false);

  const { data: announcements = [], isLoading } = useQuery({
    queryKey: [QUERY_KEYS.ANNOUNCEMENTS],
    queryFn: async () => normalizeAnnouncementList(await fetchAnnouncements()),
  });

  const filteredAnnouncements = useMemo(() => {
    const normalizedSearch = normalizeSpaces(debouncedSearchTerm).toLowerCase();

    return announcements.filter((item) => {
      const matchesSearch = normalizeSpaces(item.title || '')
        .toLowerCase()
        .includes(normalizedSearch);
      const visible = isAnnouncementVisible(item);
      const matchesFilter = filter === 'all' || (filter === 'active' ? visible : !visible);

      return matchesSearch && matchesFilter;
    });
  }, [announcements, debouncedSearchTerm, filter]);

  const {
    currentPage,
    setCurrentPage,
    paginatedItems: paginatedAnnouncements,
  } = useClampedPagination(filteredAnnouncements, {
    pageSize: ITEMS_PER_PAGE,
    resetKey: `${filter}|${debouncedSearchTerm}`,
  });

  const isReorderEnabled = filter === 'all' && !debouncedSearchTerm;

  const getCurrentAnnouncements = () =>
    queryClient.getQueryData<Announcement[]>([QUERY_KEYS.ANNOUNCEMENTS]) || [];

  const markPendingReorder = () => {
    const currentAnnouncements = getCurrentAnnouncements();
    const hasChanged = currentAnnouncements.some((item, index) => {
      const currentOrder = Number.isInteger(item.order) ? item.order : 0;
      return Number(currentOrder) !== index + 1;
    });

    setHasPendingReorder(hasChanged);
  };

  const moveRow = (dragIndex: number, hoverIndex: number) => {
    if (!isReorderEnabled) return;

    queryClient.setQueryData<Announcement[]>(
      [QUERY_KEYS.ANNOUNCEMENTS],
      (oldAnnouncements = []) => {
        const nextAnnouncements = [...oldAnnouncements];
        const [draggedItem] = nextAnnouncements.splice(dragIndex, 1);
        nextAnnouncements.splice(hoverIndex, 0, draggedItem);
        return nextAnnouncements;
      },
    );
    setHasPendingReorder(true);
  };

  return {
    queryClient,
    announcements,
    isLoading,
    searchTerm,
    setSearchTerm,
    debouncedSearchTerm,
    filter,
    setFilter,
    filteredAnnouncements,
    paginatedAnnouncements,
    currentPage,
    setCurrentPage,
    isReorderEnabled,
    hasPendingReorder,
    setHasPendingReorder,
    ITEMS_PER_PAGE,
    getCurrentAnnouncements,
    markPendingReorder,
    moveRow,
  };
};
