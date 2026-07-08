export type TextShadow = {
  x: number;
  y: number;
  blur: number;
  color: string;
};

// Default value
export const DEFAULT_TEXT_SHADOW: TextShadow = {
  x: 0,
  y: 0,
  blur: 0,
  color: "#000000",
};

export const parseTextShadow = (value: string): TextShadow => {
  if (!value || value === "none") return DEFAULT_TEXT_SHADOW;

  const regex = /(-?\d+)px\s(-?\d+)px\s(\d+)px\s(.+)/;
  const match = value.match(regex);

  if (match) {
    return {
      x: parseInt(match[1]),
      y: parseInt(match[2]),
      blur: parseInt(match[3]),
      color: match[4],
    };
  }

  return DEFAULT_TEXT_SHADOW;
};

export const stringifyTextShadow = (shadow: TextShadow) => {
  // Check for fully transparent or empty colors
  const isTransparent =
    !shadow.color ||
    shadow.color === "transparent" ||
    shadow.color === "rgba(0,0,0,0)" ||
    shadow.color === "rgba(0, 0, 0, 0)";

  if (isTransparent) return "none";

  return `${shadow.x}px ${shadow.y}px ${shadow.blur}px ${shadow.color}`;
};
