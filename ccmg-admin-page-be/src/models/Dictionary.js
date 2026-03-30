import mongoose from 'mongoose';

const dictionarySchema = new mongoose.Schema(
    {
        term: {
            type: String,
            required: true,
            trim: true,
            index: true,
        },
        definition: {
            type: String,
            required: true,
            trim: true,
        },
        autoAnnotateEnabled: {
            type: Boolean,
            default: false,
        },
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

// Virtual id
dictionarySchema.virtual('id').get(function () {
    return this._id.toHexString();
});

const Dictionary = mongoose.model('Dictionary', dictionarySchema, 'dictionaries');
export default Dictionary;
