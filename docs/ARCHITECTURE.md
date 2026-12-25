# 设计与接口

## 工作台 v0.3

这是前后端同仓的 Next.js 全栈应用。浏览器运行 React 组件，负责导航、交互和 SVG 绘图。Next.js 的 Route Handler 在 Node.js 中验证会话、调用业务服务并访问 SQLite。浏览器无需数据库连接或模型密钥。可选 Python 服务负责解析文档。

工作台通过 POST /api 的 state 操作加载。服务端在当前账号范围内查询知识库及各库的文档数和分块数，并把仍有效的最大发布版本映射到 list[].liveVersion。progress.postReleaseUsage 通过比较调用时间与最近有效发布时间计算。Dashboard.tsx 从返回的最近 30 份报告中筛选最新题集的至多 6 次运行，按时间顺序绘图。评测中心默认打开最近运行的题集。切换应用或刷新时重新读取数据，页面没有后台轮询。

本次没有新增表或迁移。state 仍包含分块和逐题证据，大数据量下需要关注响应大小。详细验收见 [第三版记录](V3.md)。

## 请求和数据流

浏览器通过 Next.js App Router 进入工作台。服务端读取 Cookie，拒绝匿名访问受保护页面。页面组件在 src/components，动态路径由 src/app/[...path]/page.tsx 分发。统一 POST /api 使用 JSON 字段 op。除了鉴权、有效分享令牌对应的提问和留资，其余操作要求有效会话。服务端重新按所有者验证应用和知识库。找不到资源时返回通用错误，避免披露其他账号数据。未登录业务请求为 401，输入或权限错误通常为 400，已开始 SSE 后以 error 事件通知。

| op | 主要参数与返回 |
| --- | --- |
| register / login / logout | email、password。bcrypt 10，随机令牌的摘要落库，HttpOnly、SameSite=Lax，7 天 |
| state / demo | 可选 app、kb。读取当前用户工作区或建立虚构样例 |
| base / create | name，create 可带 kb、brief。返回新 ID |
| upload / saveBase | kb、filename、body 或 Base64 original。重建用 name、size、overlap、prefix |
| toggle / deleteDoc / deleteBase | kb，前两种带块或文档 id。删库会解绑应用，已发布版本单独撤销 |
| search | kb、q，返回 hits，调试显示前 50 块，工作流只取合格的前 3 块 |
| save / graph | app 加 kb、prompt、model、fallback，或 graph 对象，图含 nodes 与 edges |
| provider | name、url、model、key、pin、pout。服务端 AES-256-GCM 以随机 IV 存密文 |
| chat | app 或 token 加 q。SSE 的 data 为 JSON，先 delta，再 done、citations、model、handoff |
| set / eval | app 加 name、raw 导入，app 加 set 执行，返回 results 和 metrics |
| publish / revoke | app，撤销另传发布记录 id。公开路径 /share/令牌 |
| inquiry | token、contact、email、country、model、question。应用所有者在发布页查看 |

### 第二版新增接口

| op 或路由 | 约束和用途 |
| --- | --- |
| editBlock | kb、id、content。验证块归属，重新向量化并更新 FTS。整库重建以原件为准 |
| preview | app、graph、q。运行当前未保存图并记录 version=0 的轨迹，不修改已保存工作流 |
| review | app、id 为报告 ID、caseId、verdict 为布尔值或 null。只覆盖正确性判定，保留原自动判定，null 撤销 |
| GET /report/独立令牌 | 仅返回发布时冻结的交付摘要。与问答令牌互不通用，撤销版本后两者均失效 |

迁移 0004 在 apps 中加入 survey、policies，在 releases 中加入 delivery 和独立令牌。旧发布仍可提问，重新发布才有报告。评测归档包含工作流、提示词、分块策略、模型及内容指纹。报告只使用归档摘要，不向访客暴露提示词、原文、API 密钥或询盘。场景描述、转人工要求、题集名和累计费用会显示在报告中，分享前应核对。判定变更只影响未发布的评测，历史交付保持原样。

## SQLite

Drizzle 定义 17 张业务表，SQLite 通过 node:sqlite 执行参数化查询，Drizzle 代理查询应用列表。启用外键、WAL 和 5 秒忙等待。文件和提取文本都存在库中，二进制原件以 Base64 保存。数据路径默认为 data/landbase.db，测试通过 LAND_DB 覆盖。业务组如下。

- users、sessions 管账户和会话。knowledge_bases、documents、chunks 管文档状态、策略与向量。FTS5 trigram 虚表跟随分块插入、更新、删除触发器同步。
- apps、workflows、workflow_runs 保存绑定关系、当前图和逐次轨迹。conversations、messages 记录每次问答对，当前生成不拼接历史消息。
- eval_sets、eval_cases、eval_runs 保存题集、判定规则、逐题输出和配置。model_providers、usage_logs 保存服务配置和生成调用。releases、inquiries 保存发布快照和联系请求。

## 实现选择与排障

1. 上传先写 pending，按 Markdown 标题切段，按字符滑窗，默认 512/50。可为每块加标题前缀。向量分批完成后在事务内换块，失败留错误。无 OCR。库最多一万块，这只是程序上限，未压测。
2. 草稿按三元词查 BM25，余弦与全文分分别除各自最大正值，权重 0.45 和 0.25，得到重排前名次。重排时词项覆盖占 0.30，精确型号另加 2。先过滤不符型号和证据不足项，再选前三条合格证据。外部向量阈值 0.7 属启发式参数，需按实际模型校准。未指定型号且只含极短词的提问可能漏召回。
3. 图先拓扑排序并检查环路、唯一入口和出口数量，仅激活选定分支。条件依据是否有合格证据。HTTP 目的地由部署方固定。状态、各节点输入摘要、输出和耗时存入 trace。失败时保存已执行的轨迹。最多 30 节点，适合单路径分支，未实现通用并发和循环。
4. 模型通过兼容协议使用流式接口，超时 30 秒。只有未向用户输出任何内容时才允许降级。每次生成尝试单独落账。无 usage 时按字符数除二向上估算，失败和向量服务的实际费用需核供应商账单。引用按输出中的 [序号] 绑定到候选，并未自动验证句子是否被来源支持。
5. 快照复制提示词、图、模型引用及启用分块和向量。公开查询直接对快照做词项计数与向量排序，词项分与草稿全库 BM25 可能不同。服务凭据、环境模型和 HTTP 目标未冻结。禁止将分享链接用作机密资料访问控制。
6. 分析错误时依次看文档状态、块标签和禁用状态、检索双路分数、节点轨迹、服务状态及逐题详情。评测报告界面读取当前应用最近 30 份，历史报告仍留库。当前 state 一次装载整库文本，批测占用请求，规模扩大前应做分页、队列、并发限制和按版本索引。
## 升级路径

超过单机演示规模后，先将工作区 state 拆为分页接口，评测改为队列作业。随后迁移业务数据到 PostgreSQL，以 pgvector 按模型和向量维度建索引，保留应用和知识库归属过滤，使用独立保留题集对照召回、延迟和成本后切流。组织、角色、配额和真实资金结算未实现。
