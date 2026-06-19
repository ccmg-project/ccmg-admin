import { BookOutlined, ThunderboltOutlined } from '@ant-design/icons';
import type { TopicCategory } from './types';

export const TOPIC_CATEGORY_OPTIONS: Array<{
  label: string;
  value: TopicCategory;
  icon: typeof BookOutlined;
}> = [
  {
    label: 'Kiến thức Cơ sở',
    value: 'CO_SO',
    icon: BookOutlined,
  },
  {
    label: 'Kiến thức Chuyên môn',
    value: 'CHUYEN_MON',
    icon: ThunderboltOutlined,
  },
];

export const getTopicCategoryLabel = (category?: string) =>
  TOPIC_CATEGORY_OPTIONS.find((item) => item.value === category)?.label || '--';
