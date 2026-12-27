<p align="center">
  <img src="assets/banner.svg" alt="Landbase AI 应用交付台" width="100%">
</p>

<p align="center">
  <strong>Dify 验证，Landbase 交付。</strong><br>
  给实施人员使用的单机 AI 应用工作台：一个外贸询盘示例贯穿调研、入库、调试、评测、发布与留资，把 AI 应用从「演示能跑」做到「验收有据」。
</p>

<p align="center">
  <a href="#快速开始">快速开始</a> ·
  <a href="#五分钟验收">五分钟验收</a> ·
  <a href="#功能一览">功能一览</a> ·
  <a href="#技术栈">技术栈</a> ·
  <a href="docs/V3.md">操作与验收记录</a> ·
  <a href="docs/ARCHITECTURE.md">设计与接口</a>
</p>

> 示例企业和产品均为虚构。界面与代码可离线演示，接入兼容模型后可使用真实向量和流式生成。

## 动画演示

<p align="center">
  <img src="assets/demo.svg" alt="Landbase 交付流程动画：调研、入库、调试、评测、发布，问答带引用、资料外转人工" width="100%">
</p>

问答带引用溯源，资料外问题不硬答、直接转人工——这是交付时最容易被客户追问的两件事，Landbase 把它们做成默认行为。

## 为什么做 Landbase

先用 Dify 搭重工设备 RAG 客服验证需求，评测中发现三个交付痛点：**型号串扰**（HJ-600 的参数答成 HJ-750 的）、**引用溯源**（答案出自哪份资料说不清）、**验收无标准**（好不好全凭感觉）。于是独立开发 Landbase 做交付：型号过滤、逐题证据、评测报告，逐个对着痛点做。

<p align="center">
  <img src="assets/pipeline.svg" alt="Dify 验证 → 导入 DSL → Landbase 交付验收" width="100%">
</p>

> **Dify DSL 导入**（导出 DSL 直接迁入 Landbase，含未迁移节点报告）已在 [PR #1](https://github.com/anduhello/landbase/pull/1) 实现，待合并；合并前 main 分支暂无此入口。知识库文档不随 DSL 迁移，需另行上传或绑定已有库，导入报告会明示。

## 功能一览

<p align="center">
  <img src="assets/features.svg" alt="Landbase 功能卡片：知识库与检索、可视化工作流、评测与逐题证据、发布与留资、模型接入与成本、Dify DSL 导入" width="100%">
</p>

| 环节 | 做什么 | 交付价值 |
| --- | --- | --- |
| 需求调研 | 填写业务范围，选已有库或新建空库 | 范围先定清，后面不扯皮 |
| 知识入库 | 上传 TXT/MD 或经 Python 解析 PDF/DOCX，分块可展开核对、可禁用 | 资料可查，禁用重跑看影响 |
| 检索 | FTS5 全文 + 向量混合排序，精确型号加权、型号不符过滤 | 防参数串扰 |
| 问答调试 | 带引用作答，资料外问题转人工 | 不硬答，答案可溯源 |
| 工作流 | 画布拖拽节点，命中 / 未命中双分支，轨迹逐步可查 | 流程透明，问题定位快 |
| 评测 | 题集跑批、要点判定、失败题追查来源与轨迹 | 验收有标准、有证据 |
| 发布交付 | 版本快照分享链接（可撤销）、询盘留资、交付报告导出 | 客户照单核对 |
| 模型接入 | 主备模型、密钥服务端加密、调用逐笔落账估费 | 成本心里有数 |

<p align="center">
  <img src="docs/dashboard-v3.png" alt="Landbase 实施工作台" width="100%">
</p>

<sub>实施工作台实拍。图中 95% 来自故意禁用 HJ-600 资料的负向测试；首次导入只显示一个评测点。点击进度节点可继续实施，点击「查看报告」可追查失败题。更多：[手机实拍](docs/mobile-v3.png) · [录屏](docs/demo-v2.mp4) · [交付报告样例](docs/sample-report.pdf)</sub>

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | Next.js 16（App Router）· React 19 · TypeScript · Tailwind CSS 4 · React Flow（工作流画布） |
| 服务端 | Next.js Route Handler · SSE 流式输出 · Zod 校验 |
| 数据 | SQLite（node:sqlite）· Drizzle ORM · FTS5 全文索引 · 向量混合检索（自研实现） |
| 文档解析 | Python 解析服务（文字型 PDF / DOCX，可选） |
| 模型 | OpenAI 兼容协议，主备切换；无模型时本地摘录模式可离线演示 |
| 测试 | node:test 单元/集成测试 · Playwright 端到端 · ESLint |

检索、模型适配、流程执行和评测均为本项目实现，未引入 LangChain 或 MaxKB 源码；产品结构参考 Dify 和 FastGPT。

## 快速开始

使用 Node 24、pnpm 11、Git。推荐与本次测试相同的 Node 24.14.0，内置 SQLite 仍会提示实验性。先进入包含本文件和 package.json 的 landbase 目录。

```powershell
pnpm install --frozen-lockfile
if (!(Test-Path .env.local)) { Copy-Item config.example .env.local }
pnpm migrate
pnpm dev
```

访问 [本地工作台](http://localhost:3000)。点击「没有账号？创建账号」，填写测试邮箱和 8 位以上密码。没有预置密码。首次请求也会自动迁移。生产运行用 `pnpm build` 和 `pnpm start`。迁移工具读取 Drizzle 生成的 SQL，避免另装原生 SQLite 驱动。变更 schema 后执行 `pnpm drizzle-kit generate`，审核 SQL 后执行 `pnpm migrate`。

## 五分钟验收

1. 工作台选择「导入示例」，自动建立华工重机应用并评测。每次建立独立应用和库。只入库 fixtures 的合并版 v2，套用文件 05，解析文件 04。查看 20 道题。点开任意题，检查要点、来源、回答、转人工和执行轨迹。
2. 进入知识库，展开文档，核对 9 个分块。检索 `HJ-600 处理能力`，首项应含 90-180 吨/小时。型号不符的项显示过滤。禁用 HJ-600 后重跑评测，对比上次报告，再启用该块。修改块长或实体前缀时「保存并重建」会重置禁用状态。
3. 问答调试中问 `HJ-750 功率` 和 `你们董事长是谁？`。前者应引用 110kW，后者转人工。工作流中可拖动、增删节点，保存后回问答调试试跑，返回工作流展开轨迹。
4. 在画布内运行命中、未命中两个分支，按需保存。完成本轮调整后重新跑批。发布新版本，在无痕窗口打开链接。触发转人工，使用虚构资料提交询盘。刷新所有者的发布页查看。撤销后原链接失效。历史询盘仍保留。交付报告使用独立链接，可导出 Markdown 或通过浏览器打印为 PDF。
5. 创建自有应用时走「需求调研」，填写业务范围，选已有库或新建空库。上传 UTF-8 TXT/MD，或启用解析服务。分文件 01/02/03 用独立库验证来源，勿和 v2 混入同一库。题集支持原始 04 格式或自定义 JSON。导入后先核对数量，再运行评测。

```json
[
  {"question":"HJ-600处理能力多少？","expected":"90-180|吨","category":"参数"},
  {"question":"明年会涨价吗？","expected":"","category":"资料外","handoff":true}
]
```

竖线表示所有要点都要出现。编号 Markdown 的答案按原题序号映射，其他题目请用 JSON。最多 100 题，按顺序执行。已有模型费用会随跑批累计。

## 连接模型

默认 local 取第一条合格原文并加引用，只支持词面匹配和少量中英文术语映射。它会返回整段中文，英文答复、概括和多轮追问不能按此验收。环境变量修改后重启。

| 配置 | 用途 |
| --- | --- |
| LLM_BASE_URL、LLM_API_KEY、LLM_MODEL | 在问答设置选「环境变量」。地址含服务所需的版本路径，不含 chat/completions |
| EMBED_BASE_URL、EMBED_API_KEY、EMBED_MODEL | 可独立指定支持 embeddings 的服务。未填 Key 使用 512 维词项哈希。切换后必须重建全部库并重新发布 |
| PROVIDER_KEY | 用 `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` 本地生成，单独保管，丢失后无法解密已存密钥 |
| PROVIDER_HOSTS | 模型接入页允许的 HTTPS 主机，逗号分隔，默认 api.deepseek.com、api.openai.com、dashscope.aliyuncs.com |
| PRICE_IN、PRICE_OUT | 环境模型每百万输入、输出 Token 的人民币估价，未填按零估算。配置页可逐模型设置 |
| WORKFLOW_HTTP_URL | 管理员配置的单个 POST 目标，接收 question，返回前 2000 字符供后续 LLM 使用 |
| PARSER_URL | 选填，本机为 http://127.0.0.1:8091 |

在模型接入页按模型分别保存服务，再到问答设置选择主备。服务密钥仅在服务端解密。首次联调建议设置供应商消费上限，使用独立测试数据。**共享服务器上的所有注册用户都能消耗环境模型额度**，仅供受信人员使用，部署前关闭开放注册。远端向量服务会收到文档与问题，远端生成服务会收到问题和候选资料。

## Python 解析服务

在单独 PowerShell 中从项目目录执行以下命令，并给 Next 配置 PARSER_URL。支持文字型 PDF 和 DOCX 正文与表格，不含 OCR。单文件界面上限 5 MB，JSON 请求体小于 8 MB。

```powershell
python -m venv .venv
.venv/Scripts/python -m pip install -r parser/requirements.txt
.venv/Scripts/python parser/server.py
```

## 文档

- [新版操作与验收记录](docs/V3.md) · [第二版验收与演示脚本](docs/V2.md) · [首版测试报告](docs/TEST-REPORT.md)
- [设计与接口](docs/ARCHITECTURE.md) · [部署与恢复](docs/DEPLOY.md) · [逐题证据](docs/results.json)
- [第二版技术架构报告（PowerPoint，含逐页备注）](docs/Landbase-architecture.pptx) · [讲稿与技术追问](docs/Landbase-talk.md)

## 参考与许可

产品结构参考 Dify 和 FastGPT。检索、模型适配、流程执行和评测为本项目实现，未引入 LangChain 或 MaxKB 源码。项目代码按 [MIT](LICENSE) 授权，第三方依赖及提供的示例素材保留各自权利。
