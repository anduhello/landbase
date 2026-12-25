# 落地台 Landbase v0.3

[新版操作与验收记录](docs/V3.md) · [手机实拍](docs/mobile-v3.png) · [第二版技术架构报告（PowerPoint，含逐页备注）](docs/Landbase-architecture.pptx) · [讲稿与技术追问](docs/Landbase-talk.md)

给实施人员使用的单机 AI 应用工作台。一个外贸询盘示例贯穿调研、入库、调试、评测、发布与留资。示例企业和产品均为虚构。界面与代码可离线演示，接入兼容模型后可使用真实向量和流式生成。

[第二版验收与演示脚本](docs/V2.md) · [录屏](docs/demo-v2.mp4) · [交付报告样例](docs/sample-report.pdf) · [设计与接口](docs/ARCHITECTURE.md) · [首版测试报告](docs/TEST-REPORT.md) · [逐题证据](docs/results.json) · [部署与恢复](docs/DEPLOY.md)

![实施工作台](docs/dashboard-v3.png)

图中 95% 来自故意禁用 HJ-600 资料的负向测试。首次导入只显示一个评测点。点击进度节点可继续实施，点击「查看报告」可追查失败题。

## 在 Windows 上启动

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

## 参考与许可

产品结构参考 Dify 和 FastGPT。检索、模型适配、流程执行和评测为本项目实现，未引入 LangChain 或 MaxKB 源码。项目代码按 [MIT](LICENSE) 授权，第三方依赖及提供的示例素材保留各自权利。
