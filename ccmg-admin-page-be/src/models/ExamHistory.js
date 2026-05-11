import mongoose from 'mongoose';

const examHistoryAnswerSchema = new mongoose.Schema(
  {
    questionId: { type: mongoose.Schema.Types.Mixed, required: true },
    questionSnapshot: {
      content: { type: String, default: '' },
      options: { type: Array, default: [] },
      explanation: { type: String, default: '' },
    },
    questionStatus: { type: String, default: 'active' },
  },
  {
    _id: false,
    strict: false,
  }
);

const examHistorySchema = new mongoose.Schema(
  {
    answers: { type: [examHistoryAnswerSchema], default: [] },
  },
  {
    strict: false,
    versionKey: false,
    timestamps: false,
  }
);

const ExamHistory =
  mongoose.models.ExamHistory
  || mongoose.model('ExamHistory', examHistorySchema, 'examhistories');

export default ExamHistory;
