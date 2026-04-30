import mongoose from 'mongoose';

const optionSchema = new mongoose.Schema({
    key: { type: String, required: true }, // "A", "B", "C", "D"
    text: { type: String, required: true },
    isCorrect: { type: Boolean, default: false }
});

const annotationSchema = new mongoose.Schema(
    {
        term: {
            type: String,
            required: true,
            trim: true,
        },
        dictionaryId: {
            type: String,
            default: '',
            trim: true,
        },
        startIndex: {
            type: Number,
            required: true,
            min: 0,
        },
        endIndex: {
            type: Number,
            required: true,
            min: 1,
        },
        field: {
            type: String,
            enum: ['content', 'option', 'explanation'],
            default: 'content',
            index: true,
        },
        optionIndex: {
            type: Number,
            default: null,
            min: 0,
        },
    },
    { _id: false }
);

const questionSchema = new mongoose.Schema(
    {
        content: {
            type: String,
            required: true,
        },
        options: [optionSchema],
        category: {
            type: String, // VD: "CO_SO"
            required: true,
            index: true
        },
        topicNumber: {
            type: Number, // Chuyên đề (1-14)
            default: null,
            min: 1,
            max: 14,
            index: true
        },
        status: {
            type: String,
            enum: ['active', 'inactive', 'outDate'],
            default: 'active',
            index: true,
        },
        explanation: {
            type: String,
            default: '',
        },
        isLawUpdating: {
            type: Boolean,
            default: false,
        },
        isPriority: {
            type: Boolean,
            default: false,
        },
        youtubeUrl: {
            type: String,
            default: '',
        },
        annotations: {
            type: [annotationSchema],
            default: [],
        },
        lastEditedBy: {
            id: { type: String, default: '' },
            username: { type: String, default: '' },
            displayName: { type: String, default: '' },
        }
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

// Virtual id 
questionSchema.virtual('id').get(function () {
    return this._id.toHexString();
});

const Question = mongoose.model('Question', questionSchema, 'questions');
export default Question;
