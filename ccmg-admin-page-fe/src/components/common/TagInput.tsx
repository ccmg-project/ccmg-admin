import { Select } from 'antd';
import './TagInput.css';

type TagInputProps = {
  value?: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  className?: string;
  isInvalid?: boolean;
};

const normalizeTags = (items: string[] = []) => {
  // Loại bỏ khoảng trắng và tag trùng để dữ liệu form luôn sạch trước khi submit.
  const seen = new Set<string>();

  return items.reduce<string[]>((result, item) => {
    const tag = String(item || '').trim();
    if (!tag || seen.has(tag)) return result;

    seen.add(tag);
    result.push(tag);
    return result;
  }, []);
};

const TagInput = ({
  value = [],
  onChange,
  placeholder,
  className = '',
  isInvalid = false,
}: TagInputProps) => (
  // Select tags hỗ trợ nhập Enter, paste danh sách và xóa tag bằng UI chuẩn của AntD.
  <Select
    mode="tags"
    value={normalizeTags(value)}
    onChange={(nextValue) => onChange(normalizeTags(nextValue))}
    placeholder={placeholder}
    tokenSeparators={[',']}
    className={`tag-input ${isInvalid ? 'is-invalid' : ''} ${className}`.trim()}
    open={false}
    status={isInvalid ? 'error' : undefined}
  />
);

export default TagInput;
