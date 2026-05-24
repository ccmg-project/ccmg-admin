import mongoose from 'mongoose';

const ttsAbbreviationSchema = new mongoose.Schema(
  {
    abbreviation: {
      type: String,
      required: true,
      trim: true,
    },
    // Khóa chuẩn hóa dùng cho unique index, tránh trùng khác hoa/thường hoặc khoảng trắng thừa.
    abbreviationKey: {
      type: String,
      required: true,
      trim: true,
      unique: true,
      index: true,
    },
    expansion: {
      type: String,
      required: true,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    priority: {
      type: Number,
      default: 0,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

ttsAbbreviationSchema.virtual('id').get(function getId() {
  return this._id.toHexString();
});

const TtsAbbreviation = mongoose.model(
  'TtsAbbreviation',
  ttsAbbreviationSchema,
  'tts_abbreviations'
);

export default TtsAbbreviation;

