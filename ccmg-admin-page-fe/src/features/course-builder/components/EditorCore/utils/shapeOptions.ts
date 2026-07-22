export const SHAPE_NAMES = [
  "Circle",
  "Square",
  "Star",
  "Heart",
  "Triangle",
  "Hexagon",
  "Diamond",
  "Blob",
] as const;

export type ShapeName = (typeof SHAPE_NAMES)[number];

const SHAPE_LABELS: Record<ShapeName, string> = {
  Circle: "HÃ¬nh trÃ²n",
  Square: "HÃ¬nh vuÃ´ng",
  Star: "NgÃ´i sao",
  Heart: "TrÃ¡i tim",
  Triangle: "Tam giÃ¡c",
  Hexagon: "Lá»¥c giÃ¡c",
  Diamond: "Kim cÆ°Æ¡ng",
  Blob: "HÃ¬nh há»¯u cÆ¡",
};

export const SHAPE_OPTIONS = SHAPE_NAMES.map((name) => ({
  value: name,
  label: SHAPE_LABELS[name],
}));
