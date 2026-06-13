import React from 'react';
import { SearchOutlined } from '@ant-design/icons';
import { Input, type InputProps } from 'antd';
import './SearchInput.css';

type SearchInputChangeEvent = React.ChangeEvent<HTMLInputElement> | {
  target: {
    value: string;
  };
};

type SearchInputProps = Omit<InputProps, 'value' | 'onChange' | 'placeholder' | 'className'> & {
  value: string;
  onChange: (event: SearchInputChangeEvent) => void;
  placeholder?: string;
  className?: string;
};

const SearchInput = ({
  value,
  onChange,
  placeholder = 'Tìm kiếm...',
  className = '',
  autoFocus = false,
  ...restProps
}: SearchInputProps) => {
  const normalizedClassName = ['global-search-box', className].filter(Boolean).join(' ');

  return (
    <Input
      {...restProps}
      className={normalizedClassName}
      value={value}
      onChange={onChange as InputProps['onChange']}
      placeholder={placeholder}
      autoFocus={autoFocus}
      allowClear
      prefix={<SearchOutlined aria-hidden="true" />}
    />
  );
};

export default SearchInput;
