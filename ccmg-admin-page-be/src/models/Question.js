import mongoose from 'mongoose';

const optionSchema = new mongoose.Schema({
    // Khóa phương án theo chuẩn đáp án trắc nghiệm: A, B, C, D...
    key: { type: String, required: true },
    text: { type: String, required: true },
    // Đánh dấu phương án đúng của câu hỏi.
    isCorrect: { type: Boolean, default: false },
    // Khóa object audio của phương án trên S3 (ví dụ: voices/questions/<questionId>/options/<optionId>.mp3).
    audioKey: { type: String, default: '' },
});

const annotationSchema = new mongoose.Schema(
    {
        // Thuật ngữ được chú thích trong nội dung câu hỏi/đáp án/giải thích.
        term: {
            type: String,
            required: true,
            trim: true,
        },
        // Liên kết tới bản ghi từ điển để truy xuất chi tiết khi cần.
        dictionaryId: {
            type: String,
            default: '',
            trim: true,
        },
        // Vị trí bắt đầu của thuật ngữ trong chuỗi văn bản.
        startIndex: {
            type: Number,
            required: true,
            min: 0,
        },
        // Vị trí kết thúc của thuật ngữ trong chuỗi văn bản.
        endIndex: {
            type: Number,
            required: true,
            min: 1,
        },
        // Trường dữ liệu chứa thuật ngữ cần chú thích.
        field: {
            type: String,
            enum: ['content', 'option', 'explanation'],
            default: 'content',
            index: true,
        },
        // Chỉ số phương án khi field là option.
        optionIndex: {
            type: Number,
            default: null,
            min: 0,
        },
    },
    { _id: false }
);

const questionSchema = new mongoose.Schema(
    {
        // Nội dung chính của câu hỏi.
        content: {
            type: String,
            required: true,
        },
        // Danh sách phương án của câu hỏi trắc nghiệm.
        options: [optionSchema],
        category: {
            // Mã nhóm kiến thức, ví dụ: CO_SO hoặc CHUYEN_MON.
            type: String,
            required: true,
            index: true,
        },
        topicNumber: {
            // Chuyên đề của câu hỏi, dùng cho lọc và thống kê.
            type: Number,
            default: null,
            min: 1,
            max: 14,
            index: true,
        },
        status: {
            // Trạng thái vòng đời của câu hỏi trong ngân hàng.
            type: String,
            enum: ['active', 'inactive', 'outDate'],
            default: 'active',
            index: true,
        },
        explanation: {
            type: String,
            default: '',
        },
        // Cờ đánh dấu câu hỏi có khả năng sắp thay đổi do cập nhật pháp lý.
        isLawUpdating: {
            type: Boolean,
            default: false,
        },
        // Cờ ưu tiên hiển thị hoặc ưu tiên sử dụng theo nghiệp vụ.
        isPriority: {
            type: Boolean,
            default: false,
        },
        youtubeUrl: {
            type: String,
            default: '',
        },
        // Khóa object audio trên S3 (ví dụ: voices/questions/<questionId>/<questionId>.mp3).
        audioKey: {
            type: String,
            default: '',
        },
        // Danh sách chú thích thuật ngữ đã gắn vào câu hỏi.
        annotations: {
            type: [annotationSchema],
            default: [],
        },
        // Thông tin người chỉnh sửa gần nhất để truy vết thay đổi.
        lastEditedBy: {
            id: { type: String, default: '' },
            username: { type: String, default: '' },
            displayName: { type: String, default: '' },
        },
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

// Trả về id dạng chuỗi để frontend dùng thống nhất.
questionSchema.virtual('id').get(function () {
    return this._id.toHexString();
});

const Question = mongoose.model('Question', questionSchema, 'questions');
export default Question;
