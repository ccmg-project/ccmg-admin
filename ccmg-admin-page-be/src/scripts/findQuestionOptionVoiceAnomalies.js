import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import connectDB from '../config/database.js';
import Question from '../models/Question.js';
import { listS3ObjectKeysByPrefix } from '../services/storage/s3StorageService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const parseArgs = () => {
  const args = process.argv.slice(2);
  const options = {
    category: '',
    status: '',
    limit: 0,
    includeS3: true,
    out: '',
  };

  args.forEach((arg) => {
    if (arg === '--skip-s3') {
      options.includeS3 = false;
      return;
    }
    if (arg.startsWith('--category=')) {
      options.category = String(arg.split('=')[1] || '').trim().toUpperCase();
      return;
    }
    if (arg.startsWith('--status=')) {
      options.status = String(arg.split('=')[1] || '').trim();
      return;
    }
    if (arg.startsWith('--limit=')) {
      const parsed = Number.parseInt(arg.split('=')[1], 10);
      options.limit = Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
      return;
    }
    if (arg.startsWith('--out=')) {
      options.out = String(arg.split('=')[1] || '').trim();
    }
  });

  return options;
};

const sanitizeId = (value) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim();
  if (typeof value === 'object') {
    if (typeof value.toHexString === 'function') return value.toHexString().trim();
    if (typeof value.toString === 'function') {
      const normalized = value.toString().trim();
      return normalized === '[object Object]' ? '' : normalized;
    }
  }
  return '';
};

const normalizeAudioKey = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw);
      return String(parsed.pathname || '').trim().replace(/^\/+/, '');
    } catch (_) {
      return '';
    }
  }
  return raw.replace(/^\/+/, '');
};

const buildMongoFilter = ({ category, status }) => {
  const filter = {};
  if (category) filter.category = category;
  if (status) filter.status = status;
  return filter;
};

const takeSample = (text = '', maxLength = 120) => {
  const normalized = String(text || '').replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength)}...`;
};

const analyzeQuestion = async (questionDoc, includeS3) => {
  const questionId = sanitizeId(questionDoc?._id);
  const options = Array.isArray(questionDoc?.options) ? questionDoc.options : [];
  const normalizedOptions = options.map((option, index) => {
    const optionId = sanitizeId(option?._id || option?.id || option?.optionId);
    const key = String(option?.key || String.fromCharCode(65 + index)).trim().toUpperCase();
    const audioKey = normalizeAudioKey(option?.audioKey);
    return {
      optionIndex: index,
      optionLabel: key,
      optionId,
      audioKey,
    };
  });

  const missingOptionAudio = normalizedOptions.filter((item) => !item.audioKey);
  const dbOptionAudioKeys = normalizedOptions
    .map((item) => item.audioKey)
    .filter(Boolean);

  const result = {
    questionId,
    category: sanitizeId(questionDoc?.category),
    status: sanitizeId(questionDoc?.status) || 'active',
    updatedAt: questionDoc?.updatedAt || null,
    contentSample: takeSample(questionDoc?.content, 150),
    optionCount: normalizedOptions.length,
    questionAudioKey: normalizeAudioKey(questionDoc?.audioKey),
    missingOptionAudio,
    dbOptionAudioKeys,
    s3OptionAudioKeys: [],
    s3OrphanOptionAudioKeys: [],
    dbOptionAudioMissingOnS3: [],
  };

  if (!includeS3 || !questionId) return result;

  const prefix = `voices/questions/${questionId}/options`;
  const s3Keys = await listS3ObjectKeysByPrefix(prefix);
  const normalizedS3Keys = Array.from(
    new Set((Array.isArray(s3Keys) ? s3Keys : []).map((item) => normalizeAudioKey(item)).filter(Boolean))
  );
  const dbSet = new Set(dbOptionAudioKeys);
  const s3Set = new Set(normalizedS3Keys);

  result.s3OptionAudioKeys = normalizedS3Keys;
  result.s3OrphanOptionAudioKeys = normalizedS3Keys.filter((key) => !dbSet.has(key));
  result.dbOptionAudioMissingOnS3 = dbOptionAudioKeys.filter((key) => !s3Set.has(key));

  return result;
};

const extractQuestionIdsMissingOnS3 = (rows = []) => (
  Array.from(new Set(
    rows
      .filter(
        (row) =>
          Array.isArray(row?.dbOptionAudioMissingOnS3)
          && row.dbOptionAudioMissingOnS3.length > 0
      )
      .map((row) => sanitizeId(row?.questionId))
      .filter(Boolean)
  ))
);

const writeReportIfNeeded = (payload, outPath) => {
  if (!outPath) return;
  const resolvedOutPath = path.isAbsolute(outPath)
    ? outPath
    : path.resolve(process.cwd(), outPath);
  const parentDir = path.dirname(resolvedOutPath);
  fs.mkdirSync(parentDir, { recursive: true });
  fs.writeFileSync(resolvedOutPath, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`\nReport written to: ${resolvedOutPath}`);
};

const run = async () => {
  const options = parseArgs();
  if (!options.includeS3) {
    console.warn('Warning: --skip-s3 is enabled, script cannot detect dbOptionAudioMissingOnS3 accurately.');
  }
  await connectDB();

  const filter = buildMongoFilter(options);
  const query = Question.find(filter, '_id category status content updatedAt audioKey options._id options.key options.audioKey')
    .sort({ updatedAt: -1 });
  if (options.limit > 0) query.limit(options.limit);

  const questions = await query.lean();
  console.log(`Scanning ${questions.length} questions... includeS3=${options.includeS3 ? 'yes' : 'no'}`);

  const results = [];
  let processed = 0;
  for (const questionDoc of questions) {
    const analyzed = await analyzeQuestion(questionDoc, options.includeS3);
    results.push(analyzed);
    processed += 1;
    if (processed % 100 === 0) {
      console.log(`Processed ${processed}/${questions.length}...`);
    }
  }

  const questionIds = extractQuestionIdsMissingOnS3(results);
  console.log(`\nFound ${questionIds.length} questionIds with dbOptionAudioMissingOnS3.`);
  questionIds.forEach((questionId) => {
    console.log(questionId);
  });

  const payload = {
    generatedAt: new Date().toISOString(),
    options,
    filter,
    totalQuestionsScanned: results.length,
    totalQuestionIds: questionIds.length,
    questionIds,
  };
  writeReportIfNeeded(payload, options.out);
};

run()
  .catch((error) => {
    console.error('Audit failed:', error?.message || error);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await mongoose.disconnect();
    } catch (_) {
      // noop
    }
  });
