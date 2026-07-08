/**
 * Helper function to map static hex colors to dynamic CSS variables for dark mode support.
 * This ensures that components with hardcoded colors automatically adapt to the current theme.
 *
 * @param color The original color string (e.g. "#ffffff", "#000")
 * @param type The context of the color: "bg", "text", or "border"
 * @returns The original color, or a CSS variable wrapping the original color as a fallback.
 */
export const getThumbnailThemeColor = (
  color: string | undefined | null,
  type: "bg" | "text" | "border"
): string | undefined => {
  if (!color) return color === null ? undefined : color;
  const lower = String(color).toLowerCase();

  if (type === "bg") {
    if (
      lower === "#ffffff" ||
      lower === "#fff" ||
      lower === "#f9fafb" ||
      lower === "#f3f4f6" ||
      lower === "#eff6ff"
    ) {
      return `var(--thumbnail-bg, ${color})`;
    }
  } else if (type === "text") {
    if (
      lower === "#000" ||
      lower === "#000000" ||
      lower === "#111827" ||
      lower === "#1f2937" ||
      lower === "#333333" ||
      lower === "#374151" ||
      lower === "#4b5563" ||
      lower === "#6b7280"
    ) {
      return `var(--thumbnail-text, ${color})`;
    }
  } else if (type === "border") {
    if (
      lower === "#ffffff" ||
      lower === "#fff" ||
      lower === "#e5e7eb" ||
      lower === "#d1d5db" ||
      lower === "#f3f4f6" ||
      lower === "#bfdbfe"
    ) {
      return `var(--thumbnail-border, ${color})`;
    }
  }

  return color;
};
