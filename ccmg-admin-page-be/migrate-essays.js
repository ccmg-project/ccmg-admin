import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';

const run = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        const result = await mongoose.connection.collection('essays').updateMany(
            { group: { $exists: true } },
            { $rename: { group: 'tag' } }
        );
        console.log('Migration done:', result);
        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}
run();
