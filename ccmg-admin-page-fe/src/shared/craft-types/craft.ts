import type React from "react";

export type CraftDynamicValue = ReturnType<typeof JSON.parse>;
export type CraftDynamicProps = Record<string, CraftDynamicValue>;

export interface CraftContentProps {
  text?: React.ReactNode;
  [key: string]: unknown;
}

export interface CraftComponentProps {
  content?: CraftContentProps;
  layout?: CraftLayoutProps;
  style?: CraftStyleStates;
  [key: string]: CraftDynamicValue;
}

export interface CraftLayoutProps {
  width?: number | string;
  height?: number | string;
  position?: "relative" | "absolute";
  left?: number | string;
  top?: number | string;
  mobile?: CraftDynamicProps;
}

export interface CraftStyleStates {
  default: CraftStyleProps;
  hover?: CraftStyleProps;
  active?: CraftStyleProps;
}

export interface CraftStyleProps {
  background?: string;
  backgroundColor?: string;
  backgroundImage?: string;
  backgroundType?: string;
  gradientAngle?: number;
  gradientColor1?: string;
  gradientColor2?: string;
  color?: string;
  padding?: number | string;
  fontSize?: number | string;
  fontFamily?: string;
  fontWeight?: number | string;
  textAlign?: string;
  verticalAlign?: "top" | "center" | "bottom" | string;
  borderWidth?: number | string;
  borderStyle?: string;
  borderColor?: string;
  borderRadius?: { tl: number | string; tr: number | string; bl: number | string; br: number | string } | number | string;
  zIndex?: number;
  boxShadow?: string;
  opacity?: number | string;
  transitionDuration?: string;
  transitionDelay?: string;
  transitionTimingFunction?: string;
  variant?: string;
}
