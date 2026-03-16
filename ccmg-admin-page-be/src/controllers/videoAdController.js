// Controller quản lý video ads
import * as videoAdService from '../services/videoAdService.js';

export const createVideoAdController = async (req, res, next) => {
    try {
        const result = await videoAdService.createVideoAd(req.body, req.file);
        res.status(201).json(result);
    } catch (error) {
        next(error);
    }
};

export const listVideoAdController = async (req, res, next) => {
    try {
        const videoAds = await videoAdService.getVideoAds();
        res.status(200).json(videoAds);
    } catch (error) {
        next(error);
    }
};

export const updateVideoAdController = async (req, res, next) => {
    try {
        const { id } = req.params;
        const result = await videoAdService.updateVideoAd(id, req.body, req.file);
        res.status(200).json(result);
    } catch (error) {
        next(error);
    }
};

export const deleteVideoAdController = async (req, res, next) => {
    try {
        const { id } = req.params;
        await videoAdService.deleteVideoAd(id);
        res.status(200).json({ message: 'Xóa video ads thành công', id });
    } catch (error) {
        next(error);
    }
};

export const checkDuplicateTitleController = async (req, res, next) => {
    try {
        const { title, excludeId } = req.query;
        if (!title) {
            return res.status(400).json({ message: 'Thiếu tham số title' });
        }
        const exists = await videoAdService.checkDuplicateTitle(title, excludeId);
        res.json({ exists });
    } catch (error) {
        next(error);
    }
};

export default {
    createVideoAdController,
    listVideoAdController,
    updateVideoAdController,
    deleteVideoAdController,
    checkDuplicateTitleController,
};
