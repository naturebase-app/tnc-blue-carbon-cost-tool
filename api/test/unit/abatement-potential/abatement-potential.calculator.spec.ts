import { AbatementPotentialCalculator } from '@api/modules/calculations/calculators/abatement-potential.calculator';
import { AbatementPotentialInput } from '@api/modules/calculations/types';
import { ACTIVITY } from '@shared/entities/activity.enum';

const buildInput = (
  activity: ACTIVITY,
  buffer: number,
): AbatementPotentialInput =>
  ({
    projectInput: {
      activity,
      assumptions: { projectLength: 20, buffer },
      costAndCarbonInputs: { restorableLand: 1000 },
    },
    annualAvoidedLoss: { 1: 10, 2: 20 },
    baselineEmissionsCostPlan: { 1: 1000, 2: 3000 },
    netEmissionsReduction: { [-1]: 0, 1: 1000, 2: 3000 },
  }) as unknown as AbatementPotentialInput;

describe('AbatementPotentialCalculator', () => {
  it('returns project credit potential after the buffer is withheld', () => {
    const calculator = new AbatementPotentialCalculator(
      buildInput(ACTIVITY.CONSERVATION, 0.2),
    );

    expect(calculator.calculateProjectLevelAbatementPotential()).toBeCloseTo(
      3200,
    );
  });

  it('matches the net emission reductions when the buffer is zero', () => {
    const calculator = new AbatementPotentialCalculator(
      buildInput(ACTIVITY.RESTORATION, 0),
    );

    expect(calculator.calculateProjectLevelAbatementPotential()).toBe(4000);
  });

  it('leaves country-level conservation abatement potential unbuffered', () => {
    const calculator = new AbatementPotentialCalculator(
      buildInput(ACTIVITY.CONSERVATION, 0.2),
    );

    expect(calculator.calculateCountryLevelAbatementPotential()).toBe(200);
  });
});
