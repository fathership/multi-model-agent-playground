import type { Scenario } from './scenario';

const ORCH_PROMPT =
  'Agent yanıtlarını karşılaştır; çelişkileri ve araçla doğrulanmış verileri dikkate al. Kullanıcıya Türkçe, kısa ve doğrudan tek bir nihai cevap ver. Agent’ları tek tek listeleme, yanıtlarını aktarma.';
const AGENT_PROMPT = 'Verilen görevi bağımsız çöz. Emin olmadığın bilgileri belirt. Türkçe cevapla.';

export const MATH_QUESTION = '847293 × 72641 kaçtır? Nasıl doğruladığını belirt.';
export const WEB_QUESTION = 'Bugünün önemli bilim haberlerinden birini web üzerinden araştır. Tarihi ve kaynak bağlantısını belirt.';

export const sandboxScenarios: Scenario[] = [
  {
    id: 'free',
    title: 'Serbest Sandbox',
    description: 'Kendi ekibini kur, istediğin soruyu sor. Agent’lar, modeller ve araçlar tamamen senin elinde.',
    category: 'sandbox',
    defaults: {
      mode: 'all',
      question: '',
      orchestrator: { name: 'Orchestrator', prompt: ORCH_PROMPT, tools: [] },
      agents: [{ name: 'Agent 1', prompt: AGENT_PROMPT, tools: [] }],
    },
    suggestions: [MATH_QUESTION, WEB_QUESTION, 'Bir cümlelik bir slogan öner ve neden işe yarayacağını açıkla.'],
  },
  {
    id: 'math',
    title: 'Çarpma doğrulama',
    description: 'Bir agent hesap makinesiyle, diğeri araçsız çözer. Orchestrator hangisinin doğrulandığını ayırt eder.',
    category: 'sandbox',
    defaults: {
      mode: 'all',
      question: MATH_QUESTION,
      orchestrator: { name: 'Orchestrator', prompt: ORCH_PROMPT, tools: [] },
      agents: [
        { name: 'Hesapçı', prompt: AGENT_PROMPT + ' Hesaplamalar için hesap makinesi aracını kullan.', tools: ['calculator'] },
        { name: 'Kafadan', prompt: AGENT_PROMPT, tools: [] },
      ],
    },
    suggestions: [MATH_QUESTION, '123456789 ÷ 3607 kaçtır? Ondalık 4 basamak ver.'],
  },
  {
    id: 'web',
    title: 'Güncel bilgi araştır',
    description: 'Yalnızca yetkili agent internette arar; orchestrator kaynaklı bilgiyi kaynaksız tahminden ayırır.',
    category: 'sandbox',
    defaults: {
      mode: 'auto',
      question: WEB_QUESTION,
      orchestrator: { name: 'Orchestrator', prompt: ORCH_PROMPT, tools: [] },
      agents: [
        { name: 'Araştırmacı', prompt: AGENT_PROMPT + ' Güncel bilgi için web aramasını kullan ve kaynak ver.', tools: ['web_search'] },
        { name: 'Editör', prompt: 'Verilen bilgiyi kısa ve net bir özete dönüştür. Kaynak uydurma. Türkçe cevapla.', tools: [] },
      ],
    },
    suggestions: [WEB_QUESTION],
  },
];

export const DEFAULT_AGENT_PROMPT = AGENT_PROMPT;
export const DEFAULT_ORCH_PROMPT = ORCH_PROMPT;
