import mongoose from 'mongoose';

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
