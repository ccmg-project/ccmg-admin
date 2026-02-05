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

                // 1. Split theo "Câu \d+:"
                // Dùng Positive Lookahead để giữ lại delimiter nếu cần, hoặc xử lý bằng split
                const questionBlocks = text.split(/Câu\s+\d+[:.]/gi);

                // Block đầu tiên thường là tiêu đề hoặc rỗng (trước Câu 1) -> Bỏ qua
                // Các block sau chứa nội dung + đáp án.

                const contents = [];

                questionBlocks.forEach((block, index) => {
                    if (index === 0) return; // Bỏ qua phần đầu (Intro)

                    // 2. Tách nội dung câu hỏi khỏi đáp án (A. B. C. D.)
                    // Tìm vị trí của đáp án đầu tiên (A. hoặc A:)
                    // Regex tìm "A." hoặc "A:" đứng đầu dòng hoặc sau khoảng trắng
                    const answerMatch = block.match(/\s[A-D][.:]\s/);

                    let content = block;
                    if (answerMatch) {
                        content = block.substring(0, answerMatch.index);
                    }

                    // Clean text
                    content = content.trim();

                    // Nếu nội dung đủ dài (ví dụ > 10 ký tự) thì mới lấy
                    if (content.length > 10) {
                        contents.push(content);
                    }
                });

                resolve(contents);
            } catch (error) {
                console.error("Lỗi parse DOCX:", error);
                reject(error);
            }
        };

        reader.onerror = (err) => reject(err);
        reader.readAsArrayBuffer(file);
    });
};
