"use client";
import {
  ReactFlow,
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  addEdge,
  Handle,
  Position,
  MarkerType,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { labels } from "@/lib/workflow/nodes";
import { nanoid } from "nanoid";
import { useState } from "react";
import {
  Play,
  GitBranch,
  Database,
  MessageCircle,
  UserRound,
  Globe,
  Flag,
  CirclePlay,
} from "lucide-react";
const icons = [
  CirclePlay,
  Database,
  GitBranch,
  MessageCircle,
  UserRound,
  Flag,
  Globe,
];
function Step({ data }: any) {
  const kind = data.label,
    Icon = icons[labels.indexOf(kind)];
  return (
    <div className="stepNode">
      {kind !== "开始" && <Handle type="target" position={Position.Top} />}
      <Icon />
      {kind}
      {kind === "条件分支" ? (
        <>
          <Handle
            type="source"
            position={Position.Bottom}
            id="hit"
            style={{ left: "24%", background: "#169453" }}
          />
          <Handle
            type="source"
            position={Position.Bottom}
            id="miss"
            style={{ left: "76%", background: "#dc7624" }}
          />
        </>
      ) : (
        kind !== "结束" && <Handle type="source" position={Position.Bottom} />
      )}
    </div>
  );
}
const nodeTypes = { step: Step };
export default function Flow({ s, act }: any) {
  const [nodes, setNodes, onNodesChange] = useNodesState<any>(
    s.a.graph.nodes.map((n: any) => ({
      ...n,
      selected: false,
      type: "step",
      draggable: true,
    })),
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState<any>(
    s.a.graph.edges.map((e: any) => ({
      ...e,
      selected: false,
      sourceHandle:
        e.label === "命中" ? "hit" : e.label === "未命中" ? "miss" : null,
    })),
  );
  const [trace, setTrace] = useState<any[]>([]),
    [focus, select] = useState(""),
    [running, busy] = useState(false);
  const [q, ask] = useState("HJ-600 处理能力是多少？");
  const graph = {
    nodes: nodes.map(({ id, position, data }) => ({ id, position, data })),
    edges: edges.map(({ id, source, sourceHandle, target, label }) => ({
      id,
      source,
      sourceHandle,
      target,
      label,
    })),
  };
  async function preview() {
    busy(true);
    setTrace([]);
    select("");
    const result = await act({ op: "preview", graph, q });
    busy(false);
    if (result) {
      setTrace(result.trace);
      select(
        result.trace.find((x: any) => x.kind === "条件分支")?.nodeId ||
          result.trace[0].nodeId,
      );
    }
  }
  return (
    <>
      <section>
        <div className="row">
          <h2>草稿 v{s.a.version}</h2>
          <button className="blue" onClick={() => act({ op: "graph", graph })}>
            保存工作流
          </button>
        </div>
        <div className="row toolbox">
          {labels.map((label, i) => {
            const Icon = icons[i];
            return (
              <button
                key={label}
                onClick={() =>
                  setNodes((ns) => [
                    ...ns,
                    {
                      id: nanoid(),
                      type: "step",
                      position: { x: 200, y: ns.length * 34 },
                      data: { label },
                    },
                  ])
                }
              >
                <Icon />
                {label} ＋
              </button>
            );
          })}
        </div>
        <div className="flowGrid">
          <div className="canvas">
            <ReactFlow
              nodeTypes={nodeTypes}
              nodesDraggable
              nodesConnectable
              nodes={nodes.map((n) => ({
                ...n,
                className:
                  n.id === focus
                    ? "focused"
                    : trace.some((t) => t.nodeId === n.id)
                      ? "visited"
                      : "",
              }))}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              fitView
              fitViewOptions={{ padding: 0.24, maxZoom: 1.12 }}
              defaultEdgeOptions={{
                markerEnd: { type: MarkerType.ArrowClosed },
                style: { stroke: "#8499bc", strokeWidth: 1.6 },
                labelStyle: { fontSize: 12 },
              }}
              deleteKeyCode={["Backspace", "Delete"]}
              onConnect={(c) =>
                setEdges((es) =>
                  addEdge(
                    {
                      ...c,
                      label:
                        c.sourceHandle === "hit"
                          ? "命中"
                          : c.sourceHandle === "miss"
                            ? "未命中"
                            : "",
                    },
                    es,
                  ),
                )
              }
            >
              <Background />
              <Controls />
            </ReactFlow>
          </div>
          <div className="tracePanel">
            <h3>运行预览</h3>
            <small>使用画布当前配置，试跑会计入用量。</small>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                preview();
              }}
            >
              <input
                aria-label="试跑问题"
                required
                maxLength={500}
                value={q}
                onChange={(e) => ask(e.target.value)}
              />
              <button className="blue" disabled={running}>
                <Play />
                {running ? "执行中…" : "运行"}
              </button>
            </form>
            {trace.map((t) => (
              <details
                key={t.nodeId}
                open={focus === t.nodeId}
                onToggle={(e) => {
                  if (e.currentTarget.open) select(t.nodeId);
                }}
              >
                <summary>
                  {t.kind} {t.kind === "条件分支" ? "· " + t.output : ""}　
                  {t.ms} ms
                </summary>
                <small>输入</small>
                <pre>
                  {typeof t.input === "string"
                    ? t.input
                    : JSON.stringify(t.input, null, 2)}
                </pre>
                <small>输出 · {t.tokens} Tokens</small>
                <pre>
                  {Array.isArray(t.output) ? t.output.join("\n") : t.output}
                </pre>
              </details>
            ))}
          </div>
        </div>
        <small>
          拖动节点调整位置，从下方端点连到目标顶部。绿色为命中，橙色为未命中。选中节点或连线后按
          Delete 删除。
        </small>
      </section>
      <section>
        <h2>执行轨迹</h2>
        {s.traces.map((x: any) => (
          <details key={x.id}>
            <summary>
              {x.version ? "v" + x.version : "试跑"} ·{" "}
              {new Date(x.created_at).toLocaleString()} · {x.status}
            </summary>
            <pre>{JSON.stringify(JSON.parse(x.trace), null, 2)}</pre>
          </details>
        ))}
      </section>
    </>
  );
}
