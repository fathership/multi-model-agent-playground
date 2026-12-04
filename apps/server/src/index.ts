import { serve } from '@hono/node-server';
import { createApp } from './app';
import { config, hostKeysActive } from './config';

const app = createApp();

serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => {
  const hostKeys = [config.host_keys.openai && 'OpenAI', config.host_keys.anthropic && 'Anthropic'].filter(Boolean);
  console.log(`Agent Sandbox: http://${info.address === '127.0.0.1' ? '127.0.0.1' : config.host}:${info.port}`);
  if (hostKeys.length)
    console.log(
      `Paylaşılan anahtar: ${hostKeys.join(', ')}${config.host_keys.expiresAt ? ` · bitiş ${new Date(config.host_keys.expiresAt).toLocaleString('tr-TR')}` : ''}${hostKeysActive() ? '' : ' (SÜRESİ DOLDU)'}`,
    );
  console.log(`İzin verilen host’lar: ${config.allowedHosts.join(', ')}`);
});
