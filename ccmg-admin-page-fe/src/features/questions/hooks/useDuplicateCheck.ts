import { useState, useEffect } from 'react';
import useDebounce from '../../../hooks/useDebounce';
import { checkDuplicate } from '../../../services/questionApi';

interface DuplicateCheckProps {
  content: string;
  type: string;
  category: string;
  excludeId?: string;
  options?: any[];
}

export const useDuplicateCheck = ({ content, type, category, excludeId, options }: DuplicateCheckProps) => {
  const [isChecking, setIsChecking] = useState(false);
  const [duplicateError, setDuplicateError] = useState('');
  
  const debouncedContent = useDebounce(content, 500);

  useEffect(() => {
    let isCurrentCheck = true;

    const check = async () => {
      // Bỏ qua check nếu nội dung quá ngắn hoặc chưa chọn category
      if (!category || !debouncedContent || debouncedContent.length < 5) {
        setDuplicateError('');
        return;
      }

      setIsChecking(true);
      try {
        const result = await checkDuplicate(
          debouncedContent,
          type,
          category,
          excludeId,
          type === 'multiple-choice' ? options : []
        );

        if (!isCurrentCheck) return;

        if (type === 'essay') {
          setDuplicateError(result?.exists ? (result.message || 'Câu hỏi này đã tồn tại trong hệ thống.') : '');
        } else {
          // Trắc nghiệm chỉ là gợi ý gộp ở client, không chặn submit cứng
          setDuplicateError(''); 
        }
      } catch (err) {
        console.error('Lỗi kiểm tra trùng lặp:', err);
      } finally {
        if (isCurrentCheck) setIsChecking(false);
      }
    };

    check();

    return () => {
      isCurrentCheck = false;
    };
  }, [debouncedContent, type, category, excludeId, options]);

  return { isChecking, duplicateError };
};

export default useDuplicateCheck;
