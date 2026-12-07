"use client";

import { Section, Step, Stepper } from "./ds";

export function FloorIndicator({
  label,
  steps,
  activeStep,
}: {
  label: string;
  steps: { key: string; label: string }[];
  activeStep: number;
}) {
  return (
    <Section role="region" aria-label={label} padding={4}>
      <Stepper activeStep={Math.max(0, Math.min(activeStep, steps.length - 1))} label={label} density="compact" indicatorPosition="on-track">
        {steps.map((step, index) => (
          <Step key={step.key} step={index} label={step.label} />
        ))}
      </Stepper>
    </Section>
  );
}
