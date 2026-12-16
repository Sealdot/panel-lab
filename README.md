# Panel Lab · AI 用户研究工作台

[![Checks](https://github.com/Sealdot/panel-lab/actions/workflows/check.yml/badge.svg)](https://github.com/Sealdot/panel-lab/actions/workflows/check.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

Local-first, open-source user research. Turn approved excerpts into versioned personas, interview them at a point in time, and inspect the evidence behind each simulated response. The interface and guides are in Chinese.

**v0.4.0 · 研究项目**　为同一位角色合并回访材料，逐项处理分歧。按主题生成可编辑提纲，批量访谈并核对不同日期的认知和经历。支持手动安排世界事件和导出含依据的报告。默认离线运行，也可选择本机 GGUF 或兼容接口。回答为模拟内容，仍需真人验证。

[研究项目操作指南](docs/STUDIES.md) · [材料与访谈指南](docs/INTERVIEWS.md) · [角色工作台指南](docs/PERSONA-STUDIO.md) · [产品需求与 MVP](docs/PRD.md) · [技术架构](docs/ARCHITECTURE.md) · [校准与验收](docs/VALIDATION.md) · [参与开发](CONTRIBUTING.md)

## Quick start · 快速启动

Use Node.js 24.x with npm. Run these commands, then visit [http://127.0.0.1:4317](http://127.0.0.1:4317). No install step is required.

```sh
git clone https://github.com/Sealdot/panel-lab.git
cd panel-lab
npm test
npm start
```

下载压缩包的用户可在解压后的项目根目录直接运行最后两条命令。使用本机回环地址 127.0.0.1，服务会检查 Host 和 Origin。按 Ctrl+C 停止。部分 Node 版本会在标准错误流提示内置 SQLite 仍属实验特性。

## 运行一个研究项目

在 [研究项目](http://127.0.0.1:4317/studies#new) 填入示例，选择三位角色，生成提纲并核对。每人依次回答经历、追问、判断和方案反应。可以暂停续访，点击主题下的名字回查原始记录。角色工作台中的个人访谈仍独立保存。

![研究报告与对照依据](docs/study-report.png)

在「角色档案」追加已获授权的同人回访记录，或在「世界事件」手动安排公开消息。推进日期后新开项目，比较接触前后同一角色的回答。[操作指南](docs/STUDIES.md)说明了模型授权、预算、数据撤回和验证限制。

## 从材料开始一次访谈

![深度访谈和模拟回答依据](docs/interview.png)

1. **材料建档**　点「试用虚构示例」，或导入同一位受访者的脱敏 TXT、Markdown、CSV。可用[虚构 CSV 示例](examples/material.csv)配合来源编号 `DEMO-02`。
2. **复核原文**　逐行核对经历、目标和顾虑，选择要保存的记录。没有原文支持的字段保留为假设。
3. **深度访谈**　锁定观察日，先问「最近哪件事改变了你的看法？」。继续追问原因，再单独展示方案。点击每轮依据核对日期和出处。访谈不会修改原角色记忆。

[访谈指南](docs/INTERVIEWS.md)提供本机 AI 安装说明、问题范例、历史对照、来源撤回和数据边界。默认使用规则，启用模型时需分别确认提取与应答范围。

## Persona Studio · 角色工作台

![角色库、长期记忆、探索意愿和接收日程](docs/studio.png)

1. **从示例开始。** 选择林知遥，检索“权限”，核对当天可回忆的证据与反例。
2. **推进时间。** 点击右上角日期，前进三天。初始示例在 D15 接收到同事推荐的免费替代方案。回到 D12，检查后续消息没有提前出现。
3. **创建自己的角色。** 填写描述或手动创建，确认候选后保存。默认使用内置分类器与合成模板。设置半衰期、添加经历、安排后续接触，再观察判断变化。

工作台支持档案修订、来源追溯、复制、归档、恢复和单人 JSON 导出。阅读[操作指南](docs/PERSONA-STUDIO.md)了解空白工作区、可选模型、按日自动推进和隐私边界。

## 传播实验室

通过顶部导航或 [本地实验室](http://127.0.0.1:4317/lab) 进入原有 500 人传播模拟。两套人群各自独立，下面的 CLI 和只读 MCP 操作传播实验室的冻结实验。

![四种传播方式对比、角色时间线和本地版本选择](docs/preview.png)

### 试一次三分钟的研究

1. **看谁知道了。** 默认模拟 50 个团队。D1 发布规则同步，D4 说明数据权限，D8 竞品上线免费方案。拖动观察日，核对四种传播方式。
2. **追踪 P036。** 这位开发者 D2 从同事得知产品，D3 又听到一次。D5 看到权限说明才愿意继续了解，D10 又开始比较免费方案。可以沿路径回查首触。
3. **只改一个条件。** 冻结当前实验，关闭竞品方案，再保存为分支。切换版本，检查原结果是否仍能重现。也可以改变单人的痛点假设。
4. **检查直觉。** 把转告上限调到 0，团队传播曲线应与仅媒体重合。缩短记忆半衰期，观察累计接触人数与仍记得的人数如何分离。
5. **带走结果。** 网页导出 56 行每日汇总。命令行可查看完整设置、提取单人轨迹，并用独立格式的结果做一次演示核验。

页面固定为 14 天的示例。时间轴显示研究员可见的全程曲线，个人经历只显示截至观察日的接触。网页冻结保存整个实验。指定截止日或自定义事件日期请用 CLI。

## CLI · 本地研究版本

```sh
node src/cli.js run examples/study.json
node src/cli.js list
# ID for the unmodified v0.1.0 example with no parent
RUN=0c4b321af01688388071
node src/cli.js trace "$RUN" 36 network 4
node src/cli.js fork "$RUN" examples/profile-patch.json
node src/cli.js advance "$RUN" 21
node src/cli.js score "$RUN" examples/outcome-demo.json
node src/cli.js show "$RUN"
```

- `run` 返回版本 ID 与四组末日结果。配置改变时，请使用实际返回的 ID。输入规则见[架构中的数据契约](docs/ARCHITECTURE.md)。
- `trace` 接收 ID、人物编号 1–500、模式和截止日。模式为 `broadcast`、`direct`、`shuffle` 或默认的 `network`。输出包含档案、来源标记、接触与记忆变化。
- `fork` 浅合并配置后从第 1 天重新计算，数组整体替换。`advance` 支持推进到第 90 天，提交前检查原有日期的汇总。两者都保留父版本。
- `score` 每个版本只接受一份结果。示例的 24/50 是人为构造的数据，输出明确标为 `demo-only`。与团队组 281/500 比较，相差 8.2 个百分点。自报观测仍标记为未经核实。详见[验证限制](docs/VALIDATION.md)。
- `npm run benchmark` 对固定配置预热 5 次、计时 40 次，输出引擎、运行环境、P50 和 P95。只计规则计算。

## Read-only MCP · 可选只读工具

先运行一次 `run` 或在网页保存版本。将下列配置中的两条绝对路径替换为实际路径，在支持 MCP stdio 的客户端中按需配置。进程使用 Node 24 和协议版本 `2025-11-25`。无需启动网页服务。

```json
{
  "mcpServers": {
    "panel-lab": {
      "command": "node",
      "args": ["/absolute/path/panel-lab/src/mcp.js"],
      "env": {
        "PANEL_DB": "/absolute/path/panel-lab/.panel-lab/panel.sqlite"
      }
    }
  }
}
```

| 工具 | 参数 | 返回 |
|---|---|---|
| list_runs | 无 | 最近 100 个已存版本 |
| compare_modes | run | 四组的逐日汇总 |
| trace_persona | run、person、day | 团队传播组截至指定日的单人经历 |

工具不提供写入操作。客户端可以读取该数据库的模拟结果与部分引用编号。使用专门的演示库，先确认客户端如何处理工具输出。

## 数据边界与路线

- 默认数据保存在启动目录下的 `.panel-lab/panel.sqlite`。可通过环境变量 `PANEL_DB` 改用独立文件。工作台保存个人档案、选中的材料摘录、记忆、逐日快照与访谈记录。传播实验室保存配置、版本关系、汇总与核验，按需重算个人轨迹。停止所有进程后可备份或移除自己的演示库。
- v0.4 仅供单机研究实验。支持回退最后一次材料追加、撤回建档来源与衍生角色、删除项目或撤回事件，无法撤回已导出的文件或外部留存。没有身份认证、加密存储、多租户隔离或在线采集功能。请勿把服务暴露到公网，勿提交访谈原文、个人资料或密钥。
- **下一阶段 M1** 计划支持授权材料批量建组、跨角色事件传播与独立评估。托管订阅考虑提供定时数据源、团队审批、备份和受管算力。范围和里程碑见 [PRD](docs/PRD.md)。

## License

Code and original examples are released under [Apache-2.0](LICENSE). Bring only data and model services you are authorized to use.
