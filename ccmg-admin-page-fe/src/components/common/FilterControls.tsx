import React from 'react';
import { Segmented, Select } from 'antd';

export type FilterOption<Value extends string = string> = {
  label: React.ReactNode;
  value: Value;
  disabled?: boolean;
};

type BaseFilterProps<Value extends string = string> = {
  options: Array<FilterOption<Value>>;
  value: Value;
  onChange: (value: Value) => void;
  className?: string;
  ariaLabel?: string;
};

type FilterSelectProps<Value extends string = string> = BaseFilterProps<Value> & {
  placeholder?: string;
};

// Chuẩn hóa option để các control AntD dùng chung một contract đơn giản.
const normalizeOptions = <Value extends string>(options: Array<FilterOption<Value>>) => (
  options.map((option) => ({
    label: option.label,
    value: option.value,
    disabled: option.disabled,
  }))
);

// Nhóm lựa chọn dạng segment dùng cho các bộ lọc ít giá trị.
export const FilterSegment = <Value extends string = string>({
  options,
  value,
  onChange,
  className = '',
  ariaLabel,
}: BaseFilterProps<Value>) => (
  <Segmented
    aria-label={ariaLabel}
    className={className}
    options={normalizeOptions(options)}
    value={value}
    onChange={(nextValue) => onChange(String(nextValue) as Value)}
  />
);

// Select dùng cho bộ lọc nhiều giá trị để tránh render quá nhiều button.
export const FilterSelect = <Value extends string = string>({
  options,
  value,
  onChange,
  className = '',
  ariaLabel,
  placeholder,
}: FilterSelectProps<Value>) => (
  <Select
    aria-label={ariaLabel}
    className={className}
    options={normalizeOptions(options)}
    placeholder={placeholder}
    value={value}
    onChange={(nextValue) => onChange(String(nextValue) as Value)}
  />
);

export default FilterSegment;
