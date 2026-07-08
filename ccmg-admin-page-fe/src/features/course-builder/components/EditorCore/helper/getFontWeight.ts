import { GOOGLE_FONTS_CONFIG, WEIGHT_LABELS } from "features/course-builder/utils/font";

export const getFontWeightOptions = (fontFamily: string | undefined) => {
  if (!fontFamily) return [];

  // Đưa về tên font (e.g., "Inter, sans-serif" -> "Inter")
  const fontName = fontFamily.split(",")[0].trim().replace(/['"]/g, "");

  // kiểm tra các font mặc định của hệ thống
  const availableWeights =
    GOOGLE_FONTS_CONFIG[fontName] || GOOGLE_FONTS_CONFIG.DEFAULT;

  // map font với label
  return availableWeights.map((weight) => ({
    value: weight,
    label: WEIGHT_LABELS[weight] || `${weight}`,
  }));
};
