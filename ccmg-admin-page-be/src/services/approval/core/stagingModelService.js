import Question from '../../../models/Question.js';
import Essay from '../../../models/Essay.js';
import Dictionary from '../../../models/Dictionary.js';
import Topic from '../../../models/Topic.js';
import Lesson from '../../../models/Lesson.js';
import Announcement from '../../../models/Announcement.js';
import Exam from '../../../models/Exam.js';
import Banner from '../../../models/Banner.js';
import VideoAd from '../../../models/VideoAd.js';
import ExamHistory from '../../../models/ExamHistory.js';
import { getApprovalDataConnection } from '../../../config/approvalDatabase.js';

let StagingQuestionModel = null;
let StagingEssayModel = null;
let StagingDictionaryModel = null;
let StagingTopicModel = null;
let StagingLessonModel = null;
let StagingAnnouncementModel = null;
let StagingExamModel = null;
let StagingBannerModel = null;
let StagingVideoAdModel = null;
let StagingExamHistoryModel = null;

const getApprovalConnection = () => getApprovalDataConnection();

// Trả về model câu hỏi trên server test để đồng bộ dữ liệu staging theo một điểm truy cập duy nhất.
export const getStagingQuestionModel = () => {
    if (StagingQuestionModel) return StagingQuestionModel;
    const connection = getApprovalConnection();
    StagingQuestionModel = connection.model('ApprovalStagingQuestion', Question.schema, 'questions');
    return StagingQuestionModel;
};

// Trả về model tự luận trên server test để tránh khởi tạo lặp model trong nhiều service.
export const getStagingEssayModel = () => {
    if (StagingEssayModel) return StagingEssayModel;
    const connection = getApprovalConnection();
    StagingEssayModel = connection.model('ApprovalStagingEssay', Essay.schema, 'essays');
    return StagingEssayModel;
};

// Trả về model từ điển trên server test phục vụ luồng staging/approval.
export const getStagingDictionaryModel = () => {
    if (StagingDictionaryModel) return StagingDictionaryModel;
    const connection = getApprovalConnection();
    StagingDictionaryModel = connection.model('ApprovalStagingDictionary', Dictionary.schema, 'dictionaries');
    return StagingDictionaryModel;
};

// Trả về model chủ đề trên server test để map target giữa test và production.
export const getStagingTopicModel = () => {
    if (StagingTopicModel) return StagingTopicModel;
    const connection = getApprovalConnection();
    StagingTopicModel = connection.model('ApprovalStagingTopic', Topic.schema, 'topics');
    return StagingTopicModel;
};

// Trả về model bài học trên server test để xử lý tạo/sửa/xóa theo cơ chế duyệt.
export const getStagingLessonModel = () => {
    if (StagingLessonModel) return StagingLessonModel;
    const connection = getApprovalConnection();
    StagingLessonModel = connection.model('ApprovalStagingLesson', Lesson.schema, 'lessons');
    return StagingLessonModel;
};

// Trả về model thông báo trên server test để áp dụng thứ tự ưu tiên và lịch hiển thị trước khi duyệt.
export const getStagingAnnouncementModel = () => {
    if (StagingAnnouncementModel) return StagingAnnouncementModel;
    const connection = getApprovalConnection();
    StagingAnnouncementModel = connection.model(
        'ApprovalStagingAnnouncement',
        Announcement.schema,
        'announcements'
    );
    return StagingAnnouncementModel;
};

// Trả về model bộ đề trên server test cho luồng staging đồng bộ danh sách câu hỏi.
export const getStagingExamModel = () => {
    if (StagingExamModel) return StagingExamModel;
    const connection = getApprovalConnection();
    StagingExamModel = connection.model('ApprovalStagingExam', Exam.schema, 'exams');
    return StagingExamModel;
};

// Trả về model banner trên server test để kiểm tra trùng và đồng bộ trạng thái lịch hiển thị.
export const getStagingBannerModel = () => {
    if (StagingBannerModel) return StagingBannerModel;
    const connection = getApprovalConnection();
    StagingBannerModel = connection.model('ApprovalStagingBanner', Banner.schema, 'banners');
    return StagingBannerModel;
};

// Trả về model video ads trên server test nhằm dùng chung cache model trong toàn bộ nghiệp vụ approval.
export const getStagingVideoAdModel = () => {
    if (StagingVideoAdModel) return StagingVideoAdModel;
    const connection = getApprovalConnection();
    StagingVideoAdModel = connection.model('ApprovalStagingVideoAd', VideoAd.schema, 'video_ads');
    return StagingVideoAdModel;
};

// Trả về model lịch sử thi trên server test để kiểm thử các luồng đồng bộ snapshot câu hỏi.
export const getStagingExamHistoryModel = () => {
    if (StagingExamHistoryModel) return StagingExamHistoryModel;
    const connection = getApprovalConnection();
    StagingExamHistoryModel = connection.model('ApprovalStagingExamHistory', ExamHistory.schema, 'examhistories');
    return StagingExamHistoryModel;
};

export default {
    getStagingQuestionModel,
    getStagingEssayModel,
    getStagingDictionaryModel,
    getStagingTopicModel,
    getStagingLessonModel,
    getStagingAnnouncementModel,
    getStagingExamModel,
    getStagingBannerModel,
    getStagingVideoAdModel,
    getStagingExamHistoryModel,
};
