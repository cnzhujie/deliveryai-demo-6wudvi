# 包内检测目录与业务配置解析

## 来源

本 Skill 在 [agent-ready-v0.1.yaml](agent-ready-v0.1.yaml) 维护完整检测定义，包含检查项、细则、证据要求、检测器映射及文档规则；当前目录版本为0.2，沿用原文件路径，字节摘要和数量见 [source-baseline.json](source-baseline.json)。

本地或外部任务读取包内目录。读取前核验文件 SHA-256；缺包、摘要不符或无法解析时阻断目录输入，不在线获取 latest 补齐。平台任务由 Workflow 执行侧读取 Skill 检测目录并合并绑定 SHA 下的业务配置，记录有效定义及其来源；平台只接收执行结果，不解析或校验检测目录。不能用包内默认值覆盖有效业务补丁。版本或摘要不符时报告漂移并停止。

业务配置以待检测业务 SHA 下的 `.agentnative/config/repository-maturity.yaml` 为入口；宿主明确指定其他实际 schema/路径时按指定来源。不要把旧 `.agent-friendly/config.yaml` 当作当前业务配置；Skill 版本、目录版本和业务 SHA 分别记录。

配置模板见 [repository-maturity.example.yaml](../assets/repository-maturity.example.yaml)。复制到待检测仓库的配置路径，只保留实际需要补充或覆盖的项；不需要定制时无需创建文件，或使用 `selection.strategy: inherit` 与 `checks: []`。

`description` 可补充本仓库的文档路径、命令入口、工具用法及排除依据，Agent 仍须读取对应材料并核验证据；配置不是检查通过的证明。包内evidence.paths、terms_any及DetectorId只用于发现材料，不作为通过判据；未命中提示不能直接判失败，命中提示也不能代替完整条件。当前模板不另设 paths、commands、credentials 等字段，不在配置中保存凭据。完整验收条件、必过标记、等级和权重仍按有效目录与冻结规则处理。

缺少业务配置时继承包内定义；配置存在但无法解析、重复 ID、未知检查项或版本不明时阻断相应输入，不静默忽略业务配置。目录新增或业务特有检查项须有稳定注册 ID，不能按标题猜测。

## 先看 selection，再看 checks

最新检测报告给出的业务示例：

```yaml
schema_version: 1
profile_id: business-a
selection:
  strategy: inherit
checks:
  - id: L2-BASE-CONTEXT-001
    description: AGENTS.md 提供本仓库导航、开发命令与操作边界。
    criteria:
      - id: C2
        skip: false
```

`profile_id` 是配置中的标签，不创建独立 Profile 服务或配置层。

`selection.strategy: inherit` 表示继承包内集合，`checks` 是按 CheckId 的覆盖补丁，不能把补丁列表当成完整选集。未在 checks 中出现的包内检查项仍继承；仅出现 C2 的 criteria 不能删除 C1/C3/C4。

其他选集策略必须按实际配置 schema 解析。本次文档只确认 inherit，不自行发明 explicit/include/exclude 的参数结构；未知策略明确阻断。空补丁列表表示无覆盖，不代表零个检查项；只有实际选集协议明确为空集时才返回 no_checks，空集不计通过。

## 字段与 skip 合并

1. 以 CheckId 对齐检测项，以该项内 CriterionId 对齐细则，不按标题、序号或 DetectorId 对齐。
2. 同一字段优先采用业务显式值；业务未配置的字段继承包内值。保留 false、0 和合法空值，不用真假判断代替“字段是否存在”。
3. `criteria` 是按稳定 ID 的局部补丁。未覆盖细则保留包内定义，业务内容/验收条件覆盖须保存来源；不整表替换、不因数组位置变化重编号。
4. 业务新增细则须符合实际 schema，包含稳定 ID 与完整条件；不能给未注册项临时造 ID。只给新细则配置 skip 而没有可继承定义时返回规则缺失。
5. `skip` 缺省时继承，业务显式 true 跳过、显式 false 恢复。业务 false 可以覆盖包内 true，不能把包内 skip 当作不可撤销的禁令。
6. 项级有效 skip=true 时跳过整项，压过子细则 skip=false。若业务将项级 skip 改为 false，再分别计算各子细则有效 skip，不能自动恢复所有子细则。
7. 仅细则 skip=true 时只跳过该细则，其余继续检查。保存原始/有效 skip、来源与原因。
8. `todo` 仅采用草案明确的“当前未纳入检测”标记，和skip、缺资料、缺平台权限或执行能力分开记录。skip=false不自动解除todo；重新纳入需有明确冻结规则和证据要求。整项或全部细则为草案todo时记录整项暂不检测，不能按空集通过；部分细则todo时继续核验其余细则。

必过标记、阶段、等级和权重等定级身份按包内规则保留。报告展示了业务 skip 检测项的能力，不能擅自恢复该项强制执行；是否允许必过项排除、如何影响分母由冻结定级规则决定，未明确时保留 skip 事实并标记 pending_rules。

## 报告中的一处歧义

报告最后的 skip 恢复示例只配置 description、没有显式 skip=false，却展示重新检测；这与前文显式 false 的规则不一致。执行采用可复核的显式字段合并，缺省继承包内 skip，不从 description 推断恢复。记录该来源歧义，不能自动把业务出现一项解释为 skip=false。

## 冻结

保存 Skill 版本/包摘要、包内目录版本/路径/文件 SHA-256/完整定义、业务 SHA/配置原文、实际 selection、合并定义、有效 CheckIds/CriterionIds、skip/todo、字段来源和内容摘要。文件字节摘要与合并定义的规范化摘要分别记录；检测范围摘要应包含实际细则与条件，不能仅摘要 ID。

平台任务由 Workflow 执行侧在检测前解析一次并记录定义摘要；本地同样在检测前解析一次，记录工作树修改。重试不改读 latest；发现输入变化则报告漂移，不继续拼接版本。

目录未选项单列 not_selected；已选但缺证据、规则或执行能力的项仍保留 unknown。修复与复扫使用同一业务优先条件，不以改选集或 skip 提高结果。
