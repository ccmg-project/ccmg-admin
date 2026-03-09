import mongoose from 'mongoose';

const topicSchema = new mongoose.Schema(
    {
        topicName: {
            type: String,
            required: true,
        },
        category: {
            type: String,
            required: true,
            index: true, // "CO_SO" hay "CHUYEN_MON"
        },
        description: {
            type: String,
            default: ''
        }
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

// Virtual id
topicSchema.virtual('id').get(function () {
    return this._id.toHexString();
});

const Topic = mongoose.model('Topic', topicSchema, 'topics');
export default Topic;
