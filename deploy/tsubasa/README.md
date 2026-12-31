# Tsubasa

## 独立隧道

使用默认 Compose 部署即可。在后台安装并启用 `Tsubasa` 插件，安装时会创建 `v2bx_tsubasa_nodes`。登录管理员后台后，在同一域名打开 `/api/v1/tsubasa/console`，配置 UDP 转发或 TUN 网关。节点端需要支持该协议，使用对应节点 ID 和面板通信密钥拉取配置。请妥善保管 `APP_KEY`，它用于加密隧道密码。

## 原生用户组与订阅

需要在常规节点管理中选择 Tsubasa、按用户组分配地址或生成用户订阅时，使用仓库根目录的 `compose.tsubasa.yaml`。此模式独立于上述隧道插件。先完成普通 Xboard 安装，备份数据库和 `.env`，再从仓库根目录执行以下命令。

```sh
docker compose -f compose.yaml -f compose.tsubasa.yaml build xboard
docker compose -f compose.yaml -f compose.tsubasa.yaml run --rm --no-deps --entrypoint php xboard artisan migrate --path=database/migrations/2026_12_30_000002_create_v2bx_tsubasa_peers.php --force
docker compose -f compose.yaml -f compose.tsubasa.yaml up -d --no-build
```

迁移会创建 `v2bx_tsubasa_peers`，保留已有地址分配。后续更新时继续指定两个 Compose 文件。回到默认镜像前请先停用并移除原生 Tsubasa 节点，避免上游版本遇到未知协议。

- 为每个节点选择独立的私网 `/24` 和 `.1` 网关，确保节点端配置一致。每个节点最多分配 64 个有效用户地址，子订阅也会占用地址。
- 通用订阅支持 `tsubasa://`。支持该协议的 Clash Meta 客户端需在订阅查询参数中加入 `zdclash=1`。节点端上报流量时应为每个批次发送唯一的 `X-Tsubasa-Batch`，取值为 32 位小写十六进制字符串，重试时复用原值。
- 镜像基于上游提交 [`d826a3b`](https://github.com/cedar2025/Xboard/commit/d826a3b32f73bde24acce2a3ab033c6538ce121d) 的固定摘要构建。`base.sha256` 校验输入，`core.patch` 修改 PHP 和后台资源清单，`admin.json` 按原始字节位置插入后台表单，`overlay.sha256` 校验产物。升级上游时需重新核对补丁、资源文件名和校验值。上游许可见 [LICENSE.upstream](./LICENSE.upstream)。
