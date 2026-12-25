# 规则依据与冲突处理

本Skill的标准正文复核至2026-12-04；业务配置报告保留2026-11-30基线：

| 来源 | 正文版本 | 用途 |
|---|---|---|
| [Agent-Friendly Repo仓库研发成熟度标准 v0.2 草案](https://bytedance.larkoffice.com/wiki/ZfLawXw7uiKmQskNr6wccjEonUb) | Nqi5dE3I7o0hUxxIDxCcDXben0h，revision627 | 等级语义、正式项/细则、证据与AFR.md格式；定级唯一采用2.3升级策略 |
| [通用计算业务仓库成熟度检测报告](https://bytedance.larkoffice.com/wiki/H6I9w3utbiW3oikSaDucQFOAnyh) | PpITdM0D6oWSP2xmODPccjvinKf，revision612 | 业务配置、inherit补丁、项/细则skip及显式false恢复 |
| [iaasng/yoda 3.45.0.dev 仓库成熟度 L2 检测报告](https://bytedance.larkoffice.com/docx/B3m4dELNno56YsxcAczcjmoanqb) | B3m4dELNno56YsxcAczcjmoanqb，revision43 | 实践参考；34项新结果与44项旧结果并存，不作为检查集或评分规则来源 |

规则依据与目录元数据见 [source-baseline.json](source-baseline.json)。包内目录版本为 0.2，已按 revision 627 复核全部 77 个正式项、L2 细则、项级聚合、TODO 及 L3/L4 条件。链接用于标准追溯，执行无需打开内部文档；平台使用与当前 Skill 包匹配的冻结定义，历史包和报告不被本次修订改写。

执行与交付指引参考 [agent-friendly-repo-kit 1.4.0 的检测与证据](https://code.byted.org/iaasng/agent-friendly-repo-kit/blob/33933177eecf7e281f5145ce3134ea543af00894/skills/agent-friendly-repo/references/assessment.md)，具体采用同一提交取证、区分静态发现与实际运行、从同一快照生成报告和交付前对账。上游 `develop` 默认基础检测使用独立清单、业务 profile 与细则计分；上游完整成熟度也有自身的维度门槛。两者均不能覆盖本 Skill 的 revision 627 目录和已确认的整级项计分口径。

## 包内检测目录

本 Skill 的 [完整检测目录](agent-ready-v0.1.yaml) 包含77项、164条包内展开细则，稳定CheckId/CriterionId保留；其中25条为草案明确TODO，缺资料或执行能力不新增TODO。另含6项补充文档检查及文档类型/条件，只作取证与文档维护指引，不作为额外正式项加入评分分母。业务配置为 `.agentnative/config/repository-maturity.yaml`；缺省继承包内目录，显式配置按稳定ID合并。

只维护这一份目录，更新时同步目录摘要、版本和冲突记录，随 Skill 包发行。报告中的29项/86细则、仓库9/29等为历史示例，不是当前仓库结论。

## 必须显式处理的冲突

| 冲突 | 执行处理 |
|---|---|
| 草案2.3“必过项＋本级80%”与概述/定级规则“维度全部通过、阶段取最低” | 已于2026-12-04由用户确认唯一采用2.3；不允许宿主任选，不再因这一冲突返回pending_rules |
| 原目录三项aggregation:any、README/PRD/决策/rules/Owner/初始化条件放宽 | 已改为全部有效细则聚合；完整开发路径、全部受管需求及逐需求评审关联、规范不散落、maintainer和初始化命令均按草案核验，保护分支不额外强制固定平台配置 |
| 原TODO与草案不一致、缺检测能力被当作排除 | 已补README C4、测试环境及日志C1的TODO；移除18条因检测能力不足产生的TODO。25条剩余TODO逐条匹配草案；其他缺证据为unknown，L4数据要求保留 |
| L3/L4简化后遗漏完整条件或把“或”改成额外必需条件 | 已补文档抽样一致性及附加规范、必备Skill覆盖、完整生成链路、依赖方验证和实际运行/治理记录；AIME或最近MR、静态检查等保留原文适用性和替代关系 |
| 正式AGENTS.md细则16KB与末尾200行试评建议 | 采用有效正式细则，不把建议变成额外必过条件 |
| 报告skip:false恢复示例与末尾只有description却恢复的截图描述 | 按显式字段继承/覆盖，缺省继承包内定义；记录来源歧义 |
| 细则todo、原定D与一期暂不自动验证 | 独立记录纳入规则及实际方法；不自行解除todo或宣称动态通过 |
| 必过项被配置skip、分母或有效细则全空 | 草案整项/全部细则TODO记录整项暂不检测，不计通过；未获准的业务排除或分母不明仍pending_rules，不按空集晋级 |

## 执行依赖

Agent 直接按包内目录、本参考和冻结定义取证，不要求专用执行器、Python 环境或 AFR CLI；不能因工具支持情况改变业务范围。

本包独立提供完整目录和执行指引。本地可直接诊断和维护 AFR.md；平台另须下发完整结果格式、可靠收集 JSON、通用回传并事务接纳。平台接入设计与示例不证明后端/Daemon 已实现或报告已入库，执行前须验证宿主能力及实际 Scan 的持久化结果。
