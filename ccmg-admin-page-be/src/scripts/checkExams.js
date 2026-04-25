import mongoose from 'mongoose';
import dotenv from 'dotenv';
import questionService from '../services/question/questionService.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
const executedFilePath = process.argv[1] ? path.resolve(process.argv[1]) : '';
const isDirectRun = executedFilePath === __filename;

const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('MongoDB connected');
    } catch (error) {
        console.error('MongoDB connection error:', error);
        process.exit(1);
    }
};

const run = async () => {
    await connectDB();

    console.log('Fetching listQuestions for CHUYEN_MON...');
    const result = await questionService.listQuestions('CHUYEN_MON');

    // Tìm câu hỏi có nội dung chứa "Khai thác nguồn thu cho ngân"
    const matched = result.filter(r => r.content.includes("Khai thác nguồn thu cho ngân"));
    if (matched.length > 0) {
        console.log('Found question in list result:');
        console.log('ID:', matched[0].id);
        console.log('usedInExams:', matched[0].usedInExams);
    } else {
        console.log('Question not found in the listQuestions result for CHUYEN_MON');
    }

    process.exit(0);
};

// Chỉ chạy khi gọi script trực tiếp để tránh khởi chạy ngoài ý muốn khi import.
if (isDirectRun) {
    run();
}
