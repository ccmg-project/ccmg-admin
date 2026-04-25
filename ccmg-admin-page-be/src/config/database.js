import mongoose from 'mongoose';
import { isApprovalEnabled } from '../services/approval/approvalConfig.js';

const resolveMainDatabaseConfig = () => {
    const manualMainUri = process.env.MAIN_MONGODB_URI;
    const manualMainDbName = process.env.MAIN_MONGODB_DB_NAME;
    if (manualMainUri) {
        return {
            uri: manualMainUri,
            dbName: manualMainDbName || process.env.MONGODB_DB_NAME || 'app-ccmg',
            source: 'MAIN_MONGODB_URI',
        };
    }

    // Khi bật approval, DB chính của ứng dụng sẽ chạy trên server test để thao tác trực tiếp.
    if (isApprovalEnabled() && process.env.APPROVAL_MONGODB_URI) {
        return {
            uri: process.env.APPROVAL_MONGODB_URI,
            dbName: process.env.APPROVAL_DATA_MONGODB_DB_NAME || process.env.MONGODB_DB_NAME || 'app-ccmg',
            source: 'APPROVAL_MONGODB_URI',
        };
    }

    return {
        uri: process.env.MONGODB_URI,
        dbName: process.env.MONGODB_DB_NAME || 'app-ccmg',
        source: 'MONGODB_URI',
    };
};

export const connectDB = async () => {
    try {
        const { uri, dbName, source } = resolveMainDatabaseConfig();
        if (!uri) {
            throw new Error('MONGODB_URI is not defined in environment variables');
        }

        // Luôn khóa vào DB đích để tránh rơi mặc định vào "test" khi URI thiếu path DB.
        const conn = await mongoose.connect(uri, { dbName });

        console.log(`✅ MongoDB Connected: ${conn.connection.host}/${dbName} (${source})`);
    } catch (error) {
        console.error(`❌ Error connecting to MongoDB: ${error.message}`);
        process.exit(1);
    }
};

export default connectDB;
