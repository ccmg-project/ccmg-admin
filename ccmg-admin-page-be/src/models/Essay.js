import mongoose from 'mongoose';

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

const essaySchema = new mongoose.Schema(
    {
        content: {
            type: String,
            required: true,
        },
        category: {
            type: String,
            required: true,
            index: true,
        },
        topicNumber: {
            type: Number, // Chuyên đề (1-14), cho phép bỏ trống
            default: null,
            min: 1,
            max: 14,
            index: true,
        },
        keywords: {
            type: [String],
            default: [],
        },
        isVerified: {
            type: Boolean,
            default: false,
        },
        isLawUpdating: {
            type: Boolean,
            default: false,
        },
        isPriority: {
            type: Boolean,
            default: false,
        },
        annotations: {
            type: [annotationSchema],
            default: [],
        },
        lastEditedBy: {
            id: { type: String, default: '' },
            username: { type: String, default: '' },
            displayName: { type: String, default: '' },
        },
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

// Virtual id
essaySchema.virtual('id').get(function () {
    return this._id.toHexString();
});

const Essay = mongoose.model('Essay', essaySchema, 'essays');
export default Essay;
