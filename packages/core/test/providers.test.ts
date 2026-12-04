import { describe, expect, it } from 'vitest';
import { createAnthropic, createOpenAI, openaiBudget } from '../src/index';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'request-id': 'req_test' } });

describe('OpenAI adaptörü', () => {
  it('bütçe regex’i eskisiyle aynı', () => {
    expect(openaiBudget('gpt-5-mini')).toBe(16000);
    expect(openaiBudget('o3')).toBe(16000);
    expect(openaiBudget('gpt-4.1-mini')).toBe(4000);
  });

  it('Chat Completions yanıtını normalize eder ve araç sonucunu geri yollar', async () => {
    const bodies: any[] = [];
    const fetcher = (async (_u: string, init: RequestInit) => {
      const b = JSON.parse(init.body as string);
      bodies.push(structuredClone(b));
      return bodies.length === 1
        ? json({
            choices: [{ finish_reason: 'tool_calls', message: { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'calculator', arguments: '{"a":1,"b":2,"operation":"add"}' } }] } }],
            usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15, completion_tokens_details: { reasoning_tokens: 2 } },
          })
        : json({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: '3' } }], usage: { total_tokens: 4 } });
    }) as typeof fetch;
    const conv = createOpenAI(fetcher).conversation('k', 'gpt-4.1-mini', 'sys', 'hi');
    const t1 = await conv.next({ tools: [{ name: 'calculator', description: 'd', parameters: { type: 'object', properties: {}, required: [], additionalProperties: false } }], maxTokens: 4000 });
    expect(t1.finish).toBe('tool_calls');
    expect(t1.toolCalls[0]!.name).toBe('calculator');
    expect(t1.usage).toEqual({ input: 10, output: 5, reasoning: 2, total: 15 });
    expect(bodies[0].max_completion_tokens).toBe(4000);
    conv.addToolResults([{ id: 'c1', content: '3' }]);
    const t2 = await conv.next({ tools: [], maxTokens: 4000 });
    expect(t2.text).toBe('3');
    expect(bodies[1].messages.at(-1)).toEqual({ role: 'tool', tool_call_id: 'c1', content: '3' });
    expect(bodies[1].tools).toBeUndefined();
  });

  it('Python: çalıştırma kanıtı yoksa hata, varsa çıktıyı çıkarır', async () => {
    await expect(
      createOpenAI((async () => json({ output: [{ type: 'message', content: [{ type: 'output_text', text: '4' }] }] })) as any).runPython!('k', 'print(4)'),
    ).rejects.toThrow(/çalıştırılmadı/);
    const r = await createOpenAI((async (_u: string, init: RequestInit) => {
      const b = JSON.parse(init.body as string);
      expect(b.tools[0].type).toBe('code_interpreter');
      expect(b.include).toContain('code_interpreter_call.outputs');
      return json({ output: [{ type: 'code_interpreter_call', code: 'print(4)', status: 'completed', outputs: [{ type: 'logs', logs: '4' }] }], usage: { total_tokens: 10 } });
    }) as any).runPython!('k', 'print(4)');
    expect(r.executions[0]!.output).toBe('4');
  });
});

describe('Anthropic adaptörü', () => {
  const msg = (content: unknown[], stop_reason: string, extra: object = {}) => ({
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content,
    stop_reason,
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    ...extra,
  });

  it('tool_use → normalize çağrı; tool_result’lar tek user mesajında döner; thinking blokları korunur', async () => {
    const bodies: any[] = [];
    const fetcher = (async (_u: any, init: RequestInit) => {
      bodies.push(JSON.parse(init.body as string));
      return bodies.length === 1
        ? json(msg([{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'tool_use', id: 'tu1', name: 'calculator', input: { a: 1, b: 2, operation: 'add' } }], 'tool_use'))
        : json(msg([{ type: 'text', text: '3', citations: null }], 'end_turn'));
    }) as typeof fetch;
    const conv = createAnthropic({ fetch: fetcher }).conversation('k', 'claude-opus-5-5', 'sys', 'hi');
    const t1 = await conv.next({ tools: [{ name: 'calculator', description: 'd', parameters: { type: 'object', properties: {}, required: [], additionalProperties: false } }], maxTokens: 16000 });
    expect(t1.finish).toBe('tool_calls');
    expect(JSON.parse(t1.toolCalls[0]!.arguments)).toEqual({ a: 1, b: 2, operation: 'add' });
    expect(bodies[0].tools[0].input_schema.additionalProperties).toBe(false);
    expect(bodies[0].system).toBe('sys');
    conv.addToolResults([{ id: 'tu1', content: '3' }]);
    const t2 = await conv.next({ tools: [], maxTokens: 16000 });
    expect(t2.text).toBe('3');
    expect(t2.finish).toBe('stop');
    expect(bodies[1].messages[1].content[0]).toEqual({ type: 'thinking', thinking: '', signature: 'sig' });
    expect(bodies[1].messages[2]).toEqual({ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'tu1', content: '3' }] });
  });

  it('refusal ve max_tokens doğru eşlenir', async () => {
    const mk = (stop: string, extra = {}) =>
      createAnthropic({ fetch: (async () => json(msg([], stop, extra))) as any }).conversation('k', 'm', 's', 'p').next({ tools: [], maxTokens: 10 });
    const r = await mk('refusal', { stop_details: { type: 'refusal', category: 'cyber', explanation: 'policy' } });
    expect(r.finish).toBe('refusal');
    expect(r.refusal).toBe('policy');
    expect((await mk('max_tokens')).finish).toBe('length');
  });

  it('Python: bash_code_execution sonucu kanıt olarak çıkarılır', async () => {
    const fetcher = (async (_u: any, init: RequestInit) => {
      const b = JSON.parse(init.body as string);
      expect(b.tools[0]).toEqual({ type: 'code_execution_20260521', name: 'code_execution' });
      return json(
        msg(
          [
            { type: 'server_tool_use', id: 's1', name: 'text_editor_code_execution', input: { command: 'create', path: 'a.py', file_text: 'print(4)' }, caller: { type: 'direct' } },
            { type: 'server_tool_use', id: 's2', name: 'bash_code_execution', input: { command: 'python3 a.py' }, caller: { type: 'direct' } },
            { type: 'bash_code_execution_tool_result', tool_use_id: 's2', content: { type: 'bash_code_execution_result', stdout: '4\n', stderr: '', return_code: 0, content: [] } },
            { type: 'text', text: 'Output: 4', citations: null },
          ],
          'end_turn',
        ),
      );
    }) as typeof fetch;
    const r = await createAnthropic({ fetch: fetcher }).runPython!('k', 'print(4)');
    expect(r.executions[0]!.code).toContain('python3 a.py');
    expect(r.executions[0]!.code).toContain('print(4)');
    expect(r.executions[0]!.output).toBe('4\n');
    await expect(
      createAnthropic({ fetch: (async () => json(msg([{ type: 'text', text: '4', citations: null }], 'end_turn'))) as any }).runPython!('k', 'x'),
    ).rejects.toThrow(/çalıştırılmadı/);
  });
});
