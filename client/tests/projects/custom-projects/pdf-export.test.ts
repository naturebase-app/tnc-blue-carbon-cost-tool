import { CUSTOM_PROJECT_PRICE_TYPE } from "@shared/dtos/custom-projects/custom-projects.enums";
import { CARBON_REVENUES_TO_COVER } from "@shared/entities/custom-project.entity";
import { COST_TYPE_SELECTOR } from "@shared/entities/projects.entity";
import { CustomProjectStub } from "@shared/lib/stubs/custom-project.stub";
import { describe, expect, it, vi } from "vitest";

import {
  createCustomProjectReportData,
  renderCustomProjectPdf,
} from "@/containers/projects/custom-project/pdf-export/report";

describe("custom project PDF export", () => {
  it("uses the selected cost and carbon-price outputs", () => {
    const report = createCustomProjectReportData(
      CustomProjectStub.DEFAULT_CONSERVATION_CUSTOM_PROJECT,
      {
        costRangeSelector: COST_TYPE_SELECTOR.NPV,
        priceType: CUSTOM_PROJECT_PRICE_TYPE.INITIAL_CARBON_PRICE_ASSUMPTION,
      },
      new Date("2026-11-13T19:41:07.584Z"),
    );

    expect(report.projectName).toBe("My custom project");
    expect(report.projectCost).toMatchObject({
      total: 2503854.27918858,
      capex: 1505525.2721514185,
      opex: 998329.0070371614,
    });
    expect(report.annualProjectCashFlow.chartData.length).toBeGreaterThan(0);
    expect(report.annualProjectCashFlow.carbonRevenuesToCover).toBe(
      CARBON_REVENUES_TO_COVER.OPEX,
    );
    expect(report.summary).toMatchObject({
      "$/tCO2e (total cost, NPV)": 61.470410294099835,
      "Total cost (NPV)": 2503854.27918858,
    });
    expect(report.summary?.["Net revenue after OPEX"]).toBeCloseTo(
      -493830.3622,
      3,
    );
    expect(report.summary?.["Net revenue after Total cost"]).toBeCloseTo(
      -1999355.6343,
      3,
    );
    expect(report.netRevenue.afterOpex).toBeCloseTo(3021902.4433, 3);
    expect(report.netRevenue.afterTotalCost).toBeCloseTo(1516377.1711, 3);
    expect(report.exportedAt).toEqual(new Date("2026-11-13T19:41:07.584Z"));
  });

  it("renders an overview page and a summary page", async () => {
    const { jsPDF } = await import("jspdf");
    const report = createCustomProjectReportData(
      CustomProjectStub.DEFAULT_CONSERVATION_CUSTOM_PROJECT,
    );
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });
    const textSpy = vi.spyOn(doc, "text");

    renderCustomProjectPdf(doc, report);

    expect(doc.getNumberOfPages()).toBe(2);
    const renderedText = textSpy.mock.calls
      .map(([text]) => String(text))
      .join(" ");
    expect(renderedText).toMatch(/\d[\d,]*(?:\.\d+)?%/);
    expect(renderedText).not.toMatch(/%\s+\d/);
  });
});
