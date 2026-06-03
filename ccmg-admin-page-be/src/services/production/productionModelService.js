import Question from '../../models/Question.js';
import Essay from '../../models/Essay.js';
import Dictionary from '../../models/Dictionary.js';
import Topic from '../../models/Topic.js';
import Lesson from '../../models/Lesson.js';
import Announcement from '../../models/Announcement.js';
import Exam from '../../models/Exam.js';
import Banner from '../../models/Banner.js';
import VideoAd from '../../models/VideoAd.js';
import ExamHistory from '../../models/ExamHistory.js';
import User from '../../models/User.js';
import { getProductionConnection } from '../../config/productionDatabase.js';

let ProductionQuestionModel = null;
let ProductionEssayModel = null;
let ProductionDictionaryModel = null;
let ProductionTopicModel = null;
let ProductionLessonModel = null;
let ProductionAnnouncementModel = null;
let ProductionExamModel = null;
let ProductionBannerModel = null;
let ProductionVideoAdModel = null;
let ProductionExamHistoryModel = null;
let ProductionUserModel = null;

export const getProductionQuestionModel = () => {
    if (ProductionQuestionModel) return ProductionQuestionModel;
    const connection = getProductionConnection();
    ProductionQuestionModel = connection.model('ProductionQuestion', Question.schema, 'questions');
    return ProductionQuestionModel;
};

export const getProductionEssayModel = () => {
    if (ProductionEssayModel) return ProductionEssayModel;
    const connection = getProductionConnection();
    ProductionEssayModel = connection.model('ProductionEssay', Essay.schema, 'essays');
    return ProductionEssayModel;
};

export const getProductionDictionaryModel = () => {
    if (ProductionDictionaryModel) return ProductionDictionaryModel;
    const connection = getProductionConnection();
    ProductionDictionaryModel = connection.model('ProductionDictionary', Dictionary.schema, 'dictionaries');
    return ProductionDictionaryModel;
};

export const getProductionTopicModel = () => {
    if (ProductionTopicModel) return ProductionTopicModel;
    const connection = getProductionConnection();
    ProductionTopicModel = connection.model('ProductionTopic', Topic.schema, 'topics');
    return ProductionTopicModel;
};

export const getProductionLessonModel = () => {
    if (ProductionLessonModel) return ProductionLessonModel;
    const connection = getProductionConnection();
    ProductionLessonModel = connection.model('ProductionLesson', Lesson.schema, 'lessons');
    return ProductionLessonModel;
};

export const getProductionAnnouncementModel = () => {
    if (ProductionAnnouncementModel) return ProductionAnnouncementModel;
    const connection = getProductionConnection();
    ProductionAnnouncementModel = connection.model(
        'ProductionAnnouncement',
        Announcement.schema,
        'announcements'
    );
    return ProductionAnnouncementModel;
};

export const getProductionExamModel = () => {
    if (ProductionExamModel) return ProductionExamModel;
    const connection = getProductionConnection();
    ProductionExamModel = connection.model('ProductionExam', Exam.schema, 'exams');
    return ProductionExamModel;
};

export const getProductionBannerModel = () => {
    if (ProductionBannerModel) return ProductionBannerModel;
    const connection = getProductionConnection();
    ProductionBannerModel = connection.model('ProductionBanner', Banner.schema, 'banners');
    return ProductionBannerModel;
};

export const getProductionVideoAdModel = () => {
    if (ProductionVideoAdModel) return ProductionVideoAdModel;
    const connection = getProductionConnection();
    ProductionVideoAdModel = connection.model('ProductionVideoAd', VideoAd.schema, 'video_ads');
    return ProductionVideoAdModel;
};

export const getProductionExamHistoryModel = () => {
    if (ProductionExamHistoryModel) return ProductionExamHistoryModel;
    const connection = getProductionConnection();
    ProductionExamHistoryModel = connection.model('ProductionExamHistory', ExamHistory.schema, 'examhistories');
    return ProductionExamHistoryModel;
};

export const getProductionUserModel = () => {
    if (ProductionUserModel) return ProductionUserModel;
    const connection = getProductionConnection();
    // User không đi qua approval/staging nên luôn đọc ghi trực tiếp trên collection production.
    ProductionUserModel = connection.model('ProductionUser', User.schema, 'users');
    return ProductionUserModel;
};

export default {
    getProductionQuestionModel,
    getProductionEssayModel,
    getProductionDictionaryModel,
    getProductionTopicModel,
    getProductionLessonModel,
    getProductionAnnouncementModel,
    getProductionExamModel,
    getProductionBannerModel,
    getProductionVideoAdModel,
    getProductionExamHistoryModel,
    getProductionUserModel,
};
