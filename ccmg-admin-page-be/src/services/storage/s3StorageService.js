import { S3Client, PutObjectCommand, DeleteObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';

let s3Client = null;

const trimSlash = (value = '') => value.replace(/^\/+|\/+$/g, '');
const normalizeUrlBase = (value = '') => String(value || '').trim().replace(/\/+$/g, '');

/**
 * Đọc biến môi trường theo cấu trúc chuẩn backend.
 */
const getStorageEnvValue = (key) => {
    const value = process.env[key];
    if (value === undefined || value === null) return '';
    return String(value).trim();
};

/**
 * Chuẩn hóa cấu hình S3 theo bộ biến môi trường backend.
 */
const getS3Config = () => ({
    accessKeyId: getStorageEnvValue('AWS_ACCESS_KEY_ID'),
    secretAccessKey: getStorageEnvValue('AWS_SECRET_ACCESS_KEY'),
    region: getStorageEnvValue('AWS_REGION'),
    bucket: getStorageEnvValue('AWS_S3_BUCKET'),
    cdnUrl: getStorageEnvValue('AWS_S3_CDN_URL'),
});

const ensureS3Config = () => {
    const config = getS3Config();
    const missingKeys = [];

    if (!config.accessKeyId) missingKeys.push('AWS_ACCESS_KEY_ID');
    if (!config.secretAccessKey) missingKeys.push('AWS_SECRET_ACCESS_KEY');
    if (!config.region) missingKeys.push('AWS_REGION');
    if (!config.bucket) missingKeys.push('AWS_S3_BUCKET');

    if (missingKeys.length > 0) {
        const error = new Error(`Thiếu cấu hình S3: ${missingKeys.join(', ')}`);
        error.status = 500;
        throw error;
    }

    return config;
};

/**
 * Khởi tạo S3 client theo mô hình singleton để tái sử dụng kết nối.
 */
const getS3Client = () => {
    if (s3Client) return s3Client;

    const config = ensureS3Config();
    s3Client = new S3Client({
        region: config.region,
        credentials: {
            accessKeyId: config.accessKeyId,
            secretAccessKey: config.secretAccessKey,
        },
    });

    return s3Client;
};

/**
 * Tạo URL public cho object:
 * - Ưu tiên dùng CDN URL nếu đã cấu hình CloudFront.
 * - Fallback về URL trực tiếp từ S3.
 */
export const buildS3ObjectUrl = (objectKey = '') => {
    const safeKey = trimSlash(String(objectKey || ''));
    if (!safeKey) return '';

    const config = getS3Config();
    if (config.cdnUrl) {
        return `${normalizeUrlBase(config.cdnUrl)}/${safeKey}`;
    }

    return `https://${config.bucket}.s3.${config.region}.amazonaws.com/${safeKey}`;
};

const buildObjectKey = ({
    folder = '',
    baseName = 'file',
    originalName = '',
    appendUuid = true,
}) => {
    const normalizedFolder = trimSlash(folder) || 'assets';
    const extension = path.extname(originalName || '').toLowerCase();
    const safeExtension = extension && extension.length <= 10 ? extension : '';
    if (appendUuid) {
        return `${normalizedFolder}/${baseName}_${uuidv4()}${safeExtension}`;
    }
    return `${normalizedFolder}/${baseName}${safeExtension}`;
};

/**
 * Upload file buffer lên S3 và trả về cả URL lẫn key.
 */
export const uploadBufferToS3 = async ({
    buffer,
    contentType = 'application/octet-stream',
    folder = '',
    baseName = 'file',
    originalName = '',
    appendUuid = true,
    metadata = {},
}) => {
    if (!buffer) {
        const error = new Error('Không có dữ liệu file để tải lên S3.');
        error.status = 400;
        throw error;
    }

    const config = ensureS3Config();
    const client = getS3Client();
    const key = buildObjectKey({ folder, baseName, originalName, appendUuid });

    await client.send(new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        Metadata: metadata,
    }));

    return {
        key,
        url: buildS3ObjectUrl(key),
    };
};

/**
 * Xóa object theo key.
 */
export const deleteS3ObjectByKey = async (objectKey = '') => {
    const key = trimSlash(String(objectKey || ''));
    if (!key) return false;

    const config = ensureS3Config();
    const client = getS3Client();
    await client.send(new DeleteObjectCommand({
        Bucket: config.bucket,
        Key: key,
    }));
    return true;
};

/**
 * Liệt kê toàn bộ object key theo prefix để phục vụ dọn dữ liệu mồ côi.
 * Hàm tự phân trang để không bỏ sót key khi số lượng object lớn.
 */
export const listS3ObjectKeysByPrefix = async (prefix = '') => {
    const normalizedPrefix = trimSlash(String(prefix || ''));
    if (!normalizedPrefix) return [];

    const config = ensureS3Config();
    const client = getS3Client();
    const keys = [];
    let continuationToken = undefined;

    do {
        const response = await client.send(new ListObjectsV2Command({
            Bucket: config.bucket,
            Prefix: normalizedPrefix,
            ContinuationToken: continuationToken,
        }));

        const batchKeys = Array.isArray(response?.Contents)
            ? response.Contents
                .map((item) => trimSlash(String(item?.Key || '')))
                .filter((item) => item && !item.endsWith('/'))
            : [];
        keys.push(...batchKeys);

        continuationToken = response?.IsTruncated ? response?.NextContinuationToken : undefined;
    } while (continuationToken);

    return keys;
};

const extractS3KeyFromPathname = (pathname = '', bucket = '') => {
    const normalizedPath = trimSlash(pathname);
    if (!normalizedPath) return '';

    const normalizedBucket = trimSlash(bucket);
    if (normalizedBucket && normalizedPath.startsWith(`${normalizedBucket}/`)) {
        return normalizedPath.slice(normalizedBucket.length + 1);
    }

    return normalizedPath;
};

/**
 * Trích xuất key S3 từ URL CDN/S3 để phục vụ xóa file.
 */
export const extractS3KeyFromUrl = (url = '') => {
    const rawUrl = String(url || '').trim();
    if (!rawUrl) return '';

    try {
        const parsedUrl = new URL(rawUrl);
        const config = getS3Config();
        const pathnameKey = extractS3KeyFromPathname(parsedUrl.pathname, config.bucket);
        if (!pathnameKey) return '';

        const normalizedCdnHost = config.cdnUrl ? new URL(config.cdnUrl).host : '';
        const host = parsedUrl.host;

        if (normalizedCdnHost && host === normalizedCdnHost) return pathnameKey;
        if (host.startsWith(`${config.bucket}.s3.`)) return pathnameKey;
        if (host.startsWith('s3.') || host === 's3.amazonaws.com') return pathnameKey;

        return '';
    } catch {
        return '';
    }
};

/**
 * Xóa object S3 trực tiếp từ URL.
 */
export const deleteS3ObjectByUrl = async (url = '') => {
    const key = extractS3KeyFromUrl(url);
    if (!key) return false;
    return deleteS3ObjectByKey(key);
};

export default {
    buildS3ObjectUrl,
    uploadBufferToS3,
    extractS3KeyFromUrl,
    deleteS3ObjectByKey,
    listS3ObjectKeysByPrefix,
    deleteS3ObjectByUrl,
};
