import 'dotenv/config';
import { connectApprovalDB, getApprovalConnection, getApprovalDataConnection } from '../config/approvalDatabase.js';
import { connectProductionDB, getProductionConnection } from '../config/productionDatabase.js';
import Announcement from '../models/Announcement.js';
import { normalizeAnnouncementPriorities } from '../services/announcementPriorityService.js';

const SUPPORTED_SCOPES = new Set(['production', 'test', 'both']);
let productionConnectionRef = null;
let testConnectionRef = null;
let approvalConnectionRef = null;

const getScopeArg = () => {
    const rawValue = (process.argv[2] || 'both').toString().trim().toLowerCase();
    return SUPPORTED_SCOPES.has(rawValue) ? rawValue : 'both';
};

const getOrCreateAnnouncementModel = (connection, modelName) => (
    connection.models[modelName]
    || connection.model(modelName, Announcement.schema, 'announcements')
);

const runProductionNormalization = async () => {
    await connectProductionDB();
    const productionConnection = getProductionConnection();
    productionConnectionRef = productionConnection;
    const productionAnnouncementModel = getOrCreateAnnouncementModel(
        productionConnection,
        'FixProductionAnnouncementPriority'
    );

    const result = await normalizeAnnouncementPriorities(productionAnnouncementModel);
    console.log(`[production] Đã chuẩn hóa ${result.normalizedCount}/${result.total} bản ghi.`);
};

const runTestNormalization = async () => {
    await connectApprovalDB();
    approvalConnectionRef = getApprovalConnection();
    const approvalDataConnection = getApprovalDataConnection();
    testConnectionRef = approvalDataConnection;
    const testAnnouncementModel = getOrCreateAnnouncementModel(
        approvalDataConnection,
        'FixTestAnnouncementPriority'
    );

    const result = await normalizeAnnouncementPriorities(testAnnouncementModel);
    console.log(`[test] Đã chuẩn hóa ${result.normalizedCount}/${result.total} bản ghi.`);
};

const closeConnectionQuietly = async (connection) => {
    if (!connection || connection.readyState !== 1) return;
    try {
        await connection.close();
    } catch (error) {
        console.warn(`Không thể đóng kết nối DB: ${error.message}`);
    }
};

const run = async () => {
    const scope = getScopeArg();
    console.log(`Bắt đầu chuẩn hóa priority thông báo với scope: ${scope}`);

    try {
        if (scope === 'production' || scope === 'both') {
            await runProductionNormalization();
        }

        if (scope === 'test' || scope === 'both') {
            await runTestNormalization();
        }

        console.log('Hoàn tất chuẩn hóa priority thông báo.');
    } catch (error) {
        console.error(`Không thể chuẩn hóa priority thông báo: ${error.message}`);
        process.exitCode = 1;
    } finally {
        await closeConnectionQuietly(testConnectionRef);
        await closeConnectionQuietly(approvalConnectionRef);
        await closeConnectionQuietly(productionConnectionRef);
    }
};

run();
