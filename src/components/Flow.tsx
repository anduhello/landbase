"use client";
import {
  ReactFlow,
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  addEdge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { labels } from "@/lib/workflow/nodes";
import { nanoid } from "nanoid";
export default function Flow({ s, act }: any) {
  const [nodes, setNodes, onNodesChange] = useNodesState<any>(s.a.graph.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<any>(s.a.graph.edges);
  return (
    <>
      <section>
        <div className="row">
          <h2>草稿 v{s.a.version}</h2>
          <button
            className="blue"
            onClick={() => act({ op: "graph", graph: { nodes, edges } })}
          >
            保存工作流
          </button>
        </div>
        <div className="row">
          {labels.map((label) => (
            <button
              key={label}
              onClick={() =>
                setNodes((ns) => [
                  ...ns,
                  {
                    id: nanoid(),
                    position: { x: 230, y: ns.length * 28 },
                    data: { label },
                  },
                ])
              }
            >
              + {label}
            </button>
          ))}
        </div>
        <div style={{ height: 460 }}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            fitView
            deleteKeyCode={["Backspace", "Delete"]}
            onConnect={(c) =>
              setEdges((es) =>
                addEdge(
                  {
                    ...c,
                    label:
                      nodes.find((n) => n.id === c.source)?.data.label ===
                      "条件分支"
                        ? es.some(
                            (e) => e.source === c.source && e.label === "命中",
                          )
                          ? "未命中"
                          : "命中"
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
        <small>
          拖动端点连线，选中后按 Delete
          删除。条件节点首条连线为命中，第二条为未命中。保存后在问答调试中试跑。
        </small>
      </section>
      <section>
        <h2>执行轨迹</h2>
        {s.traces.map((x: any) => (
          <details key={x.id}>
            <summary>
              v{x.version} · {new Date(x.created_at).toLocaleString()} ·{" "}
              {x.status}
            </summary>
            <pre>{JSON.stringify(JSON.parse(x.trace), null, 2)}</pre>
          </details>
        ))}
      </section>
    </>
  );
}
