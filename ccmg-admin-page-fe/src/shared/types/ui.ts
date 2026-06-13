import type React from 'react';

export type DataActionItem = {
  key: string;
  label: React.ReactNode;
  icon?: React.ReactNode;
  disabled?: boolean;
  visible?: boolean;
  onClick: () => void | Promise<void>;
};
