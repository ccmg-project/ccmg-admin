import mongoose from 'mongoose';

const lessonSchema = new mongoose.Schema(
    {
        lessonName: {
            type: String,
            required: true,
        },
        order: {
            type: Number,
            required: true,
        },
        topicId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Topic',
            required: true,
            index: true,
        },
        category: {
            type: String,
            required: true,
        },
        description: {
            type: String,
            default: ''
        },
        content: {
            type: String,
            required: true,
        },
        imageUrl: {
            type: String,
            required: true,
        }
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

// Virtual id
lessonSchema.virtual('id').get(function () {
    return this._id.toHexString();
});

const Lesson = mongoose.model('Lesson', lessonSchema, 'lessons');
export default Lesson;
