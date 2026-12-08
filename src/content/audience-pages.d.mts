export interface AudiencePage {
  slug: string;
  path: string;
  group: string;
  title: string;
  description: string;
  intro: string;
  visual: string;
  sections: [string, string][];
  related: string[];
}

export const audiencePages: AudiencePage[];
