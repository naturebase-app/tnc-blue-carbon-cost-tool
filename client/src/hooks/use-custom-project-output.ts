import { useMemo } from "react";

import {
  ConservationProjectOutput,
  RestorationProjectOutput,
  sortCustomProjectSummary,
} from "@shared/dtos/custom-projects/custom-project-output.dto";
import { CUSTOM_PROJECT_PRICE_TYPE } from "@shared/dtos/custom-projects/custom-projects.enums";
import { ACTIVITY } from "@shared/entities/activity.enum";
import {
  CARBON_REVENUES_TO_COVER,
  CustomProject,
} from "@shared/entities/custom-project.entity";
import { COST_TYPE_SELECTOR } from "@shared/entities/projects.entity";

import { toPercentageValue } from "@/lib/format";

import { CUSTOM_PROJECT_OUTPUTS } from "@/constants/tooltip";

import {
  getBreakdownYears,
  parseYearlyBreakdownForChart,
  parseYearlyBreakdownForTable,
} from "@/containers/projects/custom-project/annual-project-cash-flow/utils";
import { parseCostDetailsForTable } from "@/containers/projects/custom-project/cost-details/table/utils";
import { useCustomProjectFilters } from "@/containers/projects/url-store";

type CustomProjectOutputOptions = {
  costRangeSelector: (typeof COST_TYPE_SELECTOR)[keyof typeof COST_TYPE_SELECTOR];
  priceType: CUSTOM_PROJECT_PRICE_TYPE;
};

const getInitialCarbonPriceLabel = (
  priceType: CUSTOM_PROJECT_PRICE_TYPE,
  carbonRevenuesToCover?: CARBON_REVENUES_TO_COVER,
): string => {
  if (priceType === CUSTOM_PROJECT_PRICE_TYPE.INITIAL_CARBON_PRICE_ASSUMPTION)
    return "Initial carbon price";

  if (carbonRevenuesToCover === CARBON_REVENUES_TO_COVER.CAPEX_AND_OPEX)
    return "OpEx + CapEx breakeven price";

  return "OpEx breakeven price";
};
const isConservationProjectOutput = (
  output: ConservationProjectOutput | RestorationProjectOutput | null,
  activity: ACTIVITY,
): output is ConservationProjectOutput => {
  return activity === ACTIVITY.CONSERVATION;
};

export const getCustomProjectOutput = (
  data: InstanceType<typeof CustomProject>,
  { costRangeSelector, priceType }: CustomProjectOutputOptions,
) => {
  const key =
    priceType === CUSTOM_PROJECT_PRICE_TYPE.INITIAL_CARBON_PRICE_ASSUMPTION
      ? "initialCarbonPriceComputationOutput"
      : "breakevenPriceComputationOutput";
  const output = data.output[key];
  const carbonRevenuesToCover = output?.carbonRevenuesToCover;

  const projectDetailsProps = {
    data: {
      country: data.country,
      projectSize: data.projectSize,
      projectLength: data.projectLength,
      ecosystem: data.ecosystem,
      activity: data.activity,
      carbonRevenuesToCover,
      initialCarbonPrice: {
        label: getInitialCarbonPriceLabel(priceType, carbonRevenuesToCover),
        value: output?.initialCarbonPrice,
      },
      lossRate: isConservationProjectOutput(output, data.activity)
        ? parseFloat(toPercentageValue(output?.lossRate ?? 0))
        : null,
      emissionFactors: isConservationProjectOutput(output, data.activity)
        ? output.emissionFactors
        : null,
      sequestrationRate: isConservationProjectOutput(output, data.activity)
        ? null
        : output?.sequestrationRate,
      restorationActivity: data.input?.parameters?.restorationActivity,
      totalCreditsIssued: output?.summary?.["Credits issued"],
    },
  };

  const costDetails = {
    total: parseCostDetailsForTable(
      projectDetailsProps.data.activity,
      output?.costDetails.total,
    ),
    npv: parseCostDetailsForTable(
      projectDetailsProps.data.activity,
      output?.costDetails.npv,
    ),
  };

  const costDetailsProps = costDetails[costRangeSelector].map((cost) => ({
    ...cost,
    sensitivityAnalysis:
      output?.sensitivityAnalysis?.[
        cost.costName as keyof typeof output.sensitivityAnalysis
      ],
  }));

  const chartData = parseYearlyBreakdownForChart(
    output?.yearlyBreakdown || [],
    getBreakdownYears(output?.yearlyBreakdown || []),
  );

  const tableData = parseYearlyBreakdownForTable(output?.yearlyBreakdown || []);

  const summaryData = output?.summary
    ? {
        ...sortCustomProjectSummary(output.summary),
        "IRR when priced to cover OpEx": parseFloat(
          toPercentageValue(output.summary["IRR when priced to cover OpEx"]),
        ),
      }
    : null;

  let title = "";
  let tooltipContent;
  if (data.input.carbonRevenuesToCover === CARBON_REVENUES_TO_COVER.OPEX) {
    title = "Net revenue after OPEX";
    tooltipContent = CUSTOM_PROJECT_OUTPUTS.NET_REVENUE_AFTER_OPEX_TOTAL_COST;
  } else {
    title = "Net revenue after Total cost";
    tooltipContent =
      CUSTOM_PROJECT_OUTPUTS.NET_REVENUE_AFTER_CAPEX_OPEX_TOTAL_COST;
  }

  const leftOverProps = {
    title,
    tooltip: {
      title,
      content: tooltipContent,
    },
    data: output?.leftover[costRangeSelector],
  };

  const annualProjectCashFlowProps = {
    tableData,
    chartData,
    carbonRevenuesToCover: output?.carbonRevenuesToCover,
    breakevenPoint:
      chartData.find((item) => item.cumulativeNetIncomePlan > 0)?.year || null,
  };

  return {
    projectCostProps: output?.totalProjectCost[costRangeSelector],
    leftOverProps,
    projectDetailsProps,
    costDetailsProps,
    annualProjectCashFlowProps,
    summaryData,
    output,
  };
};

export const formatCustomProjectSummaryForDisplay = (
  summaryData: ReturnType<typeof getCustomProjectOutput>["summaryData"],
) => {
  if (!summaryData) return null;

  return {
    ...summaryData,
    "IRR when priced to cover OpEx": parseFloat(
      toPercentageValue(summaryData["IRR when priced to cover OpEx"]),
    ),
    "Landowner/community benefit share": parseFloat(
      toPercentageValue(summaryData["Landowner/community benefit share"]),
    ),
  };
};

export const useCustomProjectOutput = (
  data: InstanceType<typeof CustomProject>,
) => {
  const [{ costRangeSelector, priceType }] = useCustomProjectFilters();

  return useMemo(
    () =>
      getCustomProjectOutput(data, {
        costRangeSelector,
        priceType,
      }),
    [costRangeSelector, data, priceType],
  );
};
