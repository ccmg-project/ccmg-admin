import mammoth from 'mammoth';

/**
 * Phân tích file DOCX để bóc tách và lấy ra danh sách nội dung câu hỏi thô (Raw Questions).
 * Dùng cho tính năng Import Đề thi (Exam Import) từ file Word của giáo viên.
 * 
 * @param file File DOCX người dùng upload từ <input type="file" />
 * @returns Mảng chứa danh sách các chuỗi nội dung câu hỏi đã được làm sạch
 */
export const parseQuestionsFromDocx = async (file: File): Promise<string[]> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = async (event: ProgressEvent<FileReader>) => {
            try {
                // 1. Đọc nội dung file Word sang dạng mảng byte (ArrayBuffer)
                const arrayBuffer = event.target?.result as ArrayBuffer;
                if (!arrayBuffer) {
                    throw new Error("Không thể đọc nội dung file Word.");
                }

                // 2. Dùng thư viện mammoth để trích xuất toàn bộ text thô (không lấy format)
                const result = await mammoth.extractRawText({ arrayBuffer });
                const text = result.value;

                // 3. Chuẩn hóa Text ban đầu: Gộp nhiều dòng trắng thừa thành 1 dòng trắng duy nhất.
                const cleanText = text.replace(/\n\s*\n/g, '\n').trim();

                // 4. Nhận diện các câu hỏi bằng cách cắt (split) chuỗi dựa trên Pattern "Câu X:".
                // Ví dụ các cụm bị cắt đi: "Câu 1:", "Câu 2.", "Câu 123 "
                // Lưu ý: Regex /Câu\s*\d+[:.]?\s*/gi có sử dụng cờ 'i' để không phân biệt hoa thường.
                const splitRegex = /Câu\s*\d+[:.]?\s*/gi;
                const questionBlocks = cleanText.split(splitRegex);

                const contents: string[] = [];

                // 5. Duyệt qua từng Block Text (mỗi block là nội dung của 1 câu hỏi)
                questionBlocks.forEach((block, index) => {
                    if (!block.trim()) return;

                    // Xử lý riêng cho Block đầu tiên (thường là Tiêu đề tài liệu, dính trước câu 1)
                    if (index === 0) {
                        // Nếu block đầu tiên KHÔNG chứa chuỗi đáp án (VD: A. B. C.) 
                        // -> Đây là Header thật của tài liệu, ta sẽ bỏ qua.
                        const hasAnswers = /(\n|\s)[A-Da-d][.:)]\s/.test(block);
                        if (!hasAnswers) return; 
                    }

                    let content = block;

                    // Xóa rác tiêu đề (Garbage Header) lỡ dính vào nội dung câu hỏi đầu tiên.
                    // VD: "Đề thi số 1\nBài làm\nNội dung câu hỏi..." -> Cắt bỏ phần đầu, chỉ giữ lại nội dung.
                    const garbageHeaderRegex = /^(Đề\s+(thi\s+)?(số\s+)?\d+|Phần\s+\d+|Bài\s+làm|Môn\s+thi.*?)\s*[:.]?\s*\n?/i;
                    content = content.replace(garbageHeaderRegex, '').trim();

                    // 6. Cắt bỏ đi phần các Đáp án (A. B. C. D.) để lấy đúng nội dung câu hỏi.
                    // Thuật toán: Tìm vị trí xuất hiện của chữ "A." hoặc "B." (đầu dòng mới) và cắt lấy phần trước nó.
                    const answerRegex = /(\n|\s)[A-Da-d][.:)]\s/i;
                    const answerMatch = content.match(answerRegex);

                    if (answerMatch && answerMatch.index !== undefined) {
                        content = content.substring(0, answerMatch.index);
                    }

                    // 7. Làm sạch Text lần cuối (Gộp khoảng trắng, xóa khoảng trắng 2 đầu)
                    content = content
                        .replace(/\s+/g, ' ') 
                        .trim();

                    // Điều kiện tối thiểu để được xem là câu hỏi: Dài ít nhất 5 ký tự.
                    if (content.length >= 5) {
                        contents.push(content);
                    }
                });

                // 8. Lọc trùng lặp (nếu giáo viên vô tình copy 2 câu y chang nhau trong cùng 1 file)
                let uniqueContents = Array.from(new Set(contents));

                // 9. FALLBACK MODE: Chế độ cứu cánh.
                // Nếu không tìm thấy bất kỳ câu hỏi nào theo cấu trúc "Câu X:"
                // -> File Word này có thể chỉ liệt kê các câu hỏi theo đoạn văn.
                // Ta sẽ tách các đoạn văn (cách nhau bởi dòng trống) thành các câu hỏi.
                if (uniqueContents.length === 0) {
                    console.warn("DocxParser: Pattern 'Câu X' không khớp, chuyển sang chế độ Fallback (Tách đoạn văn).");

                    const fallbackBlocks = cleanText.split(/\n\s*\n/);
                    const fallbackContents: string[] = [];

                    fallbackBlocks.forEach(block => {
                        if (!block.trim()) return;
                        let content = block;

                        // Vẫn cố gắng cắt bỏ cụm đáp án A.B.C.D nếu có
                        const answerRegex = /(\n|\s)[A-Da-d][.:)]\s/i;
                        const answerMatch = content.match(answerRegex);
                        if (answerMatch && answerMatch.index !== undefined) {
                            content = content.substring(0, answerMatch.index);
                        }

                        content = content.replace(/\s+/g, ' ').trim();
                        if (content.length >= 5) {
                            fallbackContents.push(content);
                        }
                    });

                    uniqueContents = Array.from(new Set(fallbackContents));
                }

                resolve(uniqueContents);
            } catch (error) {
                console.error("Lỗi parse cấu trúc file DOCX:", error);
                reject(error);
            }
        };

        // Bắt lỗi khi FileReader không thể thao tác với file
        reader.onerror = (err) => {
            console.error("Lỗi FileReader khi đọc DOCX:", err);
            reject(err);
        };
        
        // Kích hoạt tiến trình đọc file
        reader.readAsArrayBuffer(file);
    });
};
