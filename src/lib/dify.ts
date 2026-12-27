import { parse } from "yaml";
import { initial } from "./workflow/nodes";

// 与 db.check 相同的错误约定，但不触发数据库初始化，解析器保持纯函数。
function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new Error("提示：" + msg);
}

// Dify DSL 导入器：把 Dify 导出的应用 DSL（YAML）映射为 Landbase 应用配置。
// DSL 结构依据 Dify 官方文档与导出样例：
// - workflow / advanced-chat：顶层 app + workflow.graph.nodes/edges，
//   节点在 data.type，提示词在 llm 节点 prompt_template，
//   知识检索在 knowledge-retrieval 节点（dataset_ids / retrieval_mode /
//   multiple_retrieval_config.top_k、score_threshold、reranking_enable）。
// - chat / agent-chat / completion：顶层 model_config
//   （pre_prompt / model / dataset_configs / user_input_form / agent_mode）。
// DSL 只含知识库 dataset id 引用，不含文档内容，文档必须另行迁移。

export const MAX_DSL_BYTES = 1_000_000;
const MAX_NODES = 200;
const MAX_DEPTH = 40;
const MAX_VALUES = 20_000;

export type Unsupported = { title: string; type: string; reason: string };
export type ImportReport = {
  mapped: string[];
  unsupported: Unsupported[];
  notes: string[];
  nextSteps: string[];
};
export type DifyImport = {
  name: string;
  description: string;
  icon: string;
  mode: string;
  version: string;
  prompt: string;
  graph: typeof initial;
  hasRetrieval: boolean;
  datasetCount: number;
  model: { provider: string; name: string };
  modelParams: Record<string, number>;
  retrieval: {
    topK: number;
    scoreThreshold: number | null;
    reranking: boolean;
    mode: string;
  } | null;
  answerPrefix: string;
  answerSuffix: string;
  openingStatement: string;
  suggestedQuestions: string[];
  startVariables: { variable: string; label: string; type: string }[];
  report: ImportReport;
};

const obj = (v: any): Record<string, any> =>
  v && typeof v === "object" && !Array.isArray(v) ? v : {};
const arr = (v: any): any[] => (Array.isArray(v) ? v : []);
const str = (v: any) => (typeof v === "string" ? v : "");
const num = (v: any) =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

// 深度与总量上限，防止锚点展开类 YAML 炸弹；共享引用只计一次。
function guard(value: any) {
  const seen = new WeakSet<object>();
  let count = 0;
  const walk = (v: any, depth: number) => {
    check(depth <= MAX_DEPTH, "DSL 嵌套过深，已拒绝导入");
    if (!v || typeof v !== "object") return;
    if (seen.has(v)) return;
    seen.add(v);
    count += Array.isArray(v) ? v.length : Object.keys(v).length;
    check(count <= MAX_VALUES, "DSL 内容过大，已拒绝导入");
    for (const child of Object.values(v)) walk(child, depth + 1);
  };
  walk(value, 0);
}

// 只统计疑似密钥字段，不读取、不保存其值。
function countSecrets(value: any): number {
  const seen = new WeakSet<object>();
  let found = 0;
  const walk = (v: any) => {
    if (!v || typeof v !== "object" || seen.has(v)) return;
    seen.add(v);
    for (const [key, child] of Object.entries(v)) {
      if (
        /^(api_key|credential_id|secret|password|access_token)$/i.test(key) &&
        typeof child === "string" &&
        child.trim()
      )
        found++;
      else walk(child);
    }
  };
  walk(value);
  return found;
}

const unsupportedReasons: Record<string, string> = {
  code: "Landbase 不执行任意代码，代码逻辑未迁移",
  "if-else": "Landbase 只有「检索命中 / 未命中」分支，自定义条件未迁移",
  tool: "Landbase 无插件工具生态，工具调用未迁移",
  agent: "Landbase 无 Agent 自主调用，Agent 策略与工具未迁移",
  iteration: "Landbase 不支持迭代子流程，循环逻辑未迁移",
  loop: "Landbase 不支持循环子流程，循环逻辑未迁移",
  "template-transform": "Jinja2 模板变换未迁移",
  "variable-aggregator": "变量聚合未迁移",
  "variable-assigner": "变量聚合未迁移",
  assigner: "会话变量赋值未迁移",
  "question-classifier": "问题分类路由未迁移",
  "parameter-extractor": "参数抽取未迁移",
  "document-extractor": "文件文本抽取未迁移（文档请在知识库页上传）",
  "list-operator": "列表过滤 / 排序未迁移",
  "human-input": "人工输入表单未迁移",
  "knowledge-index": "知识库索引流水线未迁移",
  datasource: "外部数据源未迁移",
  "trigger-webhook": "Webhook 触发器未迁移",
  "trigger-schedule": "定时触发器未迁移",
  "trigger-plugin": "插件触发器未迁移",
};

export function parseDifyDsl(text: string): DifyImport {
  check(typeof text === "string" && text.trim(), "请上传或粘贴 Dify DSL 内容");
  check(
    new TextEncoder().encode(text).length <= MAX_DSL_BYTES,
    "DSL 文件超过 1 MB，已拒绝导入",
  );
  let root: any;
  try {
    root = parse(text, { maxAliasCount: 50, uniqueKeys: true });
  } catch {
    check(false, "DSL 不是合法的 YAML，请确认导出的是 Dify 应用 DSL 文件");
  }
  guard(root);
  const doc = obj(root);
  const app = obj(doc.app);
  check(
    app.name && app.mode,
    "这不是 Dify 应用 DSL：缺少 app.name 或 app.mode，请在 Dify 应用菜单中导出 DSL",
  );
  if (doc.kind && doc.kind !== "app")
    check(
      false,
      "只支持导入 Dify 应用 DSL（kind: app），片段或知识流水线不能导入",
    );
  const mode = str(app.mode);
  check(
    ["advanced-chat", "workflow", "chat", "agent-chat", "completion"].includes(
      mode,
    ),
    `暂不支持导入 mode 为 ${mode} 的 Dify 应用，请用 Chatflow / Workflow / Chatbot 导出 DSL`,
  );
  const version = str(doc.version) || "未知";
  const [major, minor] = version.split(".").map((x) => parseInt(x, 10));
  check(
    Number.isNaN(major) || major === 0,
    `DSL 版本 ${version} 不受支持，请用当前 Dify 重新导出`,
  );

  const report: ImportReport = {
    mapped: [],
    unsupported: [],
    notes: [],
    nextSteps: [],
  };
  if (minor > 7)
    report.notes.push(
      `DSL 版本 ${version} 较新，未识别的新字段会被忽略，导入后请核对配置`,
    );
  const secrets = countSecrets(doc);
  if (secrets)
    report.notes.push(
      `DSL 中有 ${secrets} 处疑似密钥字段，已全部丢弃、未保存；模型密钥请在「模型接入」页重新填写`,
    );

  const name = str(app.name).trim().slice(0, 100) || "Dify 导入应用";
  const description = str(app.description).trim().slice(0, 500);
  const icon = str(app.icon).slice(0, 16);
  report.mapped.push(
    `应用「${name}」${icon ? "（图标 " + icon + "）" : ""}，模式 ${mode}，DSL 版本 ${version}`,
  );
  if (description) report.mapped.push("应用描述已保存");

  const dependencies = arr(doc.dependencies)
    .map((d) => str(obj(obj(d).value).marketplace_plugin_unique_identifier))
    .filter(Boolean);
  if (dependencies.length)
    report.notes.push(
      `DSL 依赖 ${dependencies.length} 个 Dify 插件（${dependencies.join("、")}），Landbase 不安装插件，相关能力未迁移`,
    );

  // ---- 收集原始材料（两种 DSL 形态归一） ----
  let promptParts: string[] = [];
  let modelRaw: Record<string, any> = {};
  let retrievalRaw: Record<string, any> | null = null;
  let datasetCount = 0;
  let answerTemplate = "";
  let openingStatement = "";
  let suggestedQuestions: string[] = [];
  let startVariables: DifyImport["startVariables"] = [];
  let hasHttp = false;
  const variableOwners = new Map<string, string>(); // nodeId -> type

  const readRetrieval = (
    config: Record<string, any>,
    ids: any[],
    retrievalMode: string,
  ) => {
    datasetCount = ids.length;
    const topK = Math.min(10, Math.max(1, Math.round(num(config.top_k) ?? 4)));
    const threshold = num(config.score_threshold);
    retrievalRaw = {
      topK,
      scoreThreshold:
        threshold !== null && threshold > 0 && threshold <= 1
          ? threshold
          : null,
      reranking: !!config.reranking_enable,
      mode: retrievalMode || "multiple",
    };
    report.mapped.push(
      `知识检索：top_k=${topK}` +
        (retrievalRaw.scoreThreshold !== null
          ? `，score_threshold=${retrievalRaw.scoreThreshold}`
          : "，未设分数阈值") +
        `，检索模式 ${retrievalRaw.mode}`,
    );
    if (retrievalRaw.reranking)
      report.notes.push(
        "Dify 的 reranking 模型未迁移，Landbase 用 FTS5 + 向量混合排序替代",
      );
    if (retrievalRaw.mode === "single")
      report.notes.push(
        "Dify single 模式由模型挑选知识库，Landbase 固定检索绑定的单个知识库",
      );
    if (datasetCount > 1)
      report.notes.push(
        `DSL 引用了 ${datasetCount} 个 Dify 知识库，Landbase 应用绑定单个知识库：请把各库文档上传到同一个库，或只保留主库`,
      );
    if (retrievalRaw.scoreThreshold !== null)
      report.notes.push(
        "score_threshold 按向量相似度过滤，仅在接入向量服务（EMBED_API_KEY）后生效；本地哈希向量模式下不拦截",
      );
  };

  if (mode === "advanced-chat" || mode === "workflow") {
    const workflow = obj(doc.workflow);
    const graph = obj(workflow.graph);
    const nodes = arr(graph.nodes);
    check(
      nodes.length > 0,
      "DSL 缺少 workflow.graph.nodes，请确认导出的是 Chatflow / Workflow 应用",
    );
    check(
      nodes.length <= MAX_NODES,
      `DSL 节点超过 ${MAX_NODES} 个，已拒绝导入`,
    );
    const features = obj(workflow.features);
    openingStatement = str(features.opening_statement);
    suggestedQuestions = arr(features.suggested_questions)
      .map(str)
      .filter(Boolean)
      .slice(0, 10);
    const envVars = arr(workflow.environment_variables);
    const secretEnv = envVars.filter(
      (v) => obj(v).value_type === "secret" && str(obj(v).value).trim(),
    ).length;
    if (envVars.length)
      report.notes.push(
        `环境变量 ${envVars
          .map((v) => str(obj(v).name))
          .filter(Boolean)
          .join("、")} 未迁移` +
          (secretEnv ? `，其中 ${secretEnv} 个密钥值已丢弃、未保存` : ""),
      );
    const convVars = arr(workflow.conversation_variables)
      .map((v) => str(obj(v).name))
      .filter(Boolean);
    if (convVars.length)
      report.notes.push(
        `会话变量 ${convVars.join("、")} 未迁移，Landbase 不保存跨轮变量`,
      );

    let llmSeen = false;
    let retrievalSeen = false;
    for (const node of nodes) {
      const data = obj(obj(node).data);
      const type = str(data.type);
      const title = str(data.title) || type || "未命名节点";
      variableOwners.set(String(obj(node).id), type);
      if (!type || obj(node).type === "custom-note") continue;
      if (type === "start") {
        startVariables = arr(data.variables)
          .map((v) => ({
            variable: str(obj(v).variable),
            label: str(obj(v).label) || str(obj(v).variable),
            type: str(obj(v).type) || "text-input",
          }))
          .filter((v) => v.variable);
        report.mapped.push(
          startVariables.length
            ? `开始节点：${startVariables.length} 个输入变量已记录（${startVariables.map((v) => v.label).join("、")}），Landbase 问答只接收问题文本，变量需改写进提示词`
            : "开始节点",
        );
      } else if (type === "knowledge-retrieval") {
        if (retrievalSeen) {
          report.unsupported.push({
            title,
            type,
            reason: "Landbase 只保留第一个知识检索节点，此节点未导入",
          });
          continue;
        }
        retrievalSeen = true;
        const selector = arr(data.query_variable_selector).map(String);
        if (
          selector.length &&
          !["sys.query"].includes(selector.join(".")) &&
          selector[1] !== "query"
        )
          report.notes.push(
            `知识检索的查询变量 ${selector.join(".")} 未迁移，Landbase 固定用用户问题检索`,
          );
        if (
          data.metadata_filtering_mode &&
          data.metadata_filtering_mode !== "disabled"
        )
          report.notes.push("知识检索的元数据过滤未迁移");
        const multiple = obj(data.multiple_retrieval_config);
        readRetrieval(
          Object.keys(multiple).length ? multiple : obj(data),
          arr(data.dataset_ids),
          str(data.retrieval_mode),
        );
      } else if (type === "llm") {
        if (llmSeen) {
          report.unsupported.push({
            title,
            type,
            reason: "Landbase 应用只有一个 LLM 节点，此节点未导入",
          });
          continue;
        }
        llmSeen = true;
        modelRaw = obj(data.model);
        const templates = Array.isArray(data.prompt_template)
          ? data.prompt_template
          : [data.prompt_template];
        promptParts = templates
          .map((p) => str(obj(p).text))
          .filter((t) => t.trim());
        if (obj(data.vision).enabled)
          report.notes.push("LLM 节点的视觉输入未迁移");
        if (obj(obj(data.memory).window).enabled)
          report.notes.push(
            "LLM 节点的会话记忆窗口未迁移，Landbase 每轮独立检索作答",
          );
        if (data.structured_output_enabled)
          report.notes.push("LLM 节点的结构化输出未迁移");
        report.mapped.push(`LLM 节点「${title}」的提示词`);
      } else if (type === "answer") {
        answerTemplate = str(data.answer);
        report.mapped.push(`回复节点「${title}」的输出模板`);
      } else if (type === "end") {
        const outputs = arr(data.outputs)
          .map((o) => str(obj(o).variable))
          .filter(Boolean);
        report.mapped.push(
          `结束节点${outputs.length ? "（输出 " + outputs.join("、") + " 改为问答回复）" : ""}`,
        );
      } else if (type === "http-request") {
        hasHttp = true;
        report.notes.push(
          `HTTP 节点「${title}」已降级为 Landbase HTTP 节点：原 URL、请求头与请求体未迁移，管理员需配置 WORKFLOW_HTTP_URL（接收 question 的单个 POST 目标）`,
        );
      } else {
        report.unsupported.push({
          title,
          type,
          reason:
            unsupportedReasons[type] || "Landbase 没有对应的节点能力，未迁移",
        });
      }
    }
    check(llmSeen, "DSL 中没有 LLM 节点，无法映射为 Landbase 问答应用");
  } else {
    // chat / agent-chat / completion：model_config 形态
    const config = obj(doc.model_config);
    check(
      Object.keys(config).length > 0,
      "DSL 缺少 model_config，请确认导出的是 Chatbot / Agent / 文本生成应用",
    );
    modelRaw = obj(config.model);
    const chatPrompt = arr(obj(config.chat_prompt_config).prompt)
      .map((p) => str(obj(p).text))
      .filter((t) => t.trim());
    promptParts = chatPrompt.length
      ? chatPrompt
      : [str(config.pre_prompt)].filter((t) => t.trim());
    openingStatement = str(config.opening_statement);
    suggestedQuestions = arr(config.suggested_questions)
      .map(str)
      .filter(Boolean)
      .slice(0, 10);
    startVariables = arr(config.user_input_form)
      .flatMap((item) => Object.values(obj(item)))
      .map((v) => ({
        variable: str(obj(v).variable),
        label: str(obj(v).label) || str(obj(v).variable),
        type: str(obj(v).type) || "text-input",
      }))
      .filter((v) => v.variable);
    const datasets = obj(config.dataset_configs);
    const ids = arr(obj(datasets.datasets).datasets)
      .map((d) => obj(obj(d).dataset))
      .filter((d) => d.id && d.enabled !== false)
      .map((d) => d.id);
    if (ids.length || datasets.retrieval_model)
      readRetrieval(datasets, ids, str(datasets.retrieval_model));
    const tools = arr(obj(config.agent_mode).tools).filter(
      (t) => obj(t).enabled !== false,
    );
    for (const tool of tools)
      report.unsupported.push({
        title: str(obj(tool).tool_label) || str(obj(tool).tool_name) || "工具",
        type: "tool",
        reason: unsupportedReasons.tool,
      });
    if (mode === "completion")
      report.notes.push("文本生成应用已导入为问答应用，输入变量改为问题文本");
    report.mapped.push("model_config 中的提示词与模型配置");
  }

  // ---- 模型参数 ----
  const model = {
    provider: str(modelRaw.provider),
    name: str(modelRaw.name),
  };
  const params = obj(modelRaw.completion_params);
  const modelParams: Record<string, number> = {};
  const droppedParams: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    const n = num(value);
    if (key === "temperature" && n !== null && n >= 0 && n <= 2)
      modelParams.temperature = n;
    else if (key === "top_p" && n !== null && n > 0 && n <= 1)
      modelParams.top_p = n;
    else if (key === "max_tokens" && n !== null && n >= 1)
      modelParams.max_tokens = Math.min(8000, Math.round(n));
    else if (
      value !== null &&
      value !== "" &&
      !(Array.isArray(value) && !value.length)
    )
      droppedParams.push(key);
  }
  if (model.name)
    report.mapped.push(
      `模型 ${model.provider ? model.provider + " / " : ""}${model.name}` +
        (Object.keys(modelParams).length
          ? `，参数 ${Object.entries(modelParams)
              .map(([k, v]) => k + "=" + v)
              .join("、")} 已保存并在调用时生效`
          : ""),
    );
  if (droppedParams.length)
    report.notes.push(`模型参数 ${droppedParams.join("、")} 未迁移`);

  // ---- 提示词变量转换 ----
  const startLabels = new Map(startVariables.map((v) => [v.variable, v.label]));
  const unmigratedVars = new Set<string>();
  const convert = (text: string, keepLlmText = false) =>
    text.replace(/\{\{#([\w.-]+)#\}\}/g, (whole, ref: string) => {
      if (ref === "context") return "{context}";
      if (ref === "sys.query") return "{question}";
      const [owner, field] = ref.split(/\.(.+)/);
      const ownerType = variableOwners.get(owner);
      if (keepLlmText && ownerType === "llm" && field === "text") return whole;
      if (ownerType === "knowledge-retrieval" && field === "result")
        return "{context}";
      if (ownerType === "start" && field && startLabels.has(field))
        return `【请填写：${startLabels.get(field)}】`;
      if (field === "query" || field === "question") return "{question}";
      unmigratedVars.add(ref);
      return `【未迁移变量：${ref}】`;
    });
  let prompt = promptParts
    .map((t) => convert(t))
    .join("\n\n")
    .trim();
  check(prompt, "DSL 中没有可导入的提示词");
  if (!prompt.includes("{context}")) {
    prompt += "\n\n资料：\n{context}";
    report.notes.push(
      "原提示词没有引用检索资料，已在末尾补上「资料：{context}」",
    );
  }
  if (!prompt.includes("{question}")) {
    prompt += "\n\n问题：{question}";
    report.notes.push(
      "原提示词没有引用用户问题，已在末尾补上「问题：{question}」",
    );
  }
  if (unmigratedVars.size)
    report.notes.push(
      `提示词中的变量 ${[...unmigratedVars].join("、")} 无对应数据，已替换为【未迁移变量】占位，请改写提示词`,
    );
  if (/\{\{[^}]*\}\}/.test(prompt.replace(/\{(context|question)\}/g, "")))
    report.notes.push(
      "提示词中仍有 {{ }} 模板语法，Landbase 不会渲染，请改写为普通文本",
    );

  // ---- 回复模板前后缀 ----
  let answerPrefix = "";
  let answerSuffix = "";
  if (answerTemplate) {
    const converted = convert(answerTemplate, true);
    const match = converted.match(
      /^([\s\S]*?)\{\{#[\w.-]+\.text#\}\}([\s\S]*)$/,
    );
    if (match && !/\{\{#/.test(match[1] + match[2])) {
      answerPrefix = match[1].slice(0, 500);
      answerSuffix = match[2].slice(0, 500);
      if (answerPrefix || answerSuffix)
        report.mapped.push("回复模板的固定前后缀会在每次回答时自动加上");
    } else if (converted.trim() !== "{question}") {
      report.notes.push(
        "回复模板含 Landbase 无法渲染的变量，模板本身未迁移，回答直接使用 LLM 输出",
      );
    }
  }

  if (openingStatement || suggestedQuestions.length)
    report.notes.push(
      "开场白与推荐问题已记录在应用信息中，Landbase 问答页暂不展示",
    );

  // ---- Landbase 工作流图（固定 RAG 骨架，与引擎约束对齐） ----
  const node = (id: string, label: string, x: number, y: number) => ({
    id,
    position: { x, y },
    data: { label },
  });
  const edge = (source: string, target: string, label = "") => ({
    id: source + target,
    source,
    target,
    label,
  });
  const hasRetrieval = !!retrievalRaw;
  let graph: typeof initial;
  if (hasRetrieval && hasHttp) {
    graph = {
      nodes: [
        node("0", "开始", 0, 0),
        node("1", "知识检索", 0, 85),
        node("2", "条件分支", 0, 170),
        node("3", "HTTP", -110, 270),
        node("4", "LLM", -110, 360),
        node("5", "人工转接", 110, 270),
        node("6", "结束", 0, 460),
      ],
      edges: [
        edge("0", "1"),
        edge("1", "2"),
        edge("2", "3", "命中"),
        edge("2", "5", "未命中"),
        edge("3", "4"),
        edge("4", "6"),
        edge("5", "6"),
      ],
    } as typeof initial;
  } else if (hasRetrieval) {
    graph = structuredClone(initial);
  } else if (hasHttp) {
    graph = {
      nodes: [
        node("0", "开始", 0, 0),
        node("1", "HTTP", 0, 100),
        node("2", "LLM", 0, 200),
        node("3", "结束", 0, 300),
      ],
      edges: [edge("0", "1"), edge("1", "2"), edge("2", "3")],
    } as typeof initial;
    report.notes.push(
      "原应用没有知识检索，导入后 LLM 直接作答（无资料引用）；绑定知识库并在工作流中加入知识检索节点后可启用引用与转人工",
    );
  } else {
    graph = {
      nodes: [
        node("0", "开始", 0, 0),
        node("1", "LLM", 0, 100),
        node("2", "结束", 0, 200),
      ],
      edges: [edge("0", "1"), edge("1", "2")],
    } as typeof initial;
    report.notes.push(
      "原应用没有知识检索，导入后 LLM 直接作答（无资料引用）；绑定知识库并在工作流中加入知识检索节点后可启用引用与转人工",
    );
  }
  if (report.unsupported.length)
    report.notes.push(
      "含未迁移节点的流程已按 Landbase 固定骨架导入（开始 → 知识检索 → 命中/未命中 → LLM/人工转接 → 结束），原分支逻辑请人工核对",
    );

  report.nextSteps.push(
    hasRetrieval
      ? "DSL 不含知识库文档：到知识库页上传原 Dify 知识库的文档（或绑定已有知识库），分块重建后才能检索"
      : "如需资料引用，到知识库页上传文档并绑定知识库",
    model.name
      ? `在「模型接入」页配置 ${model.name} 的服务与密钥，再到问答设置选择该模型（导入时默认本地摘录）`
      : "在「模型接入」页配置模型服务与密钥，再到问答设置选择模型",
    "在问答调试中试跑几个原应用的问题，核对提示词占位与转人工规则",
    "导入评测题集跑批，确认通过率后再发布交付",
  );

  return {
    name,
    description,
    icon,
    mode,
    version,
    prompt,
    graph,
    hasRetrieval,
    datasetCount,
    model,
    modelParams,
    retrieval: retrievalRaw,
    answerPrefix,
    answerSuffix,
    openingStatement,
    suggestedQuestions,
    startVariables,
    report,
  };
}
