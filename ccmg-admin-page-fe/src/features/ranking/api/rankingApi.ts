import { apiFetch, handleResponse } from 'shared/api/apiClient';

const BASE_URL = '/v1/admin/ranking';

// Giao diện (Interface) mô tả dữ liệu cài đặt cho từng cấp bậc
export interface TierConfig {
  code: string;
  name: string;
  threshold: number;
  order: number;
}

// Giao diện (Interface) mô tả quy tắc cộng điểm cho chuỗi học tập liên tiếp
export interface LearningStreakRule {
  '3'?: number;
  '7'?: number;
  '15'?: number;
  '30'?: number;
}

// Giao diện (Interface) mô tả các quy tắc cộng điểm cho các hoạt động khác nhau
export interface RankingPointRules {
  dailyLogin?: number;
  videoLessonComplete?: number;
  interactiveLessonComplete?: number;
  correctQuestion?: number;
  practiceComplete?: number;
  practiceScore90Bonus?: number;
  practiceScore100Bonus?: number;
  mockExamSubmit?: number;
  mockExamPassedBonus?: number;
  miniGameComplete?: number;
  miniGameFirstCompletionBonus?: number;
  miniGamePerfectBonus?: number;
  dailyMissionComplete?: number;
  weeklyMissionComplete?: number;
  learningStreak?: LearningStreakRule;
}

// Giao diện tổng hợp toàn bộ dữ liệu cấu hình xếp hạng
export interface RankingConfigData {
  tiers: TierConfig[];
  dailyPointCap: number;
  pointRules: RankingPointRules;
}

/**
 * Hàm lấy cấu hình xếp hạng hiện tại từ Backend.
 * Dữ liệu này bao gồm danh sách cấp bậc, điểm tối đa hàng ngày và các quy tắc cộng điểm.
 */
export const getRankingConfig = async (): Promise<RankingConfigData> => {
  const response = await apiFetch(`${BASE_URL}/config`, { method: 'GET' });
  const payload = await handleResponse(response);
  return payload.data;
};

/**
 * Hàm cập nhật cấu hình xếp hạng.
 * @param data Dữ liệu cấu hình mới cần lưu xuống Backend
 */
export const updateRankingConfig = async (data: Partial<RankingConfigData>): Promise<RankingConfigData> => {
  const response = await apiFetch(`${BASE_URL}/config`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  const payload = await handleResponse(response);
  return payload.data;
};
