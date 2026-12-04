import { useMemo } from 'react';
import { Background, BackgroundVariant, Controls, Handle, Position, ReactFlow, type Edge, type Node, type NodeProps } from '@xyflow/react';
import { Braces, User } from 'lucide-react';
import type { AgentConfig, ProviderId } from '@sandbox/core/shared';
import type { RunRecord } from '../../history';
import type { AgentStatus } from '../../runView';
import { useStore } from '../../store';
import { Chip, cx, fmt, ProviderMark } from '../../components/ui';

type AgentData = { kind: 'agent'; a: AgentConfig; role: string; status: AgentStatus; tokens: number };
type ToolData = { kind: 'tool'; label: string; count: number; active: boolean; executor?: ProviderId };
type UserData = { kind: 'user'; text: string };
type Data = AgentData | ToolData | UserData;

const TONE: Record<AgentStatus, { tone: 'neutral' | 'ok' | 'bad' | 'info' | 'accent'; label: string }> = {
  idle: { tone: 'neutral', label: 'Bekliyor' },
  thinking: { tone: 'accent', label: 'Çalışıyor' },
  tool: { tone: 'info', label: 'Araçta' },
  done: { tone: 'ok', label: 'Tamam' },
  error: { tone: 'bad', label: 'Hata' },
};

const handles = (
  <>
    <Handle type="target" position={Position.Top} className="!size-1.5 !min-h-0 !min-w-0 !border-0 !bg-line-strong" />
    <Handle type="source" position={Position.Bottom} className="!size-1.5 !min-h-0 !min-w-0 !border-0 !bg-line-strong" />
  </>
);

function AgentNode({ data }: NodeProps<Node<AgentData>>) {
  const s = useStore();
  const st = TONE[data.status];
  return (
    <div
      className={cx(
        'w-[210px] rounded-[14px] border bg-panel px-3 py-2.5 shadow-card transition-colors',
        data.status === 'thinking' || data.status === 'tool' ? 'border-accent' : data.status === 'error' ? 'border-bad' : 'border-line',
      )}
    >
      {handles}
      <div className="flex items-center gap-2">
        <ProviderMark provider={data.a.provider} size="sm" />
        <span className="truncate text-[12.5px] font-semibold">{data.a.name}</span>
        <span className="ml-auto text-[10.5px] text-fg-3">{data.role}</span>
      </div>
      <div className="mt-1 truncate text-[11.5px] text-fg-3">{s.modelInfo(data.a.model)?.label ?? data.a.model}</div>
      <div className="mt-2 flex items-center justify-between">
        <Chip tone={st.tone} dot live={data.status === 'thinking' || data.status === 'tool'} className="h-5 text-[11px]">
          {st.label}
        </Chip>
        {data.tokens > 0 && <span className="font-mono text-[10.5px] text-fg-3">{fmt.num(data.tokens)} tok</span>}
      </div>
    </div>
  );
}

function ToolNode({ data }: NodeProps<Node<ToolData>>) {
  return (
    <div className={cx('flex w-[150px] items-center gap-2 rounded-[12px] border bg-panel-2 px-2.5 py-2 shadow-card', data.active ? 'border-info' : 'border-line')}>
      {handles}
      <span className="grid size-6 place-items-center rounded-[8px] bg-info-soft text-info">
        <Braces size={12} />
      </span>
      <div className="min-w-0">
        <div className="truncate text-[12px] font-medium">{data.label}</div>
        <div className="text-[10.5px] text-fg-3">
          {data.count}× çağrı{data.executor ? ` · ${data.executor}` : ''}
        </div>
      </div>
    </div>
  );
}

function UserNode({ data }: NodeProps<Node<UserData>>) {
  return (
    <div className="flex w-[260px] items-center gap-2 rounded-full bg-inverse px-3 py-2 text-inverse-fg shadow-card">
      {handles}
      <User size={14} className="shrink-0" />
      <span className="truncate text-[12px]">{data.text || 'Görev'}</span>
    </div>
  );
}

const nodeTypes = { agent: AgentNode, tool: ToolNode, user: UserNode };
const TOOL_LABEL: Record<string, string> = { calculator: 'Hesap makinesi', web_search: 'Web Search', python: 'Python' };

export function FlowGraph({ run, status }: { run: RunRecord | null; status: Record<string, AgentStatus> }) {
  const s = useStore();
  const cfg = run?.config ?? { ...s.draft, orchestrator: s.draft.orchestrator, agents: s.draft.agents, verifier: (s.features.gate && s.draft.verifier) || undefined };
  const events = run?.events ?? [];

  const { nodes, edges } = useMemo(() => {
    const W = 230;
    const agents = cfg.agents;
    const total = agents.length * W;
    const nodes: Node<Data>[] = [];
    const edges: Edge[] = [];
    const tokens: Record<string, number> = {};
    const tools = new Map<string, ToolData & { agent: string }>();
    let lastTool: string | null = null;
    for (const e of events) {
      if (e.type === 'usage' && e.agent) tokens[e.agent] = (tokens[e.agent] ?? 0) + (e.input ?? 0) + (e.output ?? 0);
      if (e.type === 'tool' && e.agent && !e.tool.startsWith('delegate_') && e.tool !== 'hukum_ver' && e.tool !== 'herkese_gonder') {
        const id = e.agent + ':' + e.tool;
        const prev = tools.get(id);
        tools.set(id, { kind: 'tool', label: TOOL_LABEL[e.tool] ?? e.tool, count: (prev?.count ?? 0) + 1, active: false, agent: e.agent });
        lastTool = id;
      }
      if (e.type === 'result' && e.agent && !e.tool.startsWith('delegate_') && e.tool !== 'hukum_ver' && e.tool !== 'herkese_gonder') {
        const id = e.agent + ':' + e.tool;
        const tl = tools.get(id);
        if (tl) tl.executor = e.executor;
        if (lastTool === id) lastTool = null;
      }
    }
    if (lastTool && run?.status === 'running') tools.get(lastTool)!.active = true;

    const st = (name: string): AgentStatus => (run ? (status[name] ?? 'idle') : 'idle');
    const live = (name: string) => ['thinking', 'tool'].includes(st(name));
    nodes.push({ id: 'user', type: 'user', position: { x: total / 2 - 130, y: 0 }, data: { kind: 'user', text: run?.question ?? s.draft.question } });
    nodes.push({
      id: 'orch',
      type: 'agent',
      position: { x: total / 2 - 105, y: 90 },
      data: { kind: 'agent', a: cfg.orchestrator, role: 'Orchestrator', status: st(cfg.orchestrator.name), tokens: tokens[cfg.orchestrator.name] ?? 0 },
    });
    edges.push({ id: 'u-o', source: 'user', target: 'orch', animated: live(cfg.orchestrator.name) });

    agents.forEach((a, i) => {
      const x = i * W + 10;
      const id = 'a' + i;
      nodes.push({ id, type: 'agent', position: { x, y: 250 }, data: { kind: 'agent', a, role: 'Subagent', status: st(a.name), tokens: tokens[a.name] ?? 0 } });
      edges.push({
        id: 'o-' + id,
        source: 'orch',
        target: id,
        animated: live(a.name),
        style: live(a.name) ? { stroke: 'var(--accent)' } : undefined,
      });
      [...tools.values()]
        .filter((tl) => tl.agent === a.name)
        .forEach((tl, j) => {
          const tid = id + ':t' + j;
          nodes.push({ id: tid, type: 'tool', position: { x: x + 30, y: 400 + j * 70 }, data: tl });
          edges.push({ id: id + '-' + tid, source: id, target: tid, animated: tl.active, style: tl.active ? { stroke: 'var(--info)' } : undefined });
        });
    });
    // Orchestrator'ın kendi araçları
    [...tools.values()]
      .filter((tl) => tl.agent === cfg.orchestrator.name)
      .forEach((tl, j) => {
        const tid = 'orch:t' + j;
        // Uzmansız (tek agent) ekipte araçlar yöneticinin altında dikey dizilir; yoksa sağa doğru.
        const pos = agents.length ? { x: total / 2 + 130 + j * 160, y: 100 } : { x: total / 2 - 75, y: 240 + j * 70 };
        nodes.push({ id: tid, type: 'tool', position: pos, data: tl });
        edges.push({ id: 'o-' + tid, source: 'orch', target: tid, animated: tl.active });
      });
    // Kontrol kapısı: orchestrator'ın nihai cevabı kullanıcıya gitmeden kontrolcüden geçer.
    const v = cfg.verifier;
    if (v) {
      const vx = total / 2 - 105 - 270;
      const verdict = events.find((e) => e.type === 'verdict');
      const pass = verdict?.type === 'verdict' ? verdict.pass : undefined;
      const color = pass === true ? 'var(--ok)' : pass === false ? 'var(--bad)' : pass === null ? 'var(--warn)' : undefined;
      nodes.push({ id: 'verifier', type: 'agent', position: { x: vx, y: 90 }, data: { kind: 'agent', a: v, role: 'Kontrolcü', status: st(v.name), tokens: tokens[v.name] ?? 0 } });
      edges.push({ id: 'o-v', source: 'orch', target: 'verifier', label: 'nihai cevap', animated: live(v.name), style: live(v.name) ? { stroke: 'var(--accent)' } : undefined });
      edges.push({
        id: 'v-u',
        source: 'verifier',
        target: 'user',
        label: pass === undefined ? 'hüküm' : pass === true ? '✓ geçti' : pass === false ? '✗ geçmedi' : '? doğrulanamadı',
        style: color ? { stroke: color, strokeWidth: 2 } : { strokeDasharray: '4 4' },
        labelStyle: color ? { fill: color, fontWeight: 600 } : undefined,
      });
      [...tools.values()]
        .filter((tl) => tl.agent === v.name)
        .forEach((tl, j) => {
          const tid = 'verifier:t' + j;
          nodes.push({ id: tid, type: 'tool', position: { x: vx + 30, y: 230 + j * 70 }, data: tl });
          edges.push({ id: 'v-' + tid, source: 'verifier', target: tid, animated: tl.active, style: tl.active ? { stroke: 'var(--info)' } : undefined });
        });
    }
    return { nodes, edges };
  }, [cfg, events, status, run, s.draft.question]);

  return (
    <div className="min-h-0 flex-1">
      <ReactFlow
        key={(run?.id ?? 'draft') + ':' + cfg.agents.length + ':' + !!cfg.verifier}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
        nodesDraggable
        nodesConnectable={false}
        elementsSelectable={false}
        proOptions={{ hideAttribution: true }}
        minZoom={0.3}
      >
        <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="var(--border-strong)" />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
