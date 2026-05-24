const DEFAULT_EVERAI_TTS_BASE_URL = 'https://www.everai.vn/api/v1';
const DEFAULT_POLL_INTERVAL_MS = 2000;
const DEFAULT_TIMEOUT_MS = 90 * 1000;
const DEFAULT_SPEED_RATE = 1;
const MIN_SPEED_RATE = 0.5;
const MAX_SPEED_RATE = 2;

const TTS_SUCCESS_STATUS = new Set(['success', 'done', 'completed', 'complete']);
const TTS_FAILED_STATUS = new Set(['failed', 'error', 'canceled', 'cancelled']);

const toTrimmedString = (value) => String(value ?? '').trim();

const readNumberEnv = (key, fallback) => {
  const rawValue = toTrimmedString(process.env[key]);
  if (!rawValue) return fallback;

  const parsed = Number.parseInt(rawValue, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const normalizeSpeedRate = (value, fallback = DEFAULT_SPEED_RATE) => {
  const parsed = Number.parseFloat(String(value ?? '').trim());
  if (!Number.isFinite(parsed)) return fallback;
  if (parsed < MIN_SPEED_RATE || parsed > MAX_SPEED_RATE) return fallback;
  return Number(parsed.toFixed(2));
};

const sleep = (durationMs) => new Promise((resolve) => {
  setTimeout(resolve, durationMs);
});

const buildProviderError = (message, status = 502) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const getEverAiConfig = () => {
  const apiKey = toTrimmedString(process.env.EVERAI_TTS_API_KEY);
  const baseUrl = toTrimmedString(process.env.EVERAI_TTS_BASE_URL) || DEFAULT_EVERAI_TTS_BASE_URL;
  const defaultVoiceCode = toTrimmedString(process.env.EVERAI_TTS_DEFAULT_VOICE_CODE);
  const pollIntervalMs = readNumberEnv('EVERAI_TTS_POLL_INTERVAL_MS', DEFAULT_POLL_INTERVAL_MS);
  const timeoutMs = readNumberEnv('EVERAI_TTS_TIMEOUT_MS', DEFAULT_TIMEOUT_MS);
  // Tốc độ mặc định dùng khi request không truyền speedRate từ UI.
  const defaultSpeedRate = normalizeSpeedRate(process.env.EVERAI_TTS_DEFAULT_SPEED_RATE, DEFAULT_SPEED_RATE);

  if (!apiKey) {
    throw buildProviderError('Thiếu cấu hình EVERAI_TTS_API_KEY cho dịch vụ chuyển văn bản thành giọng nói.', 500);
  }

  return {
    apiKey,
    baseUrl: baseUrl.replace(/\/+$/g, ''),
    defaultVoiceCode,
    defaultSpeedRate,
    pollIntervalMs,
    timeoutMs,
  };
};

const normalizeTtsStatus = (value) => toTrimmedString(value).toLowerCase();

const pickFirstString = (...values) => {
  for (const value of values) {
    const normalized = toTrimmedString(value);
    if (normalized) return normalized;
  }
  return '';
};

const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// Quét đệ quy payload để tìm khóa tương thích giữa nhiều phiên bản API provider.
const findFirstValueByKeys = (source, candidateKeys = []) => {
  if (!isPlainObject(source) || !Array.isArray(candidateKeys) || candidateKeys.length === 0) {
    return '';
  }

  const normalizedKeys = candidateKeys.map((item) => toTrimmedString(item)).filter(Boolean);
  const queue = [source];
  const visited = new Set();

  while (queue.length > 0) {
    const current = queue.shift();
    if (!isPlainObject(current) || visited.has(current)) continue;
    visited.add(current);

    for (const key of normalizedKeys) {
      const value = current[key];
      if (typeof value === 'string' || typeof value === 'number') {
        const normalized = toTrimmedString(value);
        if (normalized) return normalized;
      }
    }

    Object.values(current).forEach((child) => {
      if (isPlainObject(child)) {
        queue.push(child);
        return;
      }
      if (Array.isArray(child)) {
        child.forEach((item) => {
          if (isPlainObject(item)) queue.push(item);
        });
      }
    });
  }

  return '';
};

// Một số trường hợp provider trả HTTP 200 nhưng thất bại nghiệp vụ nằm trong body.
const extractProviderBusinessError = (payload) => {
  const providerStatus = payload?.status;
  const providerSuccess = payload?.success;
  const message = pickFirstString(
    payload?.error_message,
    payload?.message,
    payload?.error?.message,
    payload?.data?.error_message,
    payload?.data?.message,
    payload?.result?.error_message,
    payload?.result?.message
  );

  const hasFailCode = Number(providerStatus) === 0;
  const hasFailFlag = providerSuccess === false;
  const hasFailureWord = /\berror|fail|invalid\b/i.test(message);

  if (hasFailCode || hasFailFlag || hasFailureWord) {
    return message || 'Dịch vụ TTS trả về lỗi nghiệp vụ.';
  }
  return '';
};

const ensureOkResponse = async (response, fallbackMessage) => {
  if (response.ok) return;

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const providerMessage = pickFirstString(
    payload?.message,
    payload?.error?.message,
    payload?.error
  );
  throw buildProviderError(
    providerMessage || fallbackMessage || 'Dịch vụ TTS trả về lỗi không xác định.',
    response.status || 502
  );
};

const createEverAiRequest = async ({
  text,
  voiceCode = '',
  speedRate = DEFAULT_SPEED_RATE,
}) => {
  const config = getEverAiConfig();
  const resolvedVoiceCode = toTrimmedString(voiceCode) || config.defaultVoiceCode;
  // Đảm bảo luôn gửi tốc độ hợp lệ trong khoảng backend đã chốt.
  const resolvedSpeedRate = normalizeSpeedRate(speedRate, config.defaultSpeedRate);
  const requestBody = {
    input_text: text,
    ...(resolvedVoiceCode ? { voice_code: resolvedVoiceCode } : {}),
    speed_rate: resolvedSpeedRate,
  };

  const response = await fetch(`${config.baseUrl}/tts`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  });

  await ensureOkResponse(response, 'Không thể tạo yêu cầu TTS đến EverAI.');
  const payload = await response.json();

  const providerBusinessError = extractProviderBusinessError(payload);
  if (providerBusinessError) {
    throw buildProviderError(providerBusinessError, 502);
  }

  const requestId = findFirstValueByKeys(payload, [
    'request_id',
    'requestId',
    'requestID',
    'request_uuid',
    'requestUuid',
    'job_id',
    'jobId',
    'jobID',
    'id',
  ]);
  const immediateAudioUrl = findFirstValueByKeys(payload, [
    'audio_link',
    'audio_url',
    'audioLink',
    'audioUrl',
  ]);

  if (!requestId && immediateAudioUrl) {
    return {
      requestId: '',
      voiceCode: resolvedVoiceCode,
      speedRate: resolvedSpeedRate,
      audioUrl: immediateAudioUrl,
    };
  }

  if (!requestId) {
    const payloadKeys = Object.keys(payload || {}).join(', ');
    throw buildProviderError(`EverAI không trả về request_id hợp lệ. payloadKeys=[${payloadKeys}]`, 502);
  }

  return {
    requestId,
    voiceCode: resolvedVoiceCode,
    speedRate: resolvedSpeedRate,
    audioUrl: '',
  };
};

const fetchEverAiRequestDetailPayload = async (config, requestId, endpointPath) => {
  const response = await fetch(`${config.baseUrl}${endpointPath}/${encodeURIComponent(requestId)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
  });

  await ensureOkResponse(response, 'Không thể lấy trạng thái yêu cầu TTS từ EverAI.');
  return response.json();
};

const getEverAiRequestDetail = async (requestId) => {
  const config = getEverAiConfig();
  let payload = null;

  try {
    payload = await fetchEverAiRequestDetailPayload(config, requestId, '/tts');
  } catch (error) {
    if (Number.isInteger(error?.status) && [400, 404, 405].includes(error.status)) {
      payload = await fetchEverAiRequestDetailPayload(config, requestId, '/jobs');
    } else {
      throw error;
    }
  }

  const providerBusinessError = extractProviderBusinessError(payload);
  if (providerBusinessError) {
    throw buildProviderError(providerBusinessError, 502);
  }

  const status = normalizeTtsStatus(findFirstValueByKeys(payload, [
    'status',
    'state',
  ]));
  const audioUrl = findFirstValueByKeys(payload, [
    'audio_link',
    'audio_url',
    'audioLink',
    'audioUrl',
  ]);

  return {
    status,
    audioUrl,
    raw: payload,
  };
};

export const generateEverAiSpeech = async ({
  text,
  voiceCode = '',
  speedRate = DEFAULT_SPEED_RATE,
  onProgress = null,
}) => {
  const config = getEverAiConfig();
  const normalizedText = toTrimmedString(text);

  if (!normalizedText) {
    throw buildProviderError('Nội dung văn bản chuyển giọng nói không hợp lệ.', 400);
  }

  const created = await createEverAiRequest({
    text: normalizedText,
    voiceCode,
    speedRate,
  });

  if (created.audioUrl) {
    return {
      requestId: created.requestId || '',
      audioUrl: created.audioUrl,
      speedRate: created.speedRate,
      status: 'done',
    };
  }

  if (typeof onProgress === 'function') {
    onProgress({
      stage: 'provider_requested',
      detail: {
        requestId: created.requestId,
      },
    });
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt < config.timeoutMs) {
    const detail = await getEverAiRequestDetail(created.requestId);

    if (detail.audioUrl) {
      return {
        requestId: created.requestId,
        audioUrl: detail.audioUrl,
        speedRate: created.speedRate,
        status: detail.status || 'success',
      };
    }

    if (TTS_SUCCESS_STATUS.has(detail.status)) {
      throw buildProviderError('Yêu cầu TTS đã hoàn tất nhưng chưa nhận được liên kết audio.', 502);
    }

    if (TTS_FAILED_STATUS.has(detail.status)) {
      throw buildProviderError('EverAI xử lý TTS thất bại. Vui lòng kiểm tra lại nội dung hoặc giọng đọc.', 502);
    }

    if (typeof onProgress === 'function') {
      onProgress({
        stage: 'provider_processing',
        detail: {
          requestId: created.requestId,
          providerStatus: detail.status || 'processing',
        },
      });
    }

    await sleep(config.pollIntervalMs);
  }

  throw buildProviderError('Quá thời gian chờ dịch vụ TTS phản hồi. Vui lòng thử lại sau.', 504);
};

export default {
  generateEverAiSpeech,
};
