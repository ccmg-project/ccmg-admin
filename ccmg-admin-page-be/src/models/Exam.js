import mongoose from 'mongoose';

const examQuestionSchema = new mongoose.Schema({
    order: { type: Number, required: true },
    questionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true }
});

const examSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
        },
        category: {
            type: String, // "CO_SO", "CHUYEN_MON"
            required: true,
            index: true
        },
        type: {
            type: String,
            required: true,
            enum: ['multiple-choice', 'essay'],
            default: 'multiple-choice'
        },
        time: {
            type: Number,
            default: 7200,
        },
        status: {
            type: String,
            enum: ['active', 'inactive', 'outDate'],
            default: 'active',
            index: true,
        },
        questions: [examQuestionSchema],
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

// Virtual id
examSchema.virtual('id').get(function () {
    return this._id.toHexString();
});

const Exam = mongoose.model('Exam', examSchema, 'exams');
export default Exam;
