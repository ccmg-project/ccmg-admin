export type Unit = "px" | "%" | "em" | "rem" | "vh" | "vw" | "deg";

interface UnitConfig {
  min: number;
  max: number;
  step: number;
}

type UnitConfigMap = Partial<Record<Unit, UnitConfig>>;

export const UNIT_CONFIGS = {
  // Font size, width, height, etc.
  size: {
    px: { min: 10, max: 100, step: 1 },
    em: { min: 0.5, max: 5, step: 0.1 },
    rem: { min: 0.5, max: 5, step: 0.1 },
    "%": { min: 10, max: 200, step: 5 },
    vh: { min: 1, max: 100, step: 1 },
    vw: { min: 1, max: 100, step: 1 },
  } as UnitConfigMap,

  // Line height
  lineHeight: {
    px: { min: 10, max: 100, step: 1 },
    em: { min: 0.5, max: 5, step: 0.1 },
    rem: { min: 0.5, max: 5, step: 0.1 },
    "%": { min: 50, max: 300, step: 5 },
  } as UnitConfigMap,

  // Letter spacing
  letterSpacing: {
    px: { min: -5, max: 20, step: 0.1 },
    em: { min: -0.1, max: 1, step: 0.01 },
  } as UnitConfigMap,

  // Border radius, margins, paddings
  spacing: {
    px: { min: 0, max: 100, step: 1 },
    em: { min: 0, max: 5, step: 0.1 },
    rem: { min: 0, max: 5, step: 0.1 },
    "%": { min: 0, max: 50, step: 1 },
  } as UnitConfigMap,


  // Opacity, scale (unitless but can use %)
  percentage: {
    "%": { min: 0, max: 100, step: 1 },
  } as UnitConfigMap,
} as const;


export const getUnitConfig = (
  configType: keyof typeof UNIT_CONFIGS,
  unit: Unit
): UnitConfig => {
  const config = UNIT_CONFIGS[configType];
  return (
    config[unit as keyof typeof config] ||
    config.px || { min: 0, max: 100, step: 1 }
  );
};

export const getAvailableUnits = (
  configType: keyof typeof UNIT_CONFIGS
): Unit[] => {
  return Object.keys(UNIT_CONFIGS[configType]) as Unit[];
};
