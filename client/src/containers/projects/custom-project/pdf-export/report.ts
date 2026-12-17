import { type CustomProjectSummary } from "@shared/dtos/custom-projects/custom-project-output.dto";
import { CUSTOM_PROJECT_PRICE_TYPE } from "@shared/dtos/custom-projects/custom-projects.enums";
import { CARBON_REVENUES_TO_COVER } from "@shared/entities/custom-project.entity";
import { COST_TYPE_SELECTOR } from "@shared/entities/projects.entity";
import type { jsPDF } from "jspdf";

import { formatNumber } from "@/lib/format";

import {
  formatCustomProjectSummaryForDisplay,
  getCustomProjectOutput,
} from "@/hooks/use-custom-project-output";

import { type YearlyBreakdownChartData } from "@/containers/projects/custom-project/annual-project-cash-flow/utils";

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const PAGE_MARGIN = 14;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2;

const COLORS = {
  background: "#FFFFFF",
  card: "#FFFFFF",
  cardHeader: "#E5F0EF",
  border: "#CBD9DD",
  foreground: "#152D40",
  muted: "#536571",
  primary: "#12636B",
  revenue: "#388E5A",
  opex: "#8A9BA8",
  capex: "#2474A6",
  income: "#B7791F",
  credits: "#178C9B",
  destructive: "#C62828",
} as const;

const SUMMARY_UNIT_MAP: Record<keyof CustomProjectSummary, string> = {
  "$/tCO2e (total cost, NPV)": "$",
  "$/ha": "$",
  "Net revenue after OPEX": "$",
  "Net revenue after Total cost": "$",
  "IRR when priced to cover OpEx": "%",
  "IRR when priced to cover total cost": "%",
  "Total cost (NPV)": "$",
  "Capital expenditure (NPV)": "$",
  "Operating expenditure (NPV)": "$",
  "Credits issued": "",
  "Total abatement potential (tCO2e, without buffer)": "tCO2e",
  "Total revenue (NPV)": "$",
  "Total revenue (non-discounted)": "$",
  "Financing cost": "$",
  "Funding gap (NPV)": "$",
  "Funding gap per tCO2e (NPV)": "$",
  "Landowner/community benefit share": "%",
};

type CardIcon = "details" | "cost" | "revenue" | "cashflow";

const SUMMARY_SECTIONS: Array<{
  title: string;
  icon: CardIcon;
  keys: Array<keyof CustomProjectSummary>;
}> = [
  {
    title: "Project costs",
    icon: "details",
    keys: [
      "Total cost (NPV)",
      "Capital expenditure (NPV)",
      "Operating expenditure (NPV)",
      "Financing cost",
      "Funding gap (NPV)",
      "Funding gap per tCO2e (NPV)",
    ],
  },
  {
    title: "Revenue and credits",
    icon: "cost",
    keys: [
      "Total revenue (NPV)",
      "Total revenue (non-discounted)",
      "Credits issued",
      "Total abatement potential (tCO2e, without buffer)",
    ],
  },
  {
    title: "Project returns",
    icon: "revenue",
    keys: [
      "Net revenue after OPEX",
      "Net revenue after Total cost",
      "$/tCO2e (total cost, NPV)",
      "$/ha",
      "IRR when priced to cover OpEx",
      "IRR when priced to cover total cost",
      "Landowner/community benefit share",
    ],
  },
];

const DEFAULT_PDF_OPTIONS = {
  priceType: CUSTOM_PROJECT_PRICE_TYPE.INITIAL_CARBON_PRICE_ASSUMPTION,
  costRangeSelector: COST_TYPE_SELECTOR.NPV,
} as const;

export interface CustomProjectPdfOptions {
  priceType?: CUSTOM_PROJECT_PRICE_TYPE;
  costRangeSelector?: COST_TYPE_SELECTOR;
}

type CustomProjectOutputView = ReturnType<typeof getCustomProjectOutput>;

export type CustomProjectReportData = {
  projectName: string;
  exportedAt: Date;
  priceType: CUSTOM_PROJECT_PRICE_TYPE;
  costRangeSelector: COST_TYPE_SELECTOR;
  projectDetails: CustomProjectOutputView["projectDetailsProps"]["data"];
  projectCost: CustomProjectOutputView["projectCostProps"];
  leftOver: CustomProjectOutputView["leftOverProps"];
  netRevenue: {
    afterOpex: number | undefined;
    afterTotalCost: number | undefined;
  };
  annualProjectCashFlow: CustomProjectOutputView["annualProjectCashFlowProps"];
  summary: ReturnType<typeof formatCustomProjectSummaryForDisplay>;
};

type PdfDocument = jsPDF;
type PdfTextOptions = {
  fontSize?: number;
  color?: string;
  style?: "normal" | "bold";
  align?: "left" | "center" | "right";
};

export const createCustomProjectReportData = (
  data: Parameters<typeof getCustomProjectOutput>[0],
  options: CustomProjectPdfOptions = {},
  exportedAt = new Date(),
): CustomProjectReportData => {
  const resolvedOptions = {
    priceType: options.priceType ?? DEFAULT_PDF_OPTIONS.priceType,
    costRangeSelector:
      options.costRangeSelector ?? DEFAULT_PDF_OPTIONS.costRangeSelector,
  };
  const output = getCustomProjectOutput(data, resolvedOptions);
  const formattedSummary = formatCustomProjectSummaryForDisplay(
    output.summaryData,
  );
  const totalRevenueNPV = formattedSummary?.["Total revenue (NPV)"];
  const netRevenueAfterOpex =
    formattedSummary?.["Net revenue after OPEX"] ??
    (typeof totalRevenueNPV === "number" &&
    typeof formattedSummary?.["Operating expenditure (NPV)"] === "number"
      ? totalRevenueNPV - formattedSummary["Operating expenditure (NPV)"]
      : undefined);
  const netRevenueAfterTotalCost =
    formattedSummary?.["Net revenue after Total cost"] ??
    (typeof totalRevenueNPV === "number" &&
    typeof formattedSummary?.["Total cost (NPV)"] === "number"
      ? totalRevenueNPV - formattedSummary["Total cost (NPV)"]
      : undefined);
  const selectedRevenue = output.leftOverProps.data?.total;
  const netRevenue = {
    afterOpex:
      typeof selectedRevenue === "number" &&
      typeof output.projectCostProps?.opex === "number"
        ? selectedRevenue - output.projectCostProps.opex
        : undefined,
    afterTotalCost:
      typeof selectedRevenue === "number" &&
      typeof output.projectCostProps?.total === "number"
        ? selectedRevenue - output.projectCostProps.total
        : undefined,
  };

  return {
    projectName: data.projectName,
    exportedAt,
    ...resolvedOptions,
    projectDetails: output.projectDetailsProps.data,
    projectCost: output.projectCostProps,
    leftOver: output.leftOverProps,
    netRevenue,
    annualProjectCashFlow: output.annualProjectCashFlowProps,
    summary: formattedSummary
      ? {
          ...formattedSummary,
          "Net revenue after OPEX": netRevenueAfterOpex,
          "Net revenue after Total cost": netRevenueAfterTotalCost,
        }
      : null,
  };
};

const toFiniteNumber = (value: number | undefined | null) =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

const formatDate = (date: Date) =>
  new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);

const formatMetricValue = (
  value: number | undefined | null,
  unit = "",
  maximumFractionDigits = 3,
) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";

  const formattedValue = formatNumber(value, {
    maximumFractionDigits,
  });

  if (unit === "%") return `${formattedValue}%`;

  return `${unit}${unit ? " " : ""}${formattedValue}`;
};

const formatCompactMetricValue = (value: number) =>
  formatNumber(value, {
    notation: "compact",
    maximumFractionDigits: 1,
  });

const drawText = (
  doc: PdfDocument,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  options: PdfTextOptions = {},
) => {
  const {
    fontSize = 9,
    color = COLORS.foreground,
    style = "normal",
    align = "left",
  } = options;
  const lineHeight = fontSize * 0.45;
  const lines = doc.splitTextToSize(text, maxWidth);

  doc.setFont("helvetica", style);
  doc.setFontSize(fontSize);
  doc.setTextColor(color);
  doc.text(lines, x, y, { align });

  return y + lines.length * lineHeight;
};

const drawPageBackground = (doc: PdfDocument) => {
  doc.setFillColor(COLORS.background);
  doc.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, "F");
};

const drawCard = (
  doc: PdfDocument,
  x: number,
  y: number,
  width: number,
  height: number,
) => {
  const headerHeight = 16;
  doc.setFillColor("#E8EDEF");
  doc.roundedRect(x + 0.6, y + 0.8, width, height, 3, 3, "F");
  doc.setFillColor(COLORS.card);
  doc.setDrawColor(COLORS.border);
  doc.setLineWidth(0.35);
  doc.roundedRect(x, y, width, height, 3, 3, "F");
  doc.setFillColor(COLORS.cardHeader);
  doc.roundedRect(x, y, width, headerHeight, 3, 3, "F");
  doc.rect(x, y + 3, width, headerHeight - 3, "F");
  doc.roundedRect(x, y, width, height, 3, 3, "S");
};

const drawCardIcon = (
  doc: PdfDocument,
  icon: CardIcon,
  iconX: number,
  iconY: number,
) => {
  doc.setDrawColor(COLORS.primary);
  doc.setFillColor(COLORS.primary);
  doc.setLineWidth(0.7);

  if (icon === "details") {
    doc.line(iconX, iconY + 2, iconX + 4, iconY);
    doc.line(iconX + 4, iconY, iconX + 8, iconY + 2);
    doc.line(iconX, iconY + 2, iconX + 4, iconY + 4);
    doc.line(iconX + 4, iconY + 4, iconX + 8, iconY + 2);
    doc.line(iconX + 1, iconY + 4, iconX + 4, iconY + 6);
    doc.line(iconX + 4, iconY + 6, iconX + 7, iconY + 4);
  } else if (icon === "cost") {
    [0, 2.5, 5].forEach((offset) => {
      doc.ellipse(iconX + 4, iconY + 1.5 + offset, 3.2, 1.1, "S");
    });
    doc.line(iconX + 0.8, iconY + 1.5, iconX + 0.8, iconY + 6.5);
    doc.line(iconX + 7.2, iconY + 1.5, iconX + 7.2, iconY + 6.5);
  } else if (icon === "revenue") {
    doc.rect(iconX, iconY + 4.5, 2, 3.5, "F");
    doc.rect(iconX + 3, iconY + 2.5, 2, 5.5, "F");
    doc.rect(iconX + 6, iconY, 2, 8, "F");
  } else {
    doc.line(iconX, iconY + 7, iconX + 2.5, iconY + 4.5);
    doc.line(iconX + 2.5, iconY + 4.5, iconX + 5, iconY + 5.5);
    doc.line(iconX + 5, iconY + 5.5, iconX + 8, iconY + 1.5);
    doc.line(iconX + 5.5, iconY + 1.5, iconX + 8, iconY + 1.5);
    doc.line(iconX + 8, iconY + 1.5, iconX + 8, iconY + 4);
  }
};

const drawCardHeading = (
  doc: PdfDocument,
  title: string,
  x: number,
  y: number,
  width: number,
  icon: CardIcon,
) => {
  drawCardIcon(doc, icon, x + 7, y + 4);
  const compact = width < 60;
  drawText(
    doc,
    title,
    x + (compact ? 17 : 18),
    y + 10,
    width - (compact ? 20 : 25),
    {
      fontSize: compact ? 8 : 10,
      style: "bold",
    },
  );
};

const drawReportHeader = (
  doc: PdfDocument,
  report: CustomProjectReportData,
  title: string,
) => {
  drawText(doc, title, PAGE_MARGIN, 18, CONTENT_WIDTH * 0.65, {
    fontSize: 17,
    style: "bold",
  });
  drawText(doc, report.projectName, PAGE_MARGIN, 26, CONTENT_WIDTH * 0.65, {
    fontSize: 9,
    color: COLORS.muted,
  });
  drawText(
    doc,
    `Exported ${formatDate(report.exportedAt)}`,
    PAGE_WIDTH - PAGE_MARGIN,
    17,
    CONTENT_WIDTH * 0.3,
    {
      fontSize: 8,
      color: COLORS.muted,
      align: "right",
    },
  );
  drawText(
    doc,
    `${report.costRangeSelector.toUpperCase()} · ${report.priceType}`,
    PAGE_WIDTH - PAGE_MARGIN,
    25,
    CONTENT_WIDTH * 0.3,
    {
      fontSize: 7,
      color: COLORS.primary,
      align: "right",
    },
  );
};

type Detail = {
  label: string;
  value: string;
  subValues?: string[];
};

const drawDetailColumn = (
  doc: PdfDocument,
  details: Detail[],
  x: number,
  y: number,
  width: number,
) => {
  let currentY = y;

  details.forEach(({ label, value, subValues }) => {
    currentY = drawText(doc, label, x, currentY, width, {
      fontSize: 6.5,
      color: COLORS.muted,
    });
    currentY = drawText(doc, value, x, currentY + 2, width, {
      fontSize: 8,
      style: "bold",
    });
    if (subValues) {
      subValues.forEach((subValue) => {
        currentY = drawText(doc, subValue, x, currentY + 1, width, {
          fontSize: 6.5,
          color: COLORS.muted,
        });
      });
    }
    currentY += 3;
  });
};

const getProjectDetailColumns = (
  details: CustomProjectReportData["projectDetails"],
): Detail[][] => {
  const thirdColumn: Detail[] = [
    {
      label: "Project length",
      value: `${formatNumber(details.projectLength)} years`,
    },
  ];

  if (typeof details.lossRate === "number") {
    thirdColumn.push({
      label: "Loss rate",
      value: `${formatNumber(Math.abs(details.lossRate))} %`,
    });
  }

  if (details.emissionFactors) {
    if (typeof details.emissionFactors.emissionFactor === "number") {
      thirdColumn.push({
        label: "Emission factor",
        value: `${formatNumber(details.emissionFactors.emissionFactor)} tCO2e/ha/yr`,
      });
    } else {
      thirdColumn.push({
        label: "Emission factors",
        value: "Project-specific",
        subValues: [
          `AGB ${formatNumber(details.emissionFactors.emissionFactorAgb)} tCO2e/ha/yr`,
          `SOC ${formatNumber(details.emissionFactors.emissionFactorSoc)} tCO2e/ha/yr`,
        ],
      });
    }
  }

  if (details.restorationActivity) {
    thirdColumn.push({
      label: "Restoration activity type",
      value: details.restorationActivity,
    });
  }

  if (typeof details.sequestrationRate === "number") {
    thirdColumn.push({
      label: "Sequestration rate",
      value: `${formatNumber(details.sequestrationRate)} tCO2e/ha/yr`,
    });
  }

  return [
    [
      {
        label: "Country",
        value: details.country?.name ?? details.country?.code ?? "—",
      },
      {
        label: "Ecosystem",
        value: details.ecosystem,
      },
      {
        label: "Carbon revenues to cover",
        value: details.carbonRevenuesToCover ?? "—",
      },
      ...(typeof details.totalCreditsIssued === "number"
        ? [
            {
              label: "Total credit generation",
              value: `${formatNumber(details.totalCreditsIssued)} tCO2e`,
            },
          ]
        : []),
    ],
    [
      {
        label: "Project size",
        value: `${formatNumber(details.projectSize)} hectares`,
      },
      {
        label: "Activity type",
        value: details.activity,
      },
      {
        label: details.initialCarbonPrice.label,
        value: formatMetricValue(details.initialCarbonPrice.value, "$", 2),
      },
    ],
    thirdColumn,
  ];
};

const drawProjectDetails = (
  doc: PdfDocument,
  report: CustomProjectReportData,
  x: number,
  y: number,
  width: number,
  height: number,
) => {
  drawCard(doc, x, y, width, height);
  drawCardHeading(doc, "Project details", x, y, width, "details");

  const columns = getProjectDetailColumns(report.projectDetails);
  const gap = 5;
  const columnWidth = (width - 14 - gap * 2) / 3;
  columns.forEach((details, index) => {
    drawDetailColumn(
      doc,
      details,
      x + 7 + index * (columnWidth + gap),
      y + 20,
      columnWidth,
    );
  });
};

const drawLegendItem = (
  doc: PdfDocument,
  label: string,
  color: string,
  x: number,
  y: number,
  width: number,
) => {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  const labelLines = doc.splitTextToSize(label, width - 5);
  const lineHeight = 6.5 * 0.45;
  const swatchY = y - 2.7 + ((labelLines.length - 1) * lineHeight) / 2;

  doc.setFillColor(color);
  doc.roundedRect(x, swatchY, 3, 3, 0.7, 0.7, "F");
  drawText(doc, label, x + 5, y, width - 5, {
    fontSize: 6.5,
    color: COLORS.muted,
  });
};

const drawProjectCost = (
  doc: PdfDocument,
  report: CustomProjectReportData,
  x: number,
  y: number,
  width: number,
  height: number,
) => {
  const projectCost = report.projectCost ?? { total: 0, capex: 0, opex: 0 };
  drawCard(doc, x, y, width, height);
  drawCardHeading(doc, "Total project cost", x, y, width, "cost");
  drawText(
    doc,
    report.costRangeSelector.toUpperCase(),
    x + 7,
    y + 22,
    width - 14,
    {
      fontSize: 6.5,
      color: COLORS.muted,
    },
  );
  drawText(
    doc,
    formatMetricValue(projectCost.total, "$", 2),
    x + 7,
    y + 34,
    width - 14,
    { fontSize: 13, style: "bold" },
  );

  const chartTop = y + 46;
  const chartBottom = y + 65;
  const chartHeight = chartBottom - chartTop;
  const maxValue = Math.max(
    Math.abs(toFiniteNumber(projectCost.capex)),
    Math.abs(toFiniteNumber(projectCost.opex)),
    1,
  );
  const barWidth = 9;
  const bars = [
    { label: "CapEx", value: projectCost.capex, color: COLORS.capex },
    { label: "OpEx", value: projectCost.opex, color: COLORS.opex },
  ];

  doc.setDrawColor(COLORS.border);
  doc.setLineWidth(0.3);
  doc.line(x + 7, chartBottom, x + width - 7, chartBottom);
  bars.forEach(({ label, value, color }, index) => {
    const centerX = x + width * (index === 0 ? 0.34 : 0.7);
    const barHeight = Math.max(
      (Math.abs(toFiniteNumber(value)) / maxValue) * chartHeight,
      1,
    );
    doc.setFillColor(color);
    doc.roundedRect(
      centerX - barWidth / 2,
      chartBottom - barHeight,
      barWidth,
      barHeight,
      1,
      1,
      "F",
    );
    drawText(
      doc,
      `$${formatCompactMetricValue(Math.abs(toFiniteNumber(value)))}`,
      centerX,
      chartTop - 1,
      24,
      { fontSize: 6.5, color: COLORS.muted, align: "center" },
    );
    drawText(doc, label, centerX, chartBottom + 6, 20, {
      fontSize: 6.5,
      color: COLORS.muted,
      align: "center",
    });
  });
};

const drawLeftOver = (
  doc: PdfDocument,
  report: CustomProjectReportData,
  x: number,
  y: number,
  width: number,
  height: number,
) => {
  drawCard(doc, x, y, width, height);
  drawCardHeading(doc, "Net revenue", x, y, width, "revenue");
  drawText(
    doc,
    report.costRangeSelector.toUpperCase(),
    x + 7,
    y + 22,
    width - 14,
    {
      fontSize: 6.5,
      color: COLORS.muted,
    },
  );
  const metrics = [
    {
      label: "Net revenue after OPEX",
      value: report.netRevenue.afterOpex,
    },
    {
      label: "Net revenue after total cost",
      value: report.netRevenue.afterTotalCost,
    },
  ];
  metrics.forEach(({ label, value }, index) => {
    const rowY = y + 38 + index * 21;
    if (index > 0) {
      doc.setDrawColor(COLORS.border);
      doc.setLineWidth(0.25);
      doc.line(x + 7, rowY - 5, x + width - 7, rowY - 5);
    }
    drawText(doc, label, x + 7, rowY, width - 14, {
      fontSize: 7,
      color: COLORS.muted,
    });
    drawText(
      doc,
      formatMetricValue(value, "$", 2),
      x + 7,
      rowY + 9,
      width - 14,
      { fontSize: 10, style: "bold" },
    );
  });
};

type ChartSeriesKey =
  | "estimatedRevenuePlan"
  | "opexTotalCostPlan"
  | "capexTotalCostPlan"
  | "annualNetCashFlow"
  | "cumulativeNetIncomePlan"
  | "cumulativeCreditsPlan";

const getChartValue = (
  item: YearlyBreakdownChartData[number],
  key: ChartSeriesKey,
) => toFiniteNumber(item[key]);

const drawChartLine = (
  doc: PdfDocument,
  data: YearlyBreakdownChartData,
  key: ChartSeriesKey,
  x: (index: number) => number,
  y: (value: number) => number,
  color: string,
) => {
  if (data.length < 2) return;

  doc.setDrawColor(color);
  doc.setLineWidth(0.6);
  for (let index = 1; index < data.length; index += 1) {
    doc.line(
      x(index - 1),
      y(getChartValue(data[index - 1], key)),
      x(index),
      y(getChartValue(data[index], key)),
    );
  }
};

const drawCashflowChart = (
  doc: PdfDocument,
  report: CustomProjectReportData,
  x: number,
  y: number,
  width: number,
  height: number,
) => {
  const chartData = report.annualProjectCashFlow.chartData;
  drawCard(doc, x, y, width, height);
  drawCardHeading(doc, "Annual project cash flow", x, y, width, "cashflow");

  if (chartData.length === 0) {
    drawText(doc, "No cash-flow data available.", x + 7, y + 30, width - 14, {
      fontSize: 8,
      color: COLORS.muted,
    });
    return;
  }

  const chartX = x + 12;
  const chartY = y + 20;
  const chartWidth = width - 20;
  const chartHeight = height - 52;
  const values = chartData.flatMap((item) => [
    getChartValue(item, "estimatedRevenuePlan"),
    getChartValue(item, "opexTotalCostPlan"),
    getChartValue(item, "capexTotalCostPlan"),
    getChartValue(item, "annualNetCashFlow"),
    getChartValue(item, "cumulativeNetIncomePlan"),
    getChartValue(item, "cumulativeCreditsPlan"),
  ]);
  const minValue = Math.min(0, ...values);
  const maxValue = Math.max(0, ...values);
  const range = Math.max(maxValue - minValue, 1);
  const yScale = (value: number) =>
    chartY + chartHeight - ((value - minValue) / range) * chartHeight;
  const xScale = (index: number) =>
    chartX + ((index + 0.5) / chartData.length) * chartWidth;

  doc.setLineWidth(0.25);
  doc.setDrawColor(COLORS.border);
  for (let index = 0; index <= 4; index += 1) {
    const gridY = chartY + (chartHeight / 4) * index;
    doc.line(chartX, gridY, chartX + chartWidth, gridY);
    drawText(
      doc,
      formatCompactMetricValue(maxValue - (range / 4) * index),
      x + 2,
      gridY + 2,
      10,
      { fontSize: 5.5, color: COLORS.muted },
    );
  }

  const barSeries: Array<{ key: ChartSeriesKey; color: string }> = [
    { key: "estimatedRevenuePlan", color: COLORS.revenue },
    { key: "opexTotalCostPlan", color: COLORS.opex },
    { key: "capexTotalCostPlan", color: COLORS.capex },
  ];
  const slotWidth = chartWidth / chartData.length;
  const barWidth = Math.max(Math.min(slotWidth * 0.62, 7), 1.2);

  chartData.forEach((item, index) => {
    let positiveBase = 0;
    let negativeBase = 0;
    barSeries.forEach(({ key, color }) => {
      const value = getChartValue(item, key);
      if (value === 0) return;

      const base = value >= 0 ? positiveBase : negativeBase;
      const next = base + value;
      const top = Math.min(yScale(base), yScale(next));
      const barHeight = Math.abs(yScale(base) - yScale(next));
      doc.setFillColor(color);
      doc.roundedRect(
        xScale(index) - barWidth / 2,
        top,
        barWidth,
        Math.max(barHeight, 0.5),
        0.8,
        0.8,
        "F",
      );
      if (value >= 0) positiveBase = next;
      else negativeBase = next;
    });
  });

  const zeroY = yScale(0);
  doc.setDrawColor(COLORS.muted);
  doc.setLineWidth(0.35);
  doc.line(chartX, zeroY, chartX + chartWidth, zeroY);

  if (typeof report.annualProjectCashFlow.breakevenPoint === "number") {
    const breakEvenIndex = chartData.findIndex(
      (item) => item.year === report.annualProjectCashFlow.breakevenPoint,
    );
    if (breakEvenIndex >= 0) {
      doc.setDrawColor(COLORS.destructive);
      doc.setLineWidth(0.6);
      doc.line(
        xScale(breakEvenIndex),
        chartY,
        xScale(breakEvenIndex),
        chartY + chartHeight,
      );
    }
  }

  drawChartLine(
    doc,
    chartData,
    "annualNetCashFlow",
    xScale,
    yScale,
    COLORS.foreground,
  );
  drawChartLine(
    doc,
    chartData,
    "cumulativeNetIncomePlan",
    xScale,
    yScale,
    COLORS.income,
  );
  drawChartLine(
    doc,
    chartData,
    "cumulativeCreditsPlan",
    xScale,
    yScale,
    COLORS.credits,
  );

  chartData.forEach((item, index) => {
    const label = String(item.year);
    drawText(doc, label, xScale(index), chartY + chartHeight + 7, slotWidth, {
      fontSize: 5.5,
      color: COLORS.muted,
      align: "center",
    });
  });

  const incomeLabel =
    report.annualProjectCashFlow.carbonRevenuesToCover ===
    CARBON_REVENUES_TO_COVER.CAPEX_AND_OPEX
      ? "Cumulative net income (Revenue - CapEx - OpEx)"
      : "Cumulative net income (Revenue - OpEx)";
  const legend = [
    ["Est. revenue", COLORS.revenue],
    ["Total OpEx", COLORS.opex],
    ["Total CapEx", COLORS.capex],
    ["Annual net cash flow", COLORS.foreground],
    [incomeLabel, COLORS.income],
    ["Credit generation", COLORS.credits],
    ["Breakeven point", COLORS.destructive],
  ] as const;
  const legendColumns = 4;
  const legendWidth = width - 16;
  const legendColumnWidth = legendWidth / legendColumns;
  const legendTop = y + height - 18;
  legend.forEach(([label, color], index) => {
    const column = index % legendColumns;
    const row = Math.floor(index / legendColumns);
    drawLegendItem(
      doc,
      label,
      color,
      x + 8 + column * legendColumnWidth,
      legendTop + row * 9,
      legendColumnWidth,
    );
  });
};

const drawSummaryPage = (doc: PdfDocument, report: CustomProjectReportData) => {
  drawPageBackground(doc);
  drawReportHeader(doc, report, "Summary");

  const tableX = PAGE_MARGIN;
  const tableWidth = CONTENT_WIDTH;
  const tableY = 38;
  const tableHeight = PAGE_HEIGHT - tableY - PAGE_MARGIN;
  const labelX = tableX + 11;
  const valueX = tableX + tableWidth - 10;

  drawCard(doc, tableX, tableY, tableWidth, tableHeight);

  let currentY = tableY;
  SUMMARY_SECTIONS.forEach(({ title, icon, keys }, sectionIndex) => {
    const sectionHeight = sectionIndex === 0 ? 16 : 11;
    if (sectionIndex > 0) {
      doc.setFillColor(COLORS.cardHeader);
      doc.roundedRect(
        tableX + 0.5,
        currentY,
        tableWidth - 1,
        sectionHeight,
        2,
        2,
        "F",
      );
    }

    drawCardIcon(doc, icon, tableX + 7, currentY + (sectionHeight - 8) / 2);
    drawText(
      doc,
      title,
      tableX + 18,
      currentY + sectionHeight / 2 + 2,
      tableWidth - 28,
      {
        fontSize: 8.5,
        color: COLORS.primary,
        style: "bold",
      },
    );
    currentY += sectionHeight;

    keys.forEach((key) => {
      const labelWidth = tableWidth * 0.68;
      const labelLines = doc.splitTextToSize(key, labelWidth);
      const rowHeight = Math.max(labelLines.length * 4.2, 9) + 2.5;
      drawText(doc, key, labelX, currentY + 7.5, labelWidth, {
        fontSize: 8.5,
      });
      drawText(
        doc,
        formatMetricValue(report.summary?.[key], SUMMARY_UNIT_MAP[key]),
        valueX,
        currentY + 7.5,
        tableWidth * 0.25,
        {
          fontSize: 9,
          style: "bold",
          align: "right",
        },
      );
      currentY += rowHeight;
      doc.setDrawColor(COLORS.border);
      doc.setLineWidth(0.25);
      doc.line(tableX + 5, currentY, tableX + tableWidth - 5, currentY);
    });
  });
};

export const renderCustomProjectPdf = (
  doc: PdfDocument,
  report: CustomProjectReportData,
) => {
  drawPageBackground(doc);
  drawReportHeader(doc, report, "Custom project overview");

  const cardY = 34;
  const cardHeight = 82;
  const gap = 4;
  const detailsWidth = 84;
  const metricWidth = (CONTENT_WIDTH - detailsWidth - gap * 2) / 2;

  drawProjectDetails(doc, report, PAGE_MARGIN, cardY, detailsWidth, cardHeight);
  drawProjectCost(
    doc,
    report,
    PAGE_MARGIN + detailsWidth + gap,
    cardY,
    metricWidth,
    cardHeight,
  );
  drawLeftOver(
    doc,
    report,
    PAGE_MARGIN + detailsWidth + gap + metricWidth + gap,
    cardY,
    metricWidth,
    cardHeight,
  );
  drawCashflowChart(
    doc,
    report,
    PAGE_MARGIN,
    cardY + cardHeight + 8,
    CONTENT_WIDTH,
    PAGE_HEIGHT - (cardY + cardHeight + 8) - PAGE_MARGIN,
  );

  doc.addPage("a4", "portrait");
  drawSummaryPage(doc, report);
};

const getFileName = (projectName: string) => {
  const safeName = projectName
    .trim()
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();

  return `${safeName || "custom-project"}-report.pdf`;
};

export const downloadCustomProjectPdf = async (
  data: Parameters<typeof getCustomProjectOutput>[0],
  options: CustomProjectPdfOptions = {},
) => {
  const { jsPDF } = await import("jspdf");
  const report = createCustomProjectReportData(data, options);
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  renderCustomProjectPdf(doc, report);
  doc.save(getFileName(report.projectName));
};
