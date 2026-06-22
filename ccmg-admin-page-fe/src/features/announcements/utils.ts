import type { Announcement } from './types';

export const getAnnouncementId = (item: Announcement) => item.id || item._id || '';

export const isAnnouncementVisible = (item: Announcement) =>
  typeof item.effectiveStatus === 'boolean'
    ? item.effectiveStatus
    : item.status === 'active';

export const formatDate = (dateString?: string | null) => {
  if (!dateString) return 'Vĩnh viễn';

  return new Date(dateString).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};
