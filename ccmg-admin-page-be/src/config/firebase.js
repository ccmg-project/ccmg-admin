import admin from 'firebase-admin';

let app;

export const initFirebaseApp = () => {
  if (app) return app;

  const {
    FIREBASE_PROJECT_ID,
    FIREBASE_CLIENT_EMAIL,
    FIREBASE_PRIVATE_KEY,
    FIREBASE_DATABASE_URL,
    FIREBASE_STORAGE_BUCKET,
  } = process.env;

  if (!FIREBASE_PROJECT_ID || !FIREBASE_CLIENT_EMAIL || !FIREBASE_PRIVATE_KEY) {
    throw new Error('Thiếu cấu hình Firebase Admin. Vui lòng kiểm tra các biến môi trường.');
  }

  const privateKey = FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n');

  app = admin.initializeApp({
    credential: admin.credential.cert({
      projectId: FIREBASE_PROJECT_ID,
      clientEmail: FIREBASE_CLIENT_EMAIL,
      privateKey,
    }),
    databaseURL: FIREBASE_DATABASE_URL || undefined,
    storageBucket: FIREBASE_STORAGE_BUCKET,
  });

  return app;
};

export const getFirestore = () => {
  const firebaseApp = initFirebaseApp();
  return firebaseApp.firestore();
};

export const getStorage = () => {
  const firebaseApp = initFirebaseApp();
  return firebaseApp.storage();
};

export default {
  initFirebaseApp,
  getFirestore,
  getStorage,
};
