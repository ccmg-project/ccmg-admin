import mongoose from 'mongoose';

const adminSchema = new mongoose.Schema(
    {
        username: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true,
        },
        passwordHash: {
            type: String,
            required: true,
        },
        displayName: {
            type: String,
            default: '',
        },
        roles: {
            type: [String],
            default: ['admin'],
        },
        isActive: {
            type: Boolean,
            default: true,
        },
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

// Virtual id
adminSchema.virtual('id').get(function () {
    return this._id.toHexString();
});

const Admin = mongoose.model('Admin', adminSchema, 'admins');
export default Admin;
