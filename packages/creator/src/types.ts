export interface Cited {
  text: string;
  source_ids: string[];
}

export interface Outline {
  kind: 'outline';
  title: string;
  tone: string;
  points: Cited[];
}

export interface Script {
  kind: 'script';
  title: string;
  tone: string;
  segments: Cited[];
}

export interface Plan {
  kind: 'plan';
  title: string;
  tone: string;
  steps: Cited[];
}

export type Creation = Outline | Script | Plan;
