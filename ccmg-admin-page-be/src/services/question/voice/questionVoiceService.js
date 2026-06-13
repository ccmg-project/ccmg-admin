import {
  createBulkActionJob,
  findBulkActionJob,
  markBulkActionJobRunning,
  markBulkActionJobCompleted,
  markBulkActionJobFailed,
  updateBulkActionJobProgress,
  buildBulkActionJobResponse,
} from '../../common/bulkActionJobStoreService.js';
import { uploadBufferToS3 } from '../../storage/s3StorageService.js';
import { capitalizeFirstCharacter, normalizeQuestionContent } from '../../../utils/textSanitizer.js';
import { generateEverAiSpeech } from './everAiTtsProviderService.js';
import ttsAbbreviationService from './ttsAbbreviationService.js';

const QUESTION_VOICE_JOB_MODULE = 'question_voice';
const QUESTION_VOICE_JOB_ACTION = 'generate_tts_voice';
const DEFAULT_AUDIO_CONTENT_TYPE = 'audio/mpeg';
const DEFAULT_MAX_TEXT_LENGTH = 2000;
const DEFAULT_SPEED_RATE = 1;
const MIN_SPEED_RATE = 0.5;
const MAX_SPEED_RATE = 2;
// Token nội bộ đại diện cho một nhịp nghỉ dài tại vị trí điền khuyết.
// Token này chỉ dùng trong pipeline xử lý text, không gửi nguyên trạng cho provider.
const BLANK_PLACEHOLDER_PAUSE_TOKEN = '[[PAUSE_1500MS]]';
// Chuỗi nghỉ mặc định dùng ngắt dòng để tạo pause mà không bị đọc thành từ.
const DEFAULT_BLANK_PLACEHOLDER_PAUSE_TEXT = '\n\n\n';
// Chuẩn hóa chuỗi pause từ .env về dạng ký tự trắng thuần để tránh TTS đọc thành từ.
const normalizeBlankPauseTextFromEnv = (value = '') => {
  const normalizedValue = String(value || '')
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t');
  if (!normalizedValue) return '';
  // Chỉ cho phép ký tự trắng; nếu chứa dấu câu (ví dụ "...") thì bỏ qua cấu hình này.
  if (!/^\s+$/u.test(normalizedValue)) return '';
  return normalizedValue;
};

// Đọc cấu hình chuỗi nghỉ cho chỗ điền khuyết từ biến môi trường.
// Hỗ trợ nhập dạng escape "\\n" trong .env và tự quy đổi thành ký tự xuống dòng thật.
const readBlankPlaceholderPauseText = () => {
  const rawValue = String(process.env.EVERAI_TTS_BLANK_PAUSE_TEXT || '').trim();
  if (!rawValue) return DEFAULT_BLANK_PLACEHOLDER_PAUSE_TEXT;
  const normalizedValue = normalizeBlankPauseTextFromEnv(rawValue);
  return normalizedValue || DEFAULT_BLANK_PLACEHOLDER_PAUSE_TEXT;
};
const BLANK_PLACEHOLDER_PAUSE_FALLBACK = readBlankPlaceholderPauseText();
const VOICE_TARGET_TYPE = Object.freeze({
  QUESTION: 'question',
  OPTION: 'option',
});

const readMaxTextLength = () => {
  const rawValue = String(process.env.EVERAI_TTS_MAX_TEXT_LENGTH || '').trim();
  if (!rawValue) return DEFAULT_MAX_TEXT_LENGTH;
  const parsed = Number.parseInt(rawValue, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_TEXT_LENGTH;
};

// Chuẩn hóa tốc độ đọc để backend luôn điều phối cùng một khoảng giá trị.
const normalizeSpeedRateInput = (value) => {
  const parsed = Number.parseFloat(String(value ?? '').trim());
  if (!Number.isFinite(parsed)) return DEFAULT_SPEED_RATE;
  if (parsed < MIN_SPEED_RATE || parsed > MAX_SPEED_RATE) {
    throw buildError(`Tốc độ đọc phải nằm trong khoảng ${MIN_SPEED_RATE} - ${MAX_SPEED_RATE}.`, 400);
  }
  return Number(parsed.toFixed(2));
};

const buildError = (message, status = 400) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const normalizeQuestionIdForFileName = (questionId = '') => {
  const normalized = String(questionId || '').trim();
  if (!normalized) return '';
  return normalized.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
};

const normalizeOptionIdForFileName = (optionId = '') => {
  const normalized = String(optionId || '').trim();
  if (!normalized) return '';
  return normalized.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
};

const normalizeVoiceTargetType = (targetType = '') => {
  const normalized = String(targetType || '').trim().toLowerCase();
  return normalized === VOICE_TARGET_TYPE.OPTION
    ? VOICE_TARGET_TYPE.OPTION
    : VOICE_TARGET_TYPE.QUESTION;
};

const normalizeVoiceJobId = (jobId = '') => String(jobId || '').trim();

const VI_DIGIT_WORDS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

const toViUnitWord = (digit, useSpecialUnit = false) => {
  const normalizedDigit = Number.parseInt(digit, 10);
  if (!Number.isInteger(normalizedDigit) || normalizedDigit < 0 || normalizedDigit > 9) return '';
  if (!useSpecialUnit) return VI_DIGIT_WORDS[normalizedDigit];
  if (normalizedDigit === 1) return 'mốt';
  if (normalizedDigit === 4) return 'tư';
  if (normalizedDigit === 5) return 'lăm';
  return VI_DIGIT_WORDS[normalizedDigit];
};

const toViTwoDigitsWord = (value = 0, options = {}) => {
  const normalizedValue = Number.parseInt(value, 10);
  if (!Number.isInteger(normalizedValue) || normalizedValue < 0 || normalizedValue > 99) return '';

  const tens = Math.floor(normalizedValue / 10);
  const units = normalizedValue % 10;
  const hasHundredsPrefix = Boolean(options.hasHundredsPrefix);

  if (tens === 0) {
    if (units === 0) return '';
    if (hasHundredsPrefix) return `linh ${toViUnitWord(units)}`;
    return toViUnitWord(units);
  }

  if (tens === 1) {
    if (units === 0) return 'mười';
    if (units === 5) return 'mười lăm';
    return `mười ${toViUnitWord(units)}`;
  }

  if (units === 0) {
    return `${toViUnitWord(tens)} mươi`;
  }

  return `${toViUnitWord(tens)} mươi ${toViUnitWord(units, true)}`;
};

const toViYearWord = (yearText = '') => {
  const parsedYear = Number.parseInt(String(yearText || '').trim(), 10);
  if (!Number.isInteger(parsedYear) || parsedYear < 1000 || parsedYear > 2999) {
    return String(yearText || '').trim();
  }

  const thousands = Math.floor(parsedYear / 1000);
  const hundreds = Math.floor((parsedYear % 1000) / 100);
  const tail = parsedYear % 100;
  const parts = [`${toViUnitWord(thousands)} nghìn`];

  if (hundreds > 0) {
    parts.push(`${toViUnitWord(hundreds)} trăm`);
  } else if (tail > 0) {
    parts.push('không trăm');
  }

  const tailWord = toViTwoDigitsWord(tail, { hasHundredsPrefix: parts.length > 1 });
  if (tailWord) parts.push(tailWord);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
};

const normalizeLegalCodeForSpeech = (code = '') => {
  const normalizedCode = String(code || '').trim().toUpperCase();
  if (!normalizedCode) return '';
  // Chuẩn hóa các biến thể phân tách trong mã pháp lý về cùng một dạng để so khớp ổn định.
  const unifiedCode = normalizedCode.replace(/[\s–—]+/g, '-').replace(/-+/g, '-');
  const normalizedAsciiCode = unifiedCode
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/Đ/g, 'D');
  // Riêng "NĐ-CP" đọc thành cụm nghĩa đầy đủ để tránh đọc từng ký tự.
  if (unifiedCode === 'NĐ-CP' || normalizedAsciiCode === 'ND-CP') return 'của chính phủ';
  return unifiedCode.replace(/-/g, ' ');
};

// Normalize legal references like "16/2022/NĐ-CP" to reduce TTS stuttering on slash/year tokens.
const normalizeLegalDocumentReferenceForSpeech = (text = '') => (
  String(text || '').replace(
    /\b(\d{1,4})\s*\/\s*((?:19|20|21)\d{2})\s*\/\s*([\p{L}\d]{1,}(?:[\s-]+[\p{L}\d]{1,})*)\b/giu,
    (_match, docNumber, year, code) => {
      const spokenYear = toViYearWord(year);
      const spokenCode = normalizeLegalCodeForSpeech(code);
      const basePhrase = `số ${String(docNumber || '').trim()}, năm ${spokenYear}`;
      return spokenCode ? `${basePhrase} ${spokenCode}` : basePhrase;
    }
  )
);

// Chuẩn hóa ngày tháng dạng "dd/mm/yyyy" để đọc thành "ngày ... tháng ... năm ...".
const normalizeDateForSpeech = (text = '') => (
  String(text || '').replace(
    // Dùng lookaround theo ký tự số thay cho \b để tránh lệch biên từ với Unicode.
    /(?<!\d)(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})(?!\d)/g,
    (match, rawDay, rawMonth, year) => {
      const day = Number.parseInt(rawDay, 10);
      const month = Number.parseInt(rawMonth, 10);
      const parsedYear = Number.parseInt(year, 10);
      if (!Number.isInteger(day) || day < 1 || day > 31) return match;
      if (!Number.isInteger(month) || month < 1 || month > 12) return match;
      if (!Number.isInteger(parsedYear) || parsedYear < 1000 || parsedYear > 2999) return match;

      const spokenDay = toViIntegerWord(String(day));
      const spokenMonth = toViIntegerWord(String(month));
      const spokenYear = toViYearWord(String(parsedYear));
      if (!spokenDay || !spokenMonth || !spokenYear) return match;
      return `ngày ${spokenDay} tháng ${spokenMonth} năm ${spokenYear}`;
    }
  )
);

// Chuẩn hóa dấu "/" giữa hai cụm chữ thành "hoặc" theo ngữ cảnh liệt kê lựa chọn.
// Rule này không áp vào mẫu số/ngày/tháng/năm vì các mẫu đó đã được xử lý trước.
const normalizeSlashAsOrForSpeech = (text = '') => (
  String(text || '').replace(
    /([\p{L}][\p{L}\p{N}_-]*)\s*\/\s*([\p{L}][\p{L}\p{N}_-]*)/gu,
    '$1 hoặc $2'
  )
);

const normalizeIntegerText = (value = '') => String(value || '').replace(/[.,\s]/g, '');

const toViThreeDigitsWord = (value = 0, forceHundreds = false) => {
  const normalizedValue = Number.parseInt(value, 10);
  if (!Number.isInteger(normalizedValue) || normalizedValue < 0 || normalizedValue > 999) return '';

  const hundreds = Math.floor(normalizedValue / 100);
  const tail = normalizedValue % 100;
  const parts = [];

  if (hundreds > 0) {
    parts.push(`${toViUnitWord(hundreds)} trăm`);
  } else if (forceHundreds && tail > 0) {
    parts.push('không trăm');
  }

  const tailWord = toViTwoDigitsWord(tail, { hasHundredsPrefix: parts.length > 0 });
  if (tailWord) parts.push(tailWord);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
};

const toViIntegerWord = (value = '') => {
  const normalizedDigits = normalizeIntegerText(value).replace(/^0+(?=\d)/, '');
  if (!/^\d+$/.test(normalizedDigits)) return '';
  if (normalizedDigits === '0') return 'không';
  if (normalizedDigits.length > 18) return '';

  const unitLabels = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];
  const groups = [];
  for (let cursor = normalizedDigits.length; cursor > 0; cursor -= 3) {
    const start = Math.max(0, cursor - 3);
    groups.unshift(Number.parseInt(normalizedDigits.slice(start, cursor), 10));
  }

  const parts = [];
  for (let index = 0; index < groups.length; index += 1) {
    const groupValue = groups[index];
    if (groupValue === 0) continue;

    const unitIndex = groups.length - 1 - index;
    const hasHigherGroup = parts.length > 0;
    const groupWord = toViThreeDigitsWord(groupValue, hasHigherGroup && groupValue < 100);
    if (!groupWord) continue;

    const unitLabel = unitLabels[unitIndex] || '';
    parts.push(unitLabel ? `${groupWord} ${unitLabel}` : groupWord);
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
};

const normalizeCurrencyAmountForSpeech = (text = '') => (
  String(text || '').replace(
    /(^|[^\p{L}\p{N}_])(\d{1,3}(?:[.,]\d{3})+|\d{6,})\s*(VND|VNĐ|vnd|vnđ|đồng|Đồng|Đ)\b/gu,
    (match, prefix, amountText) => {
      const spokenAmount = toViIntegerWord(amountText);
      if (!spokenAmount) return match;
      return `${prefix}${spokenAmount} đồng`;
    }
  )
);

// Tách token số thập phân theo các chuẩn phổ biến (vi-VN/en-US) để đọc thành "phẩy".
// Hàm trả về null khi token là số nguyên có phân tách hàng nghìn nhằm tránh đọc sai "1,000".
const parseDecimalTokenForSpeech = (rawToken = '') => {
  const compactToken = String(rawToken || '').replace(/\s+/g, '');
  if (!compactToken) return null;

  const hasComma = compactToken.includes(',');
  const hasDot = compactToken.includes('.');
  if (!hasComma && !hasDot) return null;

  // Chuẩn vi-VN có cả nghìn và thập phân: 1.234,56
  if (/^\d{1,3}(?:\.\d{3})+,\d+$/.test(compactToken)) {
    const [integerPart = '', decimalPart = ''] = compactToken.split(',', 2);
    return {
      integerDigits: integerPart.replace(/\./g, ''),
      decimalDigits: decimalPart,
    };
  }

  // Chuẩn en-US có cả nghìn và thập phân: 1,234.56
  if (/^\d{1,3}(?:,\d{3})+\.\d+$/.test(compactToken)) {
    const [integerPart = '', decimalPart = ''] = compactToken.split('.', 2);
    return {
      integerDigits: integerPart.replace(/,/g, ''),
      decimalDigits: decimalPart,
    };
  }

  if (hasComma && !hasDot) {
    // Dạng nghìn theo en-US: 1,000 -> không coi là thập phân.
    if (/^\d{1,3}(?:,\d{3})+$/.test(compactToken)) return null;
    // Dạng thập phân theo vi-VN: 1,75
    if (/^\d+,\d+$/.test(compactToken)) {
      const [integerPart = '', decimalPart = ''] = compactToken.split(',', 2);
      return {
        integerDigits: integerPart,
        decimalDigits: decimalPart,
      };
    }
    return null;
  }

  if (!hasComma && hasDot) {
    // Dạng nghìn theo vi-VN: 1.000 -> không coi là thập phân.
    if (/^\d{1,3}(?:\.\d{3})+$/.test(compactToken)) return null;
    // Dạng thập phân theo en-US: 1.75
    if (/^\d+\.\d+$/.test(compactToken)) {
      const [integerPart = '', decimalPart = ''] = compactToken.split('.', 2);
      return {
        integerDigits: integerPart,
        decimalDigits: decimalPart,
      };
    }
    return null;
  }

  return null;
};

// Chuẩn hóa số thập phân tổng quát về dạng đọc "x phẩy y", áp dụng cho cả câu hỏi và đáp án.
const normalizeDecimalNumberForSpeech = (text = '') => (
  String(text || '').replace(
    /(^|[^\p{L}\p{N}_])(\d[\d.,]*[.,]\d+)(?=$|[^\p{L}\p{N}_])/gu,
    (match, prefix, numericToken) => {
      const decimalToken = parseDecimalTokenForSpeech(numericToken);
      if (!decimalToken) return match;

      const spokenIntegerPart = toViIntegerWord(decimalToken.integerDigits);
      const spokenDecimalPart = String(decimalToken.decimalDigits || '')
        .split('')
        .map((digit) => toViUnitWord(digit))
        .filter(Boolean)
        .join(' ');
      if (!spokenIntegerPart || !spokenDecimalPart) return match;

      return `${prefix}${spokenIntegerPart} phẩy ${spokenDecimalPart}`;
    }
  )
);

// Chuẩn hóa số nguyên có dấu phân tách nghìn (1.000 | 1,000 | 1.000.000) thành chữ đọc.
// Rule này xử lý các token số nguyên có nhóm 3 chữ số, không đụng vào số thập phân.
const normalizeGroupedIntegerForSpeech = (text = '') => (
  String(text || '').replace(
    /(^|[^\p{L}\p{N}_])(\d{1,3}(?:[.,]\d{3})+)(?=$|[^\p{L}\p{N}_])/gu,
    (match, prefix, numericToken) => {
      const normalizedIntegerDigits = String(numericToken || '').replace(/[.,]/g, '');
      const spokenInteger = toViIntegerWord(normalizedIntegerDigits);
      if (!spokenInteger) return match;
      return `${prefix}${spokenInteger}`;
    }
  )
);

const isNumericToken = (value = '') => /^\d[\d.,]*$/.test(String(value || '').trim());

const normalizePlusForSpeech = (text = '') => (
  String(text || '')
    .replace(/\s+\+\s+/g, ' + ')
    .replace(
      /([\p{L}\p{N}_()[\]]+)\s\+\s([\p{L}\p{N}_()[\]]+)/gu,
      (_match, leftToken, rightToken) => {
        if (isNumericToken(leftToken) || isNumericToken(rightToken)) {
          return `${leftToken} cộng ${rightToken}`;
        }
        return `${leftToken} và ${rightToken}`;
      }
    )
);

// Chuẩn hóa khoảng số dùng dấu "-" về từ "đến" để TTS không đọc thành "trừ".
// Chỉ áp dụng khi hai vế đều là số, vì vậy không ảnh hưởng mã pháp lý kiểu "NĐ-CP".
const normalizeNumericRangeForSpeech = (text = '') => (
  String(text || '').replace(
    /(\d+(?:[.,]\d+)*)\s*-\s*(\d+(?:[.,]\d+)*)/g,
    '$1 đến $2'
  )
);

const normalizeInstallmentBatchForSpeech = (text = '') => (
  String(text || '').replace(
    /\bĐợt\s*(\d+(?:\s*,\s*\d+)+)\s*:\s*mỗi\s*(\d+(?:[.,]\d+)?)\s*%/giu,
    (match, batchText, percentValue) => {
      const steps = String(batchText || '')
        .split(',')
        .map((item) => String(item || '').trim())
        .filter((item) => /^\d+$/.test(item));
      if (steps.length < 2) return match;
      const stepPhrase = steps.map((item) => `đợt ${item}`).join(', ');
      return `${stepPhrase}: mỗi đợt ${percentValue} phần trăm`;
    }
  )
);

// Gộp cụm ba chấm để tránh TTS đọc "chấm chấm chấm" hoặc tự thêm từ ở tốc độ thấp.
const normalizeEllipsisForSpeech = (text = '') => (
  String(text || '')
    .replace(/(?:\s*\.\s*){3,}/g, '. ')
    .replace(/…+/g, '. ')
);

// Giảm nhiễu do dấu câu lặp liên tiếp để nhịp đọc ổn định hơn.
const normalizeRepeatedPunctuationForSpeech = (text = '') => (
  String(text || '')
    .replace(/([,;:!?])\s*(?:\1\s*)+/g, '$1 ')
    .replace(/\.\s*(?=\.)/g, '')
);

// Chuẩn hóa cụm gạch dưới dạng điền khuyết (ví dụ: "_____") thành token nghỉ.
// Việc dùng token giúp tách biệt xử lý nghỉ khỏi các bước thay dấu câu phía sau.
const normalizeBlankPlaceholderForSpeech = (text = '') => (
  String(text || '').replace(
    /\s*(?:_{3,}\s*){1,}\s*/g,
    ` ${BLANK_PLACEHOLDER_PAUSE_TOKEN} `
  )
);

// Chuyển token nghỉ thành chuỗi pause thực tế để TTS ngắt nhịp tại vị trí điền khuyết.
const applyBlankPlaceholderPauseToken = (text = '') => (
  String(text || '').split(BLANK_PLACEHOLDER_PAUSE_TOKEN).join(BLANK_PLACEHOLDER_PAUSE_FALLBACK)
);

const normalizePunctuationForSpeech = (text = '') => (
  String(text || '')
    .replace(/\(\s*/g, ', ')
    .replace(/\s*\)/g, ', ')
    .replace(/\s*;\s*/g, '. ')
    .replace(/\s*:\s*/g, ': ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/([.!?])(?=\S)/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim()
);

const normalizePercentForSpeech = (text = '') => (
  String(text || '').replace(/(\d+(?:[.,]\d+)?)\s*%/g, (_match, rawValue) => {
    const normalizedValue = String(rawValue || '').trim();
    // Với phần trăm dạng số nguyên, đọc thành chữ để tránh TTS đọc rời từng chữ số.
    if (/^\d+$/.test(normalizedValue)) {
      const spokenNumber = toViIntegerWord(normalizedValue);
      if (spokenNumber) {
        return `${spokenNumber} phần trăm`;
      }
    }
    // Với phần trăm thập phân (0,05 | 0.05), đọc dạng "không phẩy không năm".
    const compactDecimalValue = normalizedValue.replace(/\s+/g, '');
    if (/^\d+[.,]\d+$/.test(compactDecimalValue)) {
      const [integerPart = '', decimalPart = ''] = compactDecimalValue.split(/[.,]/, 2);
      const spokenIntegerPart = toViIntegerWord(integerPart);
      const spokenDecimalPart = decimalPart
        .split('')
        .map((digit) => toViUnitWord(digit))
        .filter(Boolean)
        .join(' ');
      if (spokenIntegerPart && spokenDecimalPart) {
        return `${spokenIntegerPart} phẩy ${spokenDecimalPart} phần trăm`;
      }
    }
    // Giữ nguyên số khi có phần thập phân để tránh suy diễn sai giá trị.
    return `${normalizedValue} phần trăm`;
  })
);

// Chuẩn hóa cụm đơn vị thời gian sau phần trăm: "/ngày" -> "mỗi ngày", "/năm" -> "mỗi năm".
// Rule này chỉ áp dụng sau cụm "phần trăm" để không ảnh hưởng đường dẫn hoặc mẫu ký tự khác.
const normalizePercentPeriodForSpeech = (text = '') => (
  String(text || '').replace(
    /\bphần trăm\s*\/\s*(ngày|tháng|năm)\b/giu,
    (_match, periodUnit) => `phần trăm mỗi ${String(periodUnit || '').trim()}`
  )
);

// Nhận diện đáp án chỉ chứa giá trị số để giữ đúng nội dung người dùng nhập.
const isNumericOnlyOptionText = (text = '') => /^[+-]?\d+(?:[.,]\d+)?$/.test(String(text || '').trim());

// Chuẩn hóa đáp án quá ngắn thành cụm tự nhiên hơn, nhưng không suy diễn ngữ cảnh khi chỉ có số.
const normalizeCompactOptionTextForSpeech = (text = '') => {
  const source = String(text || '').trim();
  if (!source) return '';

  // Bỏ dấu kết câu ở cuối để kiểm tra kiểu dữ liệu mà không làm mất nội dung gốc gửi TTS.
  const compactValue = source.replace(/[.,?!…]+$/g, '').trim();
  if (isNumericOnlyOptionText(compactValue)) {
    return source;
  }

  // Trường hợp đáp án chỉ là phần trăm: thêm ngữ cảnh "mức ...".
  if (/^\d+(?:[.,]\d+)?\s*phần trăm$/i.test(compactValue)) {
    return `mức ${compactValue}`;
  }

  return source;
};

const normalizeTextForSpeechDelivery = (text = '', targetType = VOICE_TARGET_TYPE.QUESTION) => {
  const source = String(text || '').trim();
  if (!source) return '';

  let normalized = normalizePlusForSpeech(
    normalizeNumericRangeForSpeech(
      normalizeCurrencyAmountForSpeech(
        normalizeDateForSpeech(normalizeLegalDocumentReferenceForSpeech(source))
      )
    )
  )
    .replace(/&/g, ' và ');

  // Chuẩn hóa ba chấm và dấu câu lặp trước khi tách nhịp để tránh đọc sai ở tốc độ thấp.
  normalized = normalizeEllipsisForSpeech(normalized);
  normalized = normalizeRepeatedPunctuationForSpeech(normalized);
  normalized = normalizeInstallmentBatchForSpeech(normalized);
  // Đưa cụm điền khuyết về token nghỉ trước khi chuẩn hóa dấu câu.
  normalized = normalizeBlankPlaceholderForSpeech(normalized);
  normalized = normalizePercentForSpeech(normalized);
  // Chuẩn hóa số thập phân thường (ví dụ: 1,75 | 2.45 | 1.234,56) để TTS đọc rõ "phẩy".
  normalized = normalizeDecimalNumberForSpeech(normalized);
  // Chuẩn hóa số nguyên có tách nghìn để đọc đúng đơn vị lớn (nghìn/triệu/tỷ...).
  normalized = normalizeGroupedIntegerForSpeech(normalized);
  // Chuyển cú pháp lãi suất kiểu "%/ngày" thành lời đọc tự nhiên "phần trăm mỗi ngày".
  normalized = normalizePercentPeriodForSpeech(normalized);
  // Chuẩn hóa "/" còn lại giữa hai cụm chữ thành "hoặc" để tránh đọc thành "trên".
  normalized = normalizeSlashAsOrForSpeech(normalized);
  normalized = normalizePunctuationForSpeech(normalized);
  // Áp token nghỉ ở bước cuối để tránh bị các regex dấu câu làm sai nhịp ngắt.
  normalized = applyBlankPlaceholderPauseToken(normalized);

  if (targetType !== VOICE_TARGET_TYPE.OPTION) {
    return normalized;
  }

  // Đáp án ngắn cần xử lý riêng để giữ đúng nghĩa và tránh provider đọc sai ngữ cảnh.
  normalized = normalizeCompactOptionTextForSpeech(normalized);

  // Chỉ mở rộng nhãn đáp án A-D khi đó là token độc lập.
  // Không dùng \b vì biên từ ASCII có thể bắt nhầm chữ cái nằm trong từ tiếng Việt.
  normalized = normalized
    .replace(
      /(?<![\p{L}\p{N}_])([A-D])\s*,\s*([A-D])\s*,\s*và\s*([A-D])(?![\p{L}\p{N}_])/gu,
      'phương án $1, phương án $2 và phương án $3'
    )
    .replace(
      /(?<![\p{L}\p{N}_])([A-D])\s*,\s*([A-D])\s*và\s*([A-D])(?![\p{L}\p{N}_])/gu,
      'phương án $1, phương án $2 và phương án $3'
    )
    .replace(
      /(?<![\p{L}\p{N}_])([A-D])\s*và\s*([A-D])(?![\p{L}\p{N}_])/gu,
      'phương án $1 và phương án $2'
    );

  return normalized.replace(/\s+/g, ' ').trim();
};
// Chuẩn hóa nội dung theo cùng quy tắc với lúc lưu câu hỏi để giọng đọc luôn khớp dữ liệu.
const normalizeTextForTts = async (text, options = {}) => {
  const normalizedTargetType = normalizeVoiceTargetType(options?.targetType);
  const normalizedText = capitalizeFirstCharacter(normalizeQuestionContent(text));
  if (!normalizedText) {
    return {
      normalizedText: '',
      expandedText: '',
      appliedAbbreviations: [],
    };
  }

  // Mở rộng từ viết tắt để provider đọc đúng cụm chuyên ngành.
  const replacementResult = await ttsAbbreviationService.replaceAbbreviationsInText(normalizedText, {
    targetType: normalizedTargetType,
  });
  const ttsReadyText = normalizeTextForSpeechDelivery(
    replacementResult.expandedText || normalizedText,
    normalizedTargetType
  );
  return {
    normalizedText,
    expandedText: ttsReadyText || normalizedText,
    appliedAbbreviations: Array.isArray(replacementResult.appliedAbbreviations)
      ? replacementResult.appliedAbbreviations
      : [],
  };
};

const downloadAudioAsBuffer = async (audioUrl) => {
  const response = await fetch(audioUrl, { method: 'GET' });
  if (!response.ok) {
    const error = buildError('Không thể tải file audio từ dịch vụ TTS.', response.status || 502);
    throw error;
  }

  const contentType = String(response.headers.get('content-type') || '').trim();
  const arrayBuffer = await response.arrayBuffer();
  if (!arrayBuffer || arrayBuffer.byteLength === 0) {
    throw buildError('Dữ liệu audio trả về rỗng, không thể lưu vào hệ thống.', 502);
  }

  return {
    buffer: Buffer.from(arrayBuffer),
    contentType: contentType || DEFAULT_AUDIO_CONTENT_TYPE,
  };
};

const validateGenerateVoiceInput = async ({
  text,
  voiceCode,
  speedRate,
  questionId,
  targetType,
  optionId,
}) => {
  const textResult = await normalizeTextForTts(text, { targetType });
  const normalizedText = textResult.normalizedText;
  const expandedText = textResult.expandedText;
  const appliedAbbreviations = textResult.appliedAbbreviations;
  if (!normalizedText) {
    throw buildError('Nội dung câu hỏi đang trống, không thể tạo giọng đọc.', 400);
  }

  const maxTextLength = readMaxTextLength();
  if (expandedText.length > maxTextLength) {
    throw buildError(`Nội dung câu hỏi vượt giới hạn ${maxTextLength} ký tự cho tính năng chuyển giọng nói.`, 400);
  }

  const normalizedVoiceCode = String(voiceCode || '').trim();
  const normalizedSpeedRate = normalizeSpeedRateInput(speedRate);
  const normalizedTargetType = normalizeVoiceTargetType(targetType);
  const normalizedQuestionId = normalizeQuestionIdForFileName(questionId);
  if (!normalizedQuestionId) {
    throw buildError('Vui lòng lưu câu hỏi trước khi tạo giọng đọc để hệ thống dùng đúng ID làm tên file audio.', 400);
  }

  const normalizedOptionId = normalizeOptionIdForFileName(optionId);
  if (normalizedTargetType === VOICE_TARGET_TYPE.OPTION && !normalizedOptionId) {
    throw buildError('Thiếu ID đáp án để tạo giọng đọc cho đáp án.', 400);
  }

  return {
    normalizedText,
    expandedText,
    appliedAbbreviations,
    normalizedVoiceCode,
    normalizedSpeedRate,
    normalizedTargetType,
    normalizedQuestionId,
    normalizedOptionId,
  };
};

const updateJobProgress = (jobId, progressPayload = {}) => {
  updateBulkActionJobProgress(jobId, {
    total: 4,
    processed: Number.isInteger(progressPayload.processed) ? progressPayload.processed : 0,
    percent: Number.isFinite(progressPayload.percent) ? progressPayload.percent : 0,
    stage: progressPayload.stage || '',
    detail: progressPayload.detail || null,
  });
};

const getCompletedVoiceJobOrThrow = (jobId) => {
  const normalizedJobId = normalizeVoiceJobId(jobId);
  if (!normalizedJobId) {
    throw buildError('Thiếu mã job tạo giọng đọc.', 400);
  }

  const job = findBulkActionJob(normalizedJobId);
  if (!job || String(job.module || '').trim() !== QUESTION_VOICE_JOB_MODULE) {
    throw buildError('Không tìm thấy job tạo giọng đọc hoặc job đã hết hạn.', 404);
  }

  if (String(job.status || '').trim() !== 'completed') {
    throw buildError('Job tạo giọng đọc chưa hoàn tất, chưa thể xác nhận lưu audio.', 409);
  }

  return job;
};

const questionVoiceService = {
  // Tạo job nền để tránh request chờ quá lâu khi dịch vụ TTS xử lý chậm.
  async startGenerateQuestionVoiceJob({
    text,
    voiceCode = '',
    speedRate = DEFAULT_SPEED_RATE,
    questionId = '',
    targetType = VOICE_TARGET_TYPE.QUESTION,
    optionId = '',
    requestedBy = null,
  } = {}) {
    const {
      normalizedText,
      expandedText,
      appliedAbbreviations,
      normalizedVoiceCode,
      normalizedSpeedRate,
      normalizedTargetType,
      normalizedQuestionId,
      normalizedOptionId,
    } = await validateGenerateVoiceInput({
      text,
      voiceCode,
      speedRate,
      questionId,
      targetType,
      optionId,
    });

    const jobRecord = createBulkActionJob({
      module: QUESTION_VOICE_JOB_MODULE,
      action: QUESTION_VOICE_JOB_ACTION,
      metadata: {
        textLength: expandedText.length,
        voiceCode: normalizedVoiceCode || '',
        speedRate: normalizedSpeedRate,
        questionId: normalizedQuestionId || '',
        targetType: normalizedTargetType,
        optionId: normalizedOptionId || '',
        requestedBy: requestedBy || null,
        abbreviationCount: appliedAbbreviations.length,
      },
    });

    setImmediate(async () => {
      const runningJob = markBulkActionJobRunning(jobRecord.jobId);
      if (!runningJob) return;

      try {
        updateJobProgress(jobRecord.jobId, {
          processed: 1,
          percent: 20,
          stage: 'requesting_provider',
          detail: {
            message: 'Đang gửi yêu cầu chuyển giọng nói.',
          },
        });

        const ttsResult = await generateEverAiSpeech({
          text: expandedText,
          voiceCode: normalizedVoiceCode,
          speedRate: normalizedSpeedRate,
          onProgress: (progress) => {
            if (progress?.stage === 'provider_processing') {
              updateJobProgress(jobRecord.jobId, {
                processed: 2,
                percent: 45,
                stage: 'provider_processing',
                detail: progress.detail || null,
              });
            }
          },
        });

        updateJobProgress(jobRecord.jobId, {
          processed: 3,
          percent: 85,
          stage: 'provider_completed',
          detail: {
            providerRequestId: ttsResult.requestId,
          },
        });

        markBulkActionJobCompleted(jobRecord.jobId, {
          // Chỉ lưu dữ liệu preview tạm thời; chưa upload S3 ở bước tạo giọng đọc.
          providerAudioUrl: ttsResult.audioUrl,
          previewAudioUrl: ttsResult.audioUrl,
          providerRequestId: ttsResult.requestId,
          // Lưu cả bản gốc và bản đã mở rộng để thuận tiện đối chiếu khi cần debug.
          normalizedText,
          expandedText,
          appliedAbbreviations,
          voiceCode: normalizedVoiceCode || '',
          speedRate: normalizedSpeedRate,
          questionId: normalizedQuestionId,
          targetType: normalizedTargetType,
          optionId: normalizedOptionId || '',
        });
      } catch (error) {
        markBulkActionJobFailed(jobRecord.jobId, {
          message: error?.message || 'Tạo giọng đọc thất bại.',
          status: Number.isInteger(error?.status) ? error.status : 500,
        });
      }
    });

    return buildBulkActionJobResponse(jobRecord);
  },

  // Xác nhận lưu audio lên S3 khi người dùng bấm lưu form câu hỏi.
  async commitQuestionVoiceFromJob({
    jobId = '',
    questionId = '',
    targetType = VOICE_TARGET_TYPE.QUESTION,
    optionId = '',
    requestedBy = '',
  } = {}) {
    const normalizedQuestionId = normalizeQuestionIdForFileName(questionId);
    if (!normalizedQuestionId) {
      throw buildError('Thiếu ID câu hỏi để lưu audio lên S3.', 400);
    }
    const normalizedTargetType = normalizeVoiceTargetType(targetType);
    const normalizedOptionId = normalizeOptionIdForFileName(optionId);
    if (normalizedTargetType === VOICE_TARGET_TYPE.OPTION && !normalizedOptionId) {
      throw buildError('Thiếu ID đáp án để lưu audio lên S3.', 400);
    }

    const job = getCompletedVoiceJobOrThrow(jobId);
    const result = job?.result && typeof job.result === 'object' ? job.result : {};
    const jobQuestionId = normalizeQuestionIdForFileName(result?.questionId || job?.metadata?.questionId || '');
    const jobTargetType = normalizeVoiceTargetType(result?.targetType || job?.metadata?.targetType || '');
    const jobOptionId = normalizeOptionIdForFileName(result?.optionId || job?.metadata?.optionId || '');
    if (jobQuestionId && jobQuestionId !== normalizedQuestionId) {
      throw buildError('Job giọng đọc không khớp với câu hỏi hiện tại.', 409);
    }
    if (jobTargetType !== normalizedTargetType) {
      throw buildError('Job giọng đọc không khớp loại mục tiêu hiện tại.', 409);
    }
    if (jobTargetType === VOICE_TARGET_TYPE.OPTION && jobOptionId !== normalizedOptionId) {
      throw buildError('Job giọng đọc không khớp đáp án hiện tại.', 409);
    }

    const committedAudioKey = String(result?.audioKey || '').trim();
    const committedQuestionId = normalizeQuestionIdForFileName(result?.committedQuestionId || '');
    const committedTargetType = normalizeVoiceTargetType(result?.committedTargetType || '');
    const committedOptionId = normalizeOptionIdForFileName(result?.committedOptionId || '');
    const isSameCommittedTarget = committedTargetType === normalizedTargetType
      && (
        normalizedTargetType !== VOICE_TARGET_TYPE.OPTION
        || committedOptionId === normalizedOptionId
      );
    if (committedAudioKey && committedQuestionId === normalizedQuestionId && isSameCommittedTarget) {
      return {
        audioKey: committedAudioKey,
        audioUrl: String(result?.audioUrl || '').trim(),
        questionId: normalizedQuestionId,
        targetType: normalizedTargetType,
        optionId: normalizedTargetType === VOICE_TARGET_TYPE.OPTION ? normalizedOptionId : '',
        providerRequestId: String(result?.providerRequestId || '').trim(),
        committedAt: Number(result?.committedAt || 0) || Date.now(),
      };
    }

    const providerAudioUrl = String(result?.providerAudioUrl || result?.previewAudioUrl || '').trim();
    if (!providerAudioUrl) {
      throw buildError('Job giọng đọc đã hoàn tất nhưng thiếu dữ liệu audio để lưu lên S3.', 409);
    }

    const downloadedAudio = await downloadAudioAsBuffer(providerAudioUrl);
    // Chuẩn hóa đường dẫn key theo từng loại mục tiêu để dễ quản lý vòng đời audio trên S3.
    const uploadFolder = normalizedTargetType === VOICE_TARGET_TYPE.OPTION
      ? `voices/questions/${normalizedQuestionId}/options`
      : `voices/questions/${normalizedQuestionId}`;
    const uploadBaseName = normalizedTargetType === VOICE_TARGET_TYPE.OPTION
      ? normalizedOptionId
      : normalizedQuestionId;
    const uploadedAudio = await uploadBufferToS3({
      buffer: downloadedAudio.buffer,
      contentType: downloadedAudio.contentType,
      folder: uploadFolder,
      baseName: uploadBaseName,
      originalName: `${uploadBaseName}.mp3`,
      // Luôn sinh key phiên bản mới để tránh cache CDN trả về file cũ khi audio được tạo lại.
      // Cách này giúp frontend nhận audioKey mới và phát đúng bản ghi âm vừa commit.
      appendUuid: true,
      metadata: {
        provider: 'everai',
        committedBy: String(requestedBy || '').trim(),
        targetType: normalizedTargetType,
        optionId: normalizedTargetType === VOICE_TARGET_TYPE.OPTION ? normalizedOptionId : '',
      },
    });

    const committedAt = Date.now();
    job.result = {
      ...result,
      audioKey: uploadedAudio.key,
      audioUrl: uploadedAudio.url,
      committedAt,
      committedQuestionId: normalizedQuestionId,
      committedTargetType: normalizedTargetType,
      committedOptionId: normalizedTargetType === VOICE_TARGET_TYPE.OPTION ? normalizedOptionId : '',
      committedBy: String(requestedBy || '').trim(),
    };

    return {
      audioKey: uploadedAudio.key,
      audioUrl: uploadedAudio.url,
      questionId: normalizedQuestionId,
      targetType: normalizedTargetType,
      optionId: normalizedTargetType === VOICE_TARGET_TYPE.OPTION ? normalizedOptionId : '',
      providerRequestId: String(result?.providerRequestId || '').trim(),
      committedAt,
    };
  },

  // Upload file audio thủ công lên S3 để gắn vào câu hỏi/đáp án thay cho luồng TTS tự động.
  async uploadQuestionVoiceFile({
    questionId = '',
    targetType = VOICE_TARGET_TYPE.QUESTION,
    optionId = '',
    file = null,
    requestedBy = '',
  } = {}) {
    const normalizedQuestionId = normalizeQuestionIdForFileName(questionId);
    if (!normalizedQuestionId) {
      throw buildError('Thiếu ID câu hỏi để upload audio.', 400);
    }

    const normalizedTargetType = normalizeVoiceTargetType(targetType);
    const normalizedOptionId = normalizeOptionIdForFileName(optionId);
    if (normalizedTargetType === VOICE_TARGET_TYPE.OPTION && !normalizedOptionId) {
      throw buildError('Thiếu ID đáp án để upload audio.', 400);
    }

    const fileBuffer = file?.buffer || null;
    if (!fileBuffer || !Buffer.isBuffer(fileBuffer) || fileBuffer.length === 0) {
      throw buildError('File audio tải lên đang rỗng hoặc không hợp lệ.', 400);
    }

    const uploadFolder = normalizedTargetType === VOICE_TARGET_TYPE.OPTION
      ? `voices/questions/${normalizedQuestionId}/options`
      : `voices/questions/${normalizedQuestionId}`;
    const uploadBaseName = normalizedTargetType === VOICE_TARGET_TYPE.OPTION
      ? normalizedOptionId
      : normalizedQuestionId;
    const originalName = String(file?.originalname || `${uploadBaseName}.mp3`).trim() || `${uploadBaseName}.mp3`;
    const uploadedAudio = await uploadBufferToS3({
      buffer: fileBuffer,
      contentType: String(file?.mimetype || DEFAULT_AUDIO_CONTENT_TYPE).trim() || DEFAULT_AUDIO_CONTENT_TYPE,
      folder: uploadFolder,
      baseName: uploadBaseName,
      originalName,
      appendUuid: true,
      metadata: {
        provider: 'manual_upload',
        uploadedBy: String(requestedBy || '').trim(),
        targetType: normalizedTargetType,
        optionId: normalizedTargetType === VOICE_TARGET_TYPE.OPTION ? normalizedOptionId : '',
      },
    });

    return {
      audioKey: uploadedAudio.key,
      audioUrl: uploadedAudio.url,
      questionId: normalizedQuestionId,
      targetType: normalizedTargetType,
      optionId: normalizedTargetType === VOICE_TARGET_TYPE.OPTION ? normalizedOptionId : '',
      uploadedAt: Date.now(),
    };
  },

  // Trả trạng thái job để frontend polling và cập nhật UI theo thời gian thực.
  getGenerateQuestionVoiceJobStatus(jobId) {
    const job = findBulkActionJob(jobId);
    if (!job || String(job.module || '').trim() !== QUESTION_VOICE_JOB_MODULE) {
      throw buildError('Không tìm thấy job tạo giọng đọc hoặc job đã hết hạn.', 404);
    }

    return buildBulkActionJobResponse(job);
  },
};

export default questionVoiceService;
