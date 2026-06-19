import { useCallback, useMemo, useRef } from 'react';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import { toast } from 'react-toastify';
import { apiFetch, handleResponse } from '../../services/apiClient';

type RichTextEditorProps = {
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  height?: number;
};

type UploadImagePayload = {
  url?: string;
  message?: string;
};

const editorFormats = [
  'header',
  'bold',
  'italic',
  'underline',
  'strike',
  'list',
  'bullet',
  'align',
  'link',
  'image',
];

const RichTextEditor = ({
  value = '',
  onChange,
  placeholder = 'Nhập nội dung tại đây...',
  height = 400,
}: RichTextEditorProps) => {
  const quillRef = useRef<ReactQuill | null>(null);

  const imageHandler = useCallback(() => {
    // Tạo input file tạm để dùng luồng chọn ảnh native nhưng không cần render thêm HTML.
    const input = document.createElement('input');
    input.setAttribute('type', 'file');
    input.setAttribute('accept', 'image/*');
    input.click();

    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;

      const formData = new FormData();
      formData.append('image', file);

      try {
        const response = await apiFetch('/v1/admin/upload/image', {
          method: 'POST',
          body: formData,
        });

        const payload = await handleResponse(response);
        const data = (payload?.data || payload) as UploadImagePayload;

        if (!data.url) {
          toast.error(data.message || 'Không nhận được đường dẫn ảnh sau khi tải lên.');
          return;
        }

        const quill = quillRef.current?.getEditor();
        if (!quill) return;

        // Chèn ảnh tại vị trí con trỏ hiện tại, fallback cuối nội dung nếu editor chưa focus.
        const range = quill.getSelection(true);
        const insertIndex = range?.index ?? quill.getLength();
        quill.insertEmbed(insertIndex, 'image', data.url);
        quill.setSelection(insertIndex + 1, 0);
      } catch (error) {
        console.error('Error uploading image:', error);
        toast.error('Có lỗi xảy ra khi tải ảnh lên.');
      }
    };
  }, []);

  const modules = useMemo(
    () => ({
      toolbar: {
        // Cấu hình toolbar giữ đúng các định dạng đang hỗ trợ trong bài học.
        container: [
          [{ header: [1, 2, 3, 4, 5, 6, false] }],
          ['bold', 'italic', 'underline', 'strike'],
          [{ list: 'ordered' }, { list: 'bullet' }],
          [{ align: [] }],
          ['link', 'image'],
          ['clean'],
        ],
        handlers: {
          image: imageHandler,
        },
      },
    }),
    [imageHandler]
  );

  return (
    <ReactQuill
      ref={quillRef}
      theme="snow"
      value={value}
      onChange={onChange}
      modules={modules}
      formats={editorFormats}
      placeholder={placeholder}
      style={{ height: `${height}px`, marginBottom: '50px' }}
    />
  );
};

export default RichTextEditor;
