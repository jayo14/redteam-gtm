import { campusAttendance } from "./campus-attendance";
import { freelanceInvoicing } from "./freelance-invoicing";
import type { SampleDataset } from "./types";

export type { SampleDataset };

/** One-click datasets for judges. Both are 100% synthetic. */
export const SAMPLE_DATASETS: SampleDataset[] = [
  campusAttendance,
  freelanceInvoicing,
];

export function getSample(id: string): SampleDataset | undefined {
  return SAMPLE_DATASETS.find((sample) => sample.id === id);
}

export { campusAttendance, freelanceInvoicing };
