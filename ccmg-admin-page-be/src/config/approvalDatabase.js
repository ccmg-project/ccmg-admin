import mongoose from 'mongoose';
import { isApprovalEnabled } from '../services/approval/approvalConfig.js';

let approvalConnection = null;
let approvalDataConnection = null;

export const connectApprovalDB = async () => {
    if (!isApprovalEnabled()) {
        return null;
    }

    if (approvalConnection?.readyState === 1) {
        return approvalConnection;
    }

    const uri = process.env.APPROVAL_MONGODB_URI || process.env.MONGODB_URI;
    if (!uri) {
        throw new Error('APPROVAL_MONGODB_URI is not defined in environment variables');
    }

    const dbName = process.env.APPROVAL_MONGODB_DB_NAME || 'ccmg_approval';
    approvalConnection = await mongoose.createConnection(uri, { dbName }).asPromise();
    console.log(`Approval MongoDB connected: ${approvalConnection.host}`);
    return approvalConnection;
};

export const getApprovalConnection = () => {
    if (!approvalConnection || approvalConnection.readyState !== 1) {
        throw new Error('Approval MongoDB is not connected');
    }
    return approvalConnection;
};

export const getApprovalDataConnection = () => {
    const connection = getApprovalConnection();
    const dataDbName = process.env.APPROVAL_DATA_MONGODB_DB_NAME || 'app-ccmg';

    if (!approvalDataConnection || approvalDataConnection.name !== dataDbName) {
        // Dùng cùng cụm MongoDB với approval DB để thao tác dữ liệu test.
        approvalDataConnection = connection.useDb(dataDbName, { useCache: true });
    }

    return approvalDataConnection;
};

export default {
    connectApprovalDB,
    getApprovalConnection,
    getApprovalDataConnection,
};
