import type { EditorRecord } from "../types";

export const parseUnit = (
  value: string | number,
  defaultUnit: string = "px"
) => {
  if (typeof value === "number") return { value: value, unit: defaultUnit };
  const match = String(value).match(/^(-?\d*\.?\d+)(.*)$/);

  if (!match) {
    return { value: 0, unit: defaultUnit };
  }

  return {
    value: parseFloat(match[1]),
    unit: match[2] || defaultUnit,
  };
};

export const parseText = (text: string, data?: EditorRecord): string => {
  if (!text || typeof text !== "string") return text || "";
  if (!data) return text;

  return text.replace(/\{\{(.*?)\}\}/g, (match: string, key: string) => {
    let value: unknown = data;

    key.trim().split(".").forEach((pathSegment) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        value = undefined;
        return;
      }

      value = (value as EditorRecord)[pathSegment];
    });

    return value !== undefined && value !== null ? String(value) : match;
  });
};
