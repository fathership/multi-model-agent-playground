import type { Scenario } from '../scenarios/scenario';
import { simTools } from './tools';
import { simQuestion } from './world';
import type { World } from './types';

/** Bir maili işleyen çalıştırma için senaryo: dünya verisine bağlı araçlar + mail görev metni. */
export function simScenario(w: World, mailId: string): Scenario & { question: string } {
  const mail = w.mails.find((m) => m.id === mailId && m.folder === 'inbox');
  if (!mail) throw new Error('Mail bulunamadı.');
  return {
    id: 'sim-support',
    title: 'Destek masası',
    description: `${w.company.unvan} destek masası: ${mail.subject}`,
    category: 'simulation',
    defaults: {
      mode: 'auto',
      question: '',
      orchestrator: { name: 'Destek Yöneticisi', prompt: '', tools: [] },
      agents: [],
    },
    tools: simTools(w, mailId),
    // Yönetici politika okur, sırayla birkaç uzmana delege eder, cevap gönderir ve iç not yazar:
    // varsayılan 5 tur sıralı modda cevap_gonder'e yer bırakmıyordu.
    orchestratorTurns: 12,
    question: simQuestion(w, mail),
  };
}
