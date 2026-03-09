import React, { useRef, useMemo } from 'react';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import { toast } from 'react-toastify';
import { apiFetch } from '../../services/apiClient';

/**
 * Hỗ trợ chèn ảnh, upload API
 * 
 * @param {string} value - Nội dung HTML hiện tại
 * @param {function} onChange - Hàm callback khi nội dung thay đổi ngầm hiểu truyền value mới ra ngoài
 * @param {string} placeholder - Text hiển thị khi trống
 * @param {number} height - Chiều cao của editor (pixels), mặc định: 400
 */
const RichTextEditor = ({ value, onChange, placeholder, height = 400 }) => {
    const quillRef = useRef(null);

    // Custom Image Handler cho ReactQuill
    const imageHandler = () => {
        const input = document.createElement('input');
        input.setAttribute('type', 'file');
        input.setAttribute('accept', 'image/*');
        input.click();

        input.onchange = async () => {
            const file = input.files[0];
            if (file) {
                const formData = new FormData();
                formData.append('image', file);

                try {
                    // Upload lên API
                    const response = await apiFetch('/api/upload/image', {
                        method: 'POST',
                        body: formData
                    });

                    const data = await response.json();

                    if (response.ok && data.url) {
                        // Chèn HTML ảnh vào editor ngay vị trí con trỏ
                        const quill = quillRef.current.getEditor();
                        const range = quill.getSelection(true);

                        quill.insertEmbed(range.index, 'image', data.url);
                        quill.setSelection(range.index + 1);

                    } else {
                        toast.error(data.message || 'Lỗi tải ảnh lên');
                    }
                } catch (error) {
                    console.error('Error uploading image:', error);
                    toast.error('Có lỗi xảy ra khi tải ảnh lên');
                }
            }
        };
    };

    // Cấu hình modules cho ReactQuill - Dùng useMemo để tránh re-render toolbar liên tục
    const modules = useMemo(() => ({
        toolbar: {
            container: [
                [{ 'header': [1, 2, 3, 4, 5, 6, false] }],
                ['bold', 'italic', 'underline', 'strike'],
                [{ 'list': 'ordered' }, { 'list': 'bullet' }],
                [{ 'align': [] }],
                ['link', 'image'],
                ['clean']
            ],
            handlers: {
                image: imageHandler
            }
        }
    }), []);

    // Cấu hình formats cho ReactQuill
    const formats = [
        'header',
        'bold', 'italic', 'underline', 'strike',
        'list', 'bullet',
        'align',
        'link', 'image'
    ];

    return (
        <ReactQuill
            ref={quillRef}
            theme="snow"
            value={value || ''}
            onChange={onChange}
            modules={modules}
            formats={formats}
            placeholder={placeholder || "Nhập nội dung tại đây..."}
            style={{ height: `${height}px`, marginBottom: '50px' }}
        />
    );
};

export default RichTextEditor;
