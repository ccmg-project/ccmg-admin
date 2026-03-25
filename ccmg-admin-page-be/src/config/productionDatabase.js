import mongoose from 'mongoose';

let productionConnection = null;

export const connectProductionDB = async () => {
    if (productionConnection?.readyState === 1) {
        return productionConnection;
    }

    const uri = process.env.PRODUCTION_MONGODB_URI || process.env.MONGODB_URI;
    const dbName =
        process.env.PRODUCTION_MONGODB_DB_NAME ||
        process.env.MONGODB_DB_NAME ||
        'app-ccmg';

    if (!uri) {
        throw new Error('PRODUCTION_MONGODB_URI (hoặc MONGODB_URI) chưa được cấu hình.');
    }

    productionConnection = await mongoose.createConnection(uri, { dbName }).asPromise();
    console.log(`Production MongoDB connected: ${productionConnection.host}/${dbName}`);
    return productionConnection;
};

export const getProductionConnection = () => {
    if (!productionConnection || productionConnection.readyState !== 1) {
        throw new Error('Production MongoDB chưa được kết nối.');
    }
    return productionConnection;
};

export default {
    connectProductionDB,
    getProductionConnection,
};

