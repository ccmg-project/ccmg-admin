import {
  BellOutlined,
  CalendarOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons';
import type { AnnouncementType } from './types';

export const ANNOUNCEMENT_TYPES = {
  EXAM: 'exam',
  NEWS: 'news',
  SYSTEM: 'system',
} as const;

export const ANNOUNCEMENT_TYPE_OPTIONS: Array<{
  label: string;
  value: AnnouncementType;
}> = [
  { label: 'Tin tức', value: ANNOUNCEMENT_TYPES.NEWS },
  { label: 'Lịch thi', value: ANNOUNCEMENT_TYPES.EXAM },
  { label: 'Hệ thống', value: ANNOUNCEMENT_TYPES.SYSTEM },
];

export const ANNOUNCEMENT_TYPE_META: Record<
  AnnouncementType,
  {
    label: string;
    color: string;
    icon: typeof InfoCircleOutlined;
  }
> = {
  [ANNOUNCEMENT_TYPES.EXAM]: {
    label: 'Lịch thi',
    color: 'purple',
    icon: CalendarOutlined,
  },
  [ANNOUNCEMENT_TYPES.NEWS]: {
    label: 'Tin tức',
    color: 'green',
    icon: InfoCircleOutlined,
  },
  [ANNOUNCEMENT_TYPES.SYSTEM]: {
    label: 'Hệ thống',
    color: 'gold',
    icon: BellOutlined,
  },
};
