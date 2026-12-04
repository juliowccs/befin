import { describe, expect, it } from "vitest";
import {
  convertFlatToPercentages,
  convertPercentagesToFlat,
  getFlatTemplateTotalCents,
  isFlatTemplateAvailable,
} from "../distribution-templates";

describe("distribution-templates", () => {
  it("evaluates flat template availability against free balance", () => {
    const flatTemplate = {
      mode: "FIXED" as const,
      items: [
        { envelope_id: "e1", value: 10000 },
        { envelope_id: "e2", value: 5000 },
      ],
    };

    expect(getFlatTemplateTotalCents(flatTemplate)).toBe(15000);
    expect(isFlatTemplateAvailable(flatTemplate, 15000)).toBe(true);
    expect(isFlatTemplateAvailable(flatTemplate, 20000)).toBe(true);
    expect(isFlatTemplateAvailable(flatTemplate, 14999)).toBe(false);

    expect(
      isFlatTemplateAvailable(
        {
          mode: "PERCENTAGE",
          items: [{ envelope_id: "e1", value: 100 }],
        },
        0,
      ),
    ).toBe(true);
  });

  it("performs reverse conversion from flat cents to percentages relative to base or sum", () => {
    const pctWithBase = convertFlatToPercentages(
      [
        { envelopeId: "e1", cents: 25000 },
        { envelopeId: "e2", cents: 50000 },
      ],
      100000,
    );
    expect(pctWithBase).toEqual({ e1: 25, e2: 50 });

    const pctWithoutBase = convertFlatToPercentages([
      { envelopeId: "e1", cents: 10000 },
      { envelopeId: "e2", cents: 30000 },
    ]);
    expect(pctWithoutBase).toEqual({ e1: 25, e2: 75 });

    const roundingClamp = convertFlatToPercentages(
      [
        { envelopeId: "e1", cents: 33333 },
        { envelopeId: "e2", cents: 33333 },
        { envelopeId: "e3", cents: 33334 },
      ],
      100000,
    );
    const totalPct = Object.values(roundingClamp).reduce((s, p) => s + p, 0);
    expect(totalPct).toBeLessThanOrEqual(100);
  });

  it("converts percentages to exact integer cent allocations without losing cents", () => {
    const centsMap = convertPercentagesToFlat(10000, [
      { envelopeId: "e1", percentage: 33.33 },
      { envelopeId: "e2", percentage: 33.33 },
      { envelopeId: "e3", percentage: 33.34 },
    ]);
    expect(centsMap.e1 + centsMap.e2 + centsMap.e3).toBe(10000);
  });
});
