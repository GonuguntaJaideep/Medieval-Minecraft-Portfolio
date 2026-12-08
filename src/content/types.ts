/** Shape of the files in public/content/. Plain data only: no coordinates, no engine, no layout. */
export interface Img { src: string; alt: string; caption?: string }
export type Media =
  | { type: 'image'; src: string; alt: string; caption?: string }
  | { type: 'diagram'; src: string; alt: string; caption?: string }
  | { type: 'video'; src: string; alt: string; caption?: string }
  | { type: 'prototype'; url: string; title?: string; caption?: string }
  | { type: 'link'; url: string; title?: string; caption?: string };
export interface Section { text: string[]; media: Media[] }
export interface Project {
  id: string; title: string; summary: string; year: string; role: string; tags: string[];
  exhibition: string; cover: Img;
  caseStudy: Record<'brief' | 'research' | 'insights' | 'exploration' | 'development' | 'outcome', Section>;
}
export interface Profile {
  name: string; title: string; tagline: string; welcome: string[];
  about: { intro: string[]; philosophy: string[]; interests: string[] };
  portrait: Img; sketches: Img[];
}
export interface ExperienceItem { role: string; organisation: string; period: string; summary: string; responsibilities: string[]; achievements: string[] }
export interface EducationItem { institution: string; qualification: string; period: string; details: string[] }
export interface Resume { file: string; fileLabel: string; updated: string; summary: string[] }
export interface Contact { email: string; availability: string; socials: { label: string; url: string }[]; contactForm: { endpoint: string } }
export interface ExperimentItem { kind: 'illustration' | 'sketch' | 'experiment' | 'small-project'; title: string; description: string; image: Img; url: string }
export interface Content {
  profile: Profile;
  projects: Project[];
  experience: ExperienceItem[];
  education: EducationItem[];
  resume: Resume;
  contact: Contact;
  experiments: ExperimentItem[];
}
