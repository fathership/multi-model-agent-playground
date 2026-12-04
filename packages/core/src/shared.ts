// Tarayıcıda güvenle içe aktarılabilen kısım (SDK veya Node bağımlılığı yok).
export * from './types';
export type { ScenarioSummary, ScoreCard } from './scenarios/scenario';
export { LIMITS, DEFAULT_GUIDES } from './engine';
export * from './sim/types';
export * from './sim/connections';
export { MAIL_TEMPLATES, type MailTemplate } from './sim/seedMails';
export { metrics } from './sim/company';
