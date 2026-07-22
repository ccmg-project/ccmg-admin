import type React from "react";

export type TemplateStyleOverrides = Record<string, unknown>;

export type TemplateStyleState<TBase extends object> = Partial<TBase> &
  TemplateStyleOverrides;

export type TemplateStyleConfig<TBase extends object> = {
  default?: TemplateStyleState<TBase>;
  hover?: TemplateStyleOverrides;
  active?: TemplateStyleOverrides;
};

export type TemplateItem = {
  name: string;
  component: React.ReactNode;
  thumbnail: React.ReactNode;
};
