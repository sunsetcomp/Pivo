import { describe, expect, it } from "vitest";
import { PRESETS, PRESET_MATCH_KEYS, PRESET_ORDER, V8_DEFAULTS, matchPreset, presetExtras, presetProfile } from "./presets";

describe("presets", () => {
  it("keeps defaults in sync with the quality console defaults", () => {
    expect(V8_DEFAULTS.profile).toBe("s");
    expect(V8_DEFAULTS.fps).toBe("60");
    expect(V8_DEFAULTS.budget).toBe(0);
    expect(V8_DEFAULTS.upscaler).toBe("dlss");
    expect(V8_DEFAULTS.mode).toBe("quality");
  });

  it("matches every named preset and returns an empty key for custom settings", () => {
    for (const key of PRESET_ORDER) {
      expect(matchPreset(PRESETS[key])).toBe(key);
    }
    expect(matchPreset({ ...PRESETS.quality, budget: 4200 })).toBe("");
    expect(PRESET_MATCH_KEYS).toContain("budget");
  });

  it("builds profile payloads with preset extras", () => {
    const max = presetProfile("max");
    expect(max.budget).toBe(0);
    expect(presetProfile("balance").budget).toBe(0);
    expect(max.extra.draw_scale).toBe("75%");
    expect(presetProfile("quality").extra.draw_scale).toBe("100%");
    expect(presetExtras("balance").gfx_preset).toBe("1");
  });
});
