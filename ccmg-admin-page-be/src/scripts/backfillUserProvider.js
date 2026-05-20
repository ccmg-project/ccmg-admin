import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';
import User from '../models/User.js';
import { connectApprovalDB, getApprovalConnection, getApprovalDataConnection } from '../config/approvalDatabase.js';
import { connectProductionDB, getProductionConnection } from '../config/productionDatabase.js';

const SUPPORTED_SCOPES = new Set(['test', 'production', 'both']);
const DEFAULT_SCOPE = 'test';
const DEFAULT_BATCH_SIZE = 500;
const currentFilePath = fileURLToPath(import.meta.url);
const executedFilePath = process.argv[1] ? path.resolve(process.argv[1]) : '';
const isDirectRun = currentFilePath === executedFilePath;

let approvalConnectionRef = null;
let testConnectionRef = null;
let productionConnectionRef = null;

const hasText = (value) => typeof value === 'string' && value.trim().length > 0;

const parseArguments = () => {
    const args = process.argv.slice(2);
    const possibleScope = (args[0] || DEFAULT_SCOPE).toString().trim().toLowerCase();
    const scope = SUPPORTED_SCOPES.has(possibleScope) ? possibleScope : DEFAULT_SCOPE;
    const dryRun = args.includes('--dry-run');
    return { scope, dryRun };
};

const getOrCreateUserModel = (connection, modelName) => (
    connection.models[modelName]
    || connection.model(modelName, User.schema, 'users')
);

const closeConnectionQuietly = async (connection) => {
    if (!connection || connection.readyState !== 1) return;
    try {
        await connection.close();
    } catch (error) {
        console.warn(`Không thể đóng kết nối DB: ${error.message}`);
    }
};

const MISSING_PROVIDER_FILTER = {
    $or: [
        { provider: { $exists: false } },
        { provider: null },
        { provider: '' },
    ],
};

const resolveProviderByBusinessRule = (userDoc) => {
    // Áp dụng đúng thứ tự rule nghiệp vụ theo yêu cầu.
    if (hasText(userDoc.email)) return 'email';
    if (hasText(userDoc.zaloId)) return 'zalo';
    if (hasText(userDoc.googleId)) return 'google';
    if (hasText(userDoc.facebookId)) return 'facebook';
    if (hasText(userDoc.appleId)) return 'apple';
    return null;
};

const executeBackfill = async (userModel, scopeLabel, { dryRun }) => {
    const cursor = userModel
        .find(
            MISSING_PROVIDER_FILTER,
            { _id: 1, email: 1, zaloId: 1, googleId: 1, facebookId: 1, appleId: 1 },
        )
        .lean()
        .cursor({ batchSize: DEFAULT_BATCH_SIZE });

    const stats = {
        totalMissingProvider: 0,
        resolvedProvider: 0,
        skippedNoSignal: 0,
        updatedCount: 0,
    };

    let operations = [];

    const flushOperations = async () => {
        if (operations.length === 0 || dryRun) return;
        const result = await userModel.bulkWrite(operations, { ordered: false });
        stats.updatedCount += result.modifiedCount || 0;
        operations = [];
    };

    for await (const userDoc of cursor) {
        stats.totalMissingProvider += 1;
        const provider = resolveProviderByBusinessRule(userDoc);

        if (!provider) {
            stats.skippedNoSignal += 1;
            continue;
        }

        stats.resolvedProvider += 1;
        operations.push({
            updateOne: {
                filter: { _id: userDoc._id },
                update: { $set: { provider } },
            },
        });

        if (operations.length >= DEFAULT_BATCH_SIZE) {
            await flushOperations();
        }
    }

    await flushOperations();

    console.log(`[${scopeLabel}] Tổng user thiếu provider: ${stats.totalMissingProvider}`);
    console.log(`[${scopeLabel}] Xác định được provider: ${stats.resolvedProvider}`);
    console.log(`[${scopeLabel}] Bỏ qua do không đủ dữ liệu nhận diện: ${stats.skippedNoSignal}`);
    if (dryRun) {
        console.log(`[${scopeLabel}] Dry-run: không ghi dữ liệu, số bản ghi sẽ cập nhật: ${stats.resolvedProvider}`);
    } else {
        console.log(`[${scopeLabel}] Đã cập nhật provider: ${stats.updatedCount}`);
    }
};

const runForTest = async ({ dryRun }) => {
    await connectApprovalDB();
    approvalConnectionRef = getApprovalConnection();
    const testConnection = getApprovalDataConnection();
    testConnectionRef = testConnection;
    const userModel = getOrCreateUserModel(testConnection, 'BackfillUserProviderTest');
    await executeBackfill(userModel, 'test', { dryRun });
};

const runForProduction = async ({ dryRun }) => {
    await connectProductionDB();
    const productionConnection = getProductionConnection();
    productionConnectionRef = productionConnection;
    const userModel = getOrCreateUserModel(productionConnection, 'BackfillUserProviderProduction');
    await executeBackfill(userModel, 'production', { dryRun });
};

const run = async () => {
    const { scope, dryRun } = parseArguments();
    console.log(`Bắt đầu backfill provider user | scope=${scope} | dryRun=${dryRun ? 'true' : 'false'}`);

    try {
        if (scope === 'test' || scope === 'both') {
            await runForTest({ dryRun });
        }

        if (scope === 'production' || scope === 'both') {
            await runForProduction({ dryRun });
        }

        console.log('Hoàn tất backfill provider user.');
    } catch (error) {
        console.error(`Backfill provider user thất bại: ${error.message}`);
        process.exitCode = 1;
    } finally {
        await closeConnectionQuietly(testConnectionRef);
        await closeConnectionQuietly(approvalConnectionRef);
        await closeConnectionQuietly(productionConnectionRef);
    }
};

// Chỉ chạy khi script được gọi trực tiếp để tránh side-effect khi import.
if (isDirectRun) {
    run();
}

