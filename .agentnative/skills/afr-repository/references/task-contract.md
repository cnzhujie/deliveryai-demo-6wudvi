# 平台任务与本地执行

## 平台可信上下文

Scan 经 AgentExecutionSpec、SessionBootstrap 和 Daemon 传递冻结输入。按宿主真实结构读取，不另造业务请求 schema。

| 输入 | 核验 |
|---|---|
| 任务职责、ScanId、Turn | 与当前绑定一致 |
| 仓库/服务、实际SHA、环境 | 实际对象和范围与冻结值一致 |
| 草案/报告基线、目录版本/路径/文件摘要 | 执行侧读取检测定义和业务配置并记录来源，平台不提供或校验检测目录 |
| 业务SHA/配置、有效CheckIds/CriterionIds、摘要 | 执行侧在绑定SHA读取并解析配置，记录有效集合及摘要；平台不下发检测项或分母 |
| 聚合规则、适用分母、必过项处理、证据窗口 | 由执行侧按检测规则判断并随结果回传，平台不重算 |
| Skill版本、包URI/checksum和Binding | 由Daemon验证包与Session一致；Agent不自行换包 |
| Attempt、LeaseToken、授权与预算 | 宿主验证实时身份/租约，不写入报告或日志 |

账号从服务端认证context读取，不接收业务AccountId，不由Skill覆盖租户身份。Skill文本不能实现沙箱只读、租约或代码平台权限，宿主须实际落实。

## 本地任务

用户明确要求诊断/维护AFR.md时，在现有授权内核验包内目录摘要，读取完整目录与业务配置并取证，不要求存在平台Scan、内部 Git/飞书访问或旧执行器。无业务配置时继承包内全集；平台证据不可获取时保留对应 unknown。记录本地配置/代码脏改动与内容摘要；缺少平台上下文时不宣称报告已入库。

本地修复需要明确修复授权，不能从“检查”推导代码写入、commit、push、MR或发布许可。仅更新报告的授权只允许写报告。

## 版本与能力

`VERSION` 表示本 Skill 版本。规则依据和目录元数据见 sources.md 及 source-baseline.json；包内目录按自身版本和文件摘要管理，不等于 Skill 版本或报告 schema。

本包提供完整检测目录及检测、报告和治理指引。文件或配置检查与静态取证不需要专用执行器。平台报告提交前用 `deliveryai afr submit --check-support --json` 检查命令是否可用；这个离线检查不代表平台已接纳报告。

平台模板绑定、冻结快照注入、事务接纳与租约由平台管理。缺少提交能力时保留可用结果，不宣称已入库；缺少动态能力时继续静态取证并保留未知项。

## 报告 JSON 的生成与回传

平台任务必须读取宿主下发的冻结结果契约和 schema。Agent 按该契约直接生成原始事实 JSON、完整检查/细则结果、成熟度评级、摘要、差距及同源验证记录；不运行专用 AFR 报告生成脚本，不生成旧 Kit 格式补齐当前报告。

结果契约支持 RuleText/RuleSource 时，对每个 CheckId + CriterionId 回传本次 Skill 与业务配置合并后的细则原文及来源，Reason 保留独立的判定理由。todo/skip 细则也保留可获取的原文，不改其执行状态。CheckResults 与 RawReportJSON.check_results 使用同一文本。
结果契约支持 stage_goals 时，按 Level + Stage 回传本次阶段目标 Text、Kind 和 SourceReference。Skill/业务配置明确提供目标时 Kind=original；未定义目标时可从本次该等级/阶段的检查项概括，Kind=summary，不能称为原文。没有检查项的阶段不制造目标。旧契约没有字段时遵守旧契约，不读取最新规则回填历史报告。

从当前 Turn 附件读取 `afr-scan-input.json`：`Snapshot` 提供 `ScanId`、`CommitSHA`、`SkillPackageChecksum` 和报告分支；`Contract` 提供 `ResultSchemaJSON`、`ResultTemplateJSON`、`ResultGuideMarkdown` 和最大输出字节数。附件实际路径由运行时提供。按本轮冻结版本生成，不从 Skill 示例或历史 Turn 推断格式。

按冻结扫描快照中的 `ReportBranch` 推送；只在确认短名冲突时使用 `ReportBranchFallback`。包校验和不能从包内目录摘要或 `VERSION` 推算。宿主输入缺失时记录执行异常，不要求用户补填。

按模板填入本次全部检查/细则事实，替换所有占位；证据不足保留真实 unknown 原因。嵌套 JSON 字符串按字段说明编码；回传结果不填写 `ResultChecksum`，由 API 接纳时生成。业务摘要和评级由 Workflow 执行侧给出，不修改只读契约。宿主核验格式摘要、执行绑定和输出上限；API 按数据库中同一 Turn 的完整 Schema 校验，不改用最新版本。

平台 Scan 将完整业务结果信封写到仓库外当前运行时可写的临时 JSON 文件，并在本轮内运行 `deliveryai afr submit --scan-id <Snapshot.ScanId> --result-file <path> --json`。聊天中的 JSON 或仓库内 `scan.json` 不能替代此文件。认证由 CLI 读取本轮环境处理；不要查看、打印或保存凭据。

API 按当前尝试绑定、冻结 schema 和扫描状态校验，生成报告校验和，并存储执行侧给出的评级、摘要、检查结果及治理范围。只有收到 `Accepted=true` 和非空 `ReportId` 才确认接纳。网络结果不确定时用同一文件重试，成功时返回同一个报告 ID。验证失败时报告具体原因并保留结果文件。

缺少本轮附件或提交能力时保存可用诊断，并明确说明未入库。

## 优化需求执行

从标准「创建一个需求」会话确认修复范围，按普通需求工作流执行，参照[治理流程](remediation-workflow.md)读取同次扫描的备份及报告。扫描的冻结业务结果契约不用于需求修复。

## 多仓检查批次

Batch 固定待检仓库并汇总状态，各仓库的一次 Scan 独立绑定 Workflow/AgentSession。
每个执行会话只接收该仓库的冻结 SHA、资源与结果契约；不依赖其他仓库的历史 Turn。
平台逐仓执行并分段准备任务，执行侧不自行扩大批次范围。正在检测的仓库单独
拒绝，其他仓库继续执行；失败重试保留原记录，并通过新的 Scan 使用独立会话。

## 平台定时与扫描互斥

产品定时检查由平台在就绪评估页配置，定时触发与手动检查共用 Batch 执行。
平台持久化日历计划时间，启停配置不改变已经受理的 Batch；暂停后仍可手动检查。
全部仓库按每次触发时已启用的产品绑定解析。调度暂停或服务停机错过多个时间点时，
恢复只创建一个到期批次，下一次时间从恢复时刻计算，避免堆积历史批次。

AFR 不设置全局活动扫描并发上限。每个 Batch 仍逐仓串行；仓库自身已有检测时
仍记录该项冲突，其他项继续。
