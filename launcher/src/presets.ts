export type Any = Record<string, any>;
export type PresetKey = "max" | "speed" | "balance" | "quality";
export type ProfilePresetKey = Exclude<PresetKey, "max">;

export interface CorePreset {
  fps: string;
  budget: number;
  upscaler: string;
  mode: string;
  fg: string;
  gen: string;
  reflex: string;
  tex: string;
}

// VRAM budget 0 means Auto (no forced streamBudget). Pivo profiling 2026-12-14
// showed forced streamBudget (3800) and cardBudget (7200) raised VRAM and
// lowered GPU utilization; keep streaming automatic unless the user opts in.
export const V8_DEFAULTS: Any = {
  profile: "s",
  fps: "60",
  budget: 0,
  upscaler: "dlss",
  mode: "quality",
  fg: "2x",
  gen: "dlss",
  reflex: "boost",
  tex: "full",
  res: "default",
};

export const PRESET_MATCH_KEYS = ["fps", "budget", "upscaler", "mode", "fg", "tex"] as const;

export const PRESET_ORDER: PresetKey[] = ["max", "speed", "balance", "quality"];

export const PRESETS: Record<PresetKey, CorePreset> = {
  max: { fps: "60", budget: 0, upscaler: "dlss", mode: "performance", fg: "4x", gen: "dlss", reflex: "boost", tex: "2 levels down" },
  speed: { fps: "60", budget: 0, upscaler: "dlss", mode: "performance", fg: "2x", gen: "dlss", reflex: "boost", tex: "2 levels down" },
  balance: { fps: "40", budget: 0, upscaler: "dlss", mode: "quality", fg: "2x", gen: "dlss", reflex: "boost", tex: "1 level down" },
  quality: { fps: "60", budget: 0, upscaler: "dlss", mode: "quality", fg: "2x", gen: "dlss", reflex: "boost", tex: "full" },
};

export function matchPreset(pr: Any, keys: readonly string[] = PRESET_MATCH_KEYS): PresetKey | "" {
  return PRESET_ORDER.find((key) =>
    keys.every((field) => String(pr[field]) === String(PRESETS[key][field as keyof CorePreset]))
  ) || "";
}

export function presetExtras(key: ProfilePresetKey): Any {
  const base: Any = { motion_blur: "off", dof: "off", vignette: "off", heat_haze: "off", dark_edges: "off", aim_vignette: "off", rt: "off", vsync: "off" };
  if (key === "speed") {
    return { ...base, draw_scale: "75%", crowd_density: "60%", traffic_density: "60%", gfx_preset: "0", dir_shadow: "low", gi: "low", lighting: "low", local_shadow: "low", reflection: "low", particle: "low", volumetrics: "low", water: "low", mirror: "low", bvh: "low", texture_q: "medium", hair: "low", lod_bias: "0", hd_count: "4" };
  }
  if (key === "balance") {
    return { ...base, draw_scale: "85%", crowd_density: "70%", traffic_density: "70%", gfx_preset: "1", dir_shadow: "medium", gi: "low", lighting: "medium", local_shadow: "medium", reflection: "medium", particle: "medium", volumetrics: "low", water: "medium", mirror: "medium", bvh: "medium", texture_q: "high", hair: "medium", lod_bias: "0", hd_count: "4" };
  }
  return { ...base, draw_scale: "100%", crowd_density: "85%", traffic_density: "85%", gfx_preset: "2", dir_shadow: "medium", gi: "medium", lighting: "medium", local_shadow: "medium", reflection: "medium", particle: "medium", volumetrics: "medium", water: "medium", mirror: "medium", bvh: "medium", texture_q: "high", hair: "medium", lod_bias: "1", hd_count: "8" };
}

export function presetProfile(key: PresetKey): Any {
  const extraKey: ProfilePresetKey = key === "max" ? "speed" : key;
  return { ...PRESETS[key], extra: presetExtras(extraKey) };
}
