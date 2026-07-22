import React from "react";
import type { ShapeName } from "./shapeOptions";

export interface ShapeProps {
  fill: string;
  stroke: string;
  strokeWidth: number;
}

const SVGShapes: Record<ShapeName, React.FC<ShapeProps>> = {
  Circle: ({ fill, stroke, strokeWidth }) => (
    <circle
      cx="12"
      cy="12"
      r="10"
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  ),

  Square: ({ fill, stroke, strokeWidth }) => (
    <rect
      x="2"
      y="2"
      width="20"
      height="20"
      rx="2"
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  ),

  Star: ({ fill, stroke, strokeWidth }) => (
    <polygon
      points="12,2 15,9 22,10 17,15 18,22 12,18 6,22 7,15 2,10 9,9"
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  ),

  Heart: ({ fill, stroke, strokeWidth }) => (
    <path
      d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  ),

  Triangle: ({ fill, stroke, strokeWidth }) => (
    <polygon
      points="12,2 22,22 2,22"
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  ),

  Hexagon: ({ fill, stroke, strokeWidth }) => (
    <polygon
      points="12,2 21,7 21,17 12,22 3,17 3,7"
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  ),

  Diamond: ({ fill, stroke, strokeWidth }) => (
    <polygon
      points="12,2 22,12 12,22 2,12"
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  ),

  Blob: ({ fill, stroke, strokeWidth }) => (
    <path
      d="M12,2 C16,2 20,4 21,8 C22,12 20,16 16,18 C12,20 8,20 5,17 C2,14 2,10 4,6 C6,2 8,2 12,2 Z"
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  ),
};

/*
const SHAPE_LABELS: Record<string, string> = {
  Circle: "Hình tròn",
  Square: "Hình vuông",
  Star: "Ngôi sao",
  Heart: "Trái tim",
  Triangle: "Tam giác",
  Hexagon: "Lục giác",
  Diamond: "Kim cương",
  Blob: "Hình hữu cơ",
};

export const SHAPE_OPTIONS = Object.keys(SVGShapes).map((name) => ({
  value: name,
  label: SHAPE_LABELS[name] || name,
}));
*/

type ShapeSvgProps = ShapeProps & {
  shapeName?: string;
};

export const ShapeSvg = ({ shapeName = "Circle", ...shapeProps }: ShapeSvgProps) => {
  const ShapeComponent = SVGShapes[shapeName as ShapeName] || SVGShapes.Circle;
  return <ShapeComponent {...shapeProps} />;
};
