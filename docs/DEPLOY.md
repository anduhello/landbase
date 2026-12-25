# 单机交付与恢复

当前交付范围是本机可运行的演示版。Docker Compose 配置已解析。镜像构建、云主机、备案、证书、域名和外网连通尚待现场验证。本配置使用 Node 24 Debian，与内置 SQLite 方案匹配。默认容器只含 Next 服务。

## 上线前检查

1. 确认域名、已有站点、解析和备案归属，先备份原 Nginx 和 DNS 设置。以下示例使用需求中的域名。域名已有业务时应另选独立子域名。仅对受信用户演示，限制入口，禁止上传敏感资料。
2. 在构建机运行 `docker build -t landbase:0.3 .` 和 `docker save -o landbase.tar landbase:0.3`。镜像、docker-compose.yml 和 deploy/nginx.conf 经授权传到目标机。在相同架构主机执行 `docker load -i landbase.tar`。2 GB 主机避免本机构建。
3. 准备专用空目录 data，确保容器 node 用户 UID 1000 可写。按 config.example 在服务器创建 .env，权限 600。先在仅限本机的入口注册演示账户，再设 DISABLE_SIGNUP=1。仅在 HTTPS 下启用 COOKIE_SECURE=1。PROVIDER_KEY 单独备份。模型与向量服务分别设置费用上限。
4. 执行 `docker compose config -q`、`docker compose up -d --no-build`、`docker compose logs --tail 60 app`，核对 `curl -I http://127.0.0.1:3000/dashboard` 返回 307 到 /login。环境变量变化后重新创建容器。解析服务默认仅监听宿主机回环，容器内的 127.0.0.1 不指向宿主机。需要 PDF/DOCX 时另行部署受隔离的私有解析进程并设置容器可达的 PARSER_URL，避免暴露到公网。
5. 经确认后设置 @、www 的 A 记录，安全组对外仅开放 80/443，SSH 限管理地址。将示例虚拟主机配置放入独立文件，检查 `nginx -t` 后重载。用 `certbot --nginx -d whoismimi.xyz -d www.whoismimi.xyz --redirect` 配置证书，检查续签任务。反代关闭缓冲。对 API 和分享链接增加网关限流、访问控制及日志脱敏。
6. 从移动网络验收 HTTPS、会话、上传、SSE 首字、转人工、撤销和数据持久化。重启后核对用户、版本、题数、文档量，再决定是否开放。确认所有者可处理留资删除请求，发布前制定保存期限。当前版无自助删除询盘、密码重置和正式结算功能。

## 备份和回滚

先停止应用写入。完整复制 data 目录及可能存在的 WAL/SHM 文件到加密备份位置，记录镜像版本和迁移记录。不要在写入时仅复制主 db。另存对应加密密钥，禁止放入 Git、镜像、浏览器或测试报告。恢复时使用独立副本，核对 SQLite integrity_check、foreign_key_check、FTS 行数和样例查询，在临时端口验证旧镜像配套数据后切换。迁移可能不兼容，避免直接用旧程序打开已升级的唯一数据库。

## 本机进程

手动启动可用 `pnpm start -H 127.0.0.1 -p 3000`，按 Ctrl+C 退出。后台模式可用 PowerShell 查看 `Get-NetTCPConnection -LocalPort 3000 -State Listen`，核对 OwningProcess 的路径和命令行确属本项目后再停止该进程。先停生产服务再执行新的构建。
