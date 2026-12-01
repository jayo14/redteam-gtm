/** A one-click demo dataset. All content is synthetic and GDPR-safe. */
export interface SampleDataset {
  id: string;
  title: string;
  subtitle: string;
  /** Prefilled founder thesis so a judge can run without typing anything. */
  thesis: string;
  notes: string;
  interviewCount: number;
  /** Shown in the UI so the token/word ceiling is never a surprise. */
  wordCount: number;
}
