export const labels = [
  "开始",
  "知识检索",
  "条件分支",
  "LLM",
  "人工转接",
  "结束",
  "HTTP",
];
export const initial = {
  nodes: labels
    .slice(0, 6)
    .map((label, i) => ({
      id: String(i),
      position: {
        x: i === 3 ? -110 : i === 4 ? 110 : 0,
        y: [0, 85, 170, 270, 270, 370][i],
      },
      data: { label },
    })),
  edges: ["01", "12", "23", "24", "35", "45"].map((id) => ({
    id,
    source: id[0],
    target: id[1],
    label: id === "23" ? "命中" : id === "24" ? "未命中" : "",
  })),
};
export const transfer =
  "资料未收录，请转人工客服。请留下姓名、邮箱、国家和需求型号。";
