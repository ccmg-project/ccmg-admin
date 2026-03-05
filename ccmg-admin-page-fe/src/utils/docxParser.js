import mammoth from 'mammoth';

/**
 * Phân tích file DOCX để lấy danh sách nội dung câu hỏi
 * @param {File} file - File DOCX upload từ input
 * @returns {Promise<string[]>} Danh sách nội dung câu hỏi
 */
export const parseQuestionsFromDocx = async (file) => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = async (event) => {
            try {
                const arrayBuffer = event.target.result;
                const result = await mammoth.extractRawText({ arrayBuffer });
                const text = result.value;

                // Tách câu hỏi dựa trên pattern phổ biến (Câu 1:, Câu 2:, ...)
                // Regex tìm các dòng bắt đầu bằng "Câu <số>:" (hoặc tương tự)
                // Lưu ý: Regex này cần linh hoạt tùy theo format thực tế của user.
                // Ở đây giả định format: "Câu 1: Nội dung..."

                // 1. Chuẩn hóa text: xóa dòng trống thừa, khoảng trắng thừa
                const cleanText = text.replace(/\n\s*\n/g, '\n').trim();

                // 2. Split theo pattern "Câu <số>" (hỗ trợ :, ., ) hoặc không có gì
                // Regex: /Câu\s*\d+[:.]?\s*/gi
                const splitRegex = /Câu\s*\d+[:.]?\s*/gi;

                // Mẹo: Dùng split sẽ làm mất delimiter ("Câu 1"). 
                // Ta chia mảng rồi bỏ phần tử đầu tiên (thường là tiêu đề).
                const questionBlocks = cleanText.split(splitRegex);

                const contents = [];

                // Duyệt qua từng block text
                // Duyệt qua từng block text
                questionBlocks.forEach((block, index) => {
                    if (!block.trim()) return;

                    // Với block đầu tiên (index 0 - phần header trước câu đầu tiên tìm thấy),
                    // Kiểm tra xem nó có phải là câu hỏi bị mất chữ "Câu 1" hay không?
                    // Dấu hiệu nhận biết: Có chứa pattern đáp án (A. B. C. D.)
                    if (index === 0) {
                        const hasAnswers = /(\n|\s)[A-Da-d][.:)]\s/.test(block);
                        if (!hasAnswers) return; // Không có đáp án -> Header thật -> Bỏ qua
                    }

                    let content = block;

                    // Loại bỏ "Garbage Header" ở đầu câu hỏi (thường gặp ở câu đầu tiên bị dính tiêu đề tài liệu)
                    // Hỗ trợ: "Đề 1", "Đề thi số ...", "Phần 1", "Bài làm", ...
                    // Regex: Bắt đầu chuỗi, tìm pattern Title, theo sau là xuống dòng hoặc khoảng trắng
                    content = content.replace(/^(Đề\s+(thi\s+)?(số\s+)?\d+|Phần\s+\d+|Bài\s+làm|Môn\s+thi.*?)\s*[:.]?\s*\n?/i, '').trim();

                    // 3. Tách nội dung khỏi đáp án (A. B. C. D.)
                    // Pattern: Bắt đầu dòng mới hoặc sau khoảng trắng, là A. A) a. a) theo sau là khoảng trắng
                    const answerRegex = /(\n|\s)[A-Da-d][.:)]\s/i;
                    const answerMatch = content.match(answerRegex);

                    if (answerMatch) {
                        content = content.substring(0, answerMatch.index);
                    }

                    // 4. Clean lần cuối
                    content = content
                        .replace(/\s+/g, ' ') // Gộp khoảng trắng
                        .trim();

                    // Validate độ dài tối thiểu (tránh rác)
                    if (content.length >= 5) {
                        contents.push(content);
                    }
                });

                // Filter unique (tránh trùng lặp trong chính file đó)
                let uniqueContents = [...new Set(contents)];

                // Fallback: Nếu không tìm thấy pattern (kết quả rỗng), thử mode "Raw List" (Phân tách bằng dòng trống)
                if (uniqueContents.length === 0) {
                    console.warn("DocxParser: Pattern 'Câu X' không khớp, chuyển sang Fallback Mode (Tách theo đoạn văn).");

                    const fallbackBlocks = cleanText.split(/\n\s*\n/);
                    const fallbackContents = [];

                    fallbackBlocks.forEach(block => {
                        if (!block.trim()) return;
                        let content = block;

                        // Vẫn áp dụng lọc đáp án
                        const answerRegex = /(\n|\s)[A-Da-d][.:)]\s/i;
                        const answerMatch = content.match(answerRegex);
                        if (answerMatch) content = content.substring(0, answerMatch.index);

                        content = content.replace(/\s+/g, ' ').trim();
                        if (content.length >= 5) fallbackContents.push(content);
                    });

                    uniqueContents = [...new Set(fallbackContents)];
                }

                resolve(uniqueContents);
            } catch (error) {
                console.error("Lỗi parse DOCX:", error);
                reject(error);
            }
        };

        reader.onerror = (err) => reject(err);
        reader.readAsArrayBuffer(file);
    });
};
