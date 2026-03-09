import { getStorage } from '../config/firebase.js';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';

export const uploadEditorImageController = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: 'Không có file được tải lên' });
        }

        const bucket = getStorage().bucket();
        const ext = path.extname(req.file.originalname);
        const fileName = `editor-images/img_${uuidv4()}${ext}`;
        const fileUpload = bucket.file(fileName);
        const token = uuidv4();

        await fileUpload.save(req.file.buffer, {
            metadata: {
                contentType: req.file.mimetype,
                metadata: {
                    firebaseStorageDownloadTokens: token,
                },
            },
            public: true,
        });

        const imageUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(fileName)}?alt=media&token=${token}`;

        res.status(200).json({ url: imageUrl });
    } catch (error) {
        next(error);
    }
};
