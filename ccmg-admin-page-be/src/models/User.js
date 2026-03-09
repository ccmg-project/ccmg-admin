import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
    {
        zaloId: {
            type: String,
            default: '',
        },
        name: {
            type: String,
            required: true,
        },
        avatar: {
            type: String,
            default: '',
        },
        phoneNumber: {
            type: String,
            default: '',
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        bod: {
            type: Date,
            default: null,
        },
        gender: {
            type: String,
            enum: ['Nam', 'Nữ', 'Khác'],
            default: 'Khác',
        },
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

// Virtual id
userSchema.virtual('id').get(function () {
    return this._id.toHexString();
});

const User = mongoose.model('User', userSchema, 'users');
export default User;
