import multer from 'multer';

const storage = multer.memoryStorage();

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/x-pn-wav',
  'audio/aac',
  'audio/mp4',
  'audio/x-m4a',
  'audio/ogg',
  'audio/webm',
]);

const hasAllowedAudioExtension = (fileName = '') => (
  /\.(mp3|wav|aac|m4a|ogg|webm)$/i.test(String(fileName || '').trim())
);

const fileFilter = (req, file, cb) => {
  const normalizedMimeType = String(file?.mimetype || '').trim().toLowerCase();
  if (ALLOWED_AUDIO_MIME_TYPES.has(normalizedMimeType) || hasAllowedAudioExtension(file?.originalname)) {
    cb(null, true);
    return;
  }

  cb(
    new Error('Định dạng file audio không hợp lệ. Chỉ chấp nhận mp3, wav, aac, m4a, ogg, webm.'),
    false
  );
};

const uploadAudio = multer({
  storage,
  limits: {
    fileSize: 30 * 1024 * 1024,
  },
  fileFilter,
});

export default uploadAudio;

