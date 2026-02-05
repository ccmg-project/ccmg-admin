// Controller quản lý banner
import * as bannerService from '../services/bannerService.js';

export const createBannerController = async (req, res, next) => {
    try {
        // req.body chứa các trường text, req.file chứa file ảnh
        const result = await bannerService.createBanner(req.body, req.file);
        res.status(201).json(result);
    } catch (error) {
        next(error);
    }
};

export const listBannerController = async (req, res, next) => {
    try {
        const banners = await bannerService.getBanners();
        res.status(200).json(banners);
    } catch (error) {
        next(error);
    }
};

export const updateBannerController = async (req, res, next) => {
    try {
        const { id } = req.params;
        const result = await bannerService.updateBanner(id, req.body, req.file);
        res.status(200).json(result);
    } catch (error) {
        next(error);
    }
};

export const deleteBannerController = async (req, res, next) => {
    try {
        const { id } = req.params;
        await bannerService.deleteBanner(id);
        res.status(200).json({ message: 'Xóa banner thành công', id });
    } catch (error) {
        next(error);
    }
};

export const checkDuplicateTitleController = async (req, res, next) => {
    try {
        const { title, excludeId } = req.query;
        if (!title) {
            return res.status(400).json({ message: 'Missing title parameter' });
        }
        const exists = await bannerService.checkDuplicateTitle(title, excludeId);
        res.json({ exists });
    } catch (error) {
        next(error);
    }
};
