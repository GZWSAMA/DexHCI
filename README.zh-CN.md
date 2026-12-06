<h1 align="center">DexHCI</h1>
<p align="center"><strong>基于视觉的灵巧手人机交互平台</strong></p>

<p align="center">
  <a href="https://github.com/GZWSAMA/DexHCI/actions/workflows/pages.yml"><img src="https://github.com/GZWSAMA/DexHCI/actions/workflows/pages.yml/badge.svg?branch=main" alt="Pages 部署与浏览器验收"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-2563eb" alt="Apache-2.0 许可证"></a>
  <a href="#快速开始"><img src="https://img.shields.io/badge/Node.js-22%2B-43853d" alt="Node.js 22 或更新版本"></a>
</p>

<p align="center">
  <a href="https://gzwsama.github.io/DexHCI/"><strong>在线体验</strong></a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="docs/getting-started.md">使用文档</a> ·
  <a href="#评测">评测结果</a> ·
  <a href="README.md">English</a>
</p>

**DexHCI** 是一个在浏览器中运行的手部重定向与物体操作平台。它将摄像头观察到的手型映射为 Sharpa Wave 仿真手的 **22 个关节目标**，由键盘独立控制手腕的 **3 个平移自由度**。参考任务是侧向抓住竖立物体，从导向插槽中提起，再放入中央篮子。

手部识别、重定向、接触处理、物理仿真和渲染均在浏览器内执行。使用普通摄像头和键盘即可实时交互；也可通过手动滑杆在无摄像头时体验。

<p align="center"><a href="https://gzwsama.github.io/DexHCI/"><img src="docs/media/overview.png" alt="DexHCI 操作序列：握住圆柱、向上拔出插槽、张手放入篮子。" width="100%"></a></p>
<p align="center"><sub>真实浏览器仿真画面，使用程序驱动关节与手腕输入。<a href="https://gzwsama.github.io/DexHCI/">开始体验 →</a></sub></p>

<details>
<summary><strong>查看完整抓放过程</strong></summary>

![程序驱动的抓放演示](docs/media/pick-place.gif)

动图使用程序输入展示操作流程；在线应用提供摄像头驱动的连续关节控制。

</details>

## 核心功能

- **连续手指控制**：从 21 个视觉关键点构建 16 组标定后的目标向量，在机器人关节限制内求解 22 个关节角。
- **独立空间定位**：键盘控制手腕平移，朝向保持固定；掌心对准提示和精细移动模式辅助定位。
- **接触约束执行**：期望姿态持续更新，受阻关节限制继续闭合；自由关节和张开动作仍可响应。
- **完整操作任务**：四种握持形状、导向插槽、固定篮子、接触可视化与放置计数构成可重复的交互场景。
- **本地识别与可复现实验**：摄像头帧在浏览器工作线程中处理；提供求解器源码、数值评测与集成验证。

## 快速开始

**直接体验**：[GitHub Pages](https://gzwsama.github.io/DexHCI/) · [备用站点](https://genwm.cn/sharpa/)

**本地运行**：安装 Node.js 22+，使用近期版本的桌面 Chrome 或 Edge。

```bash
git clone https://github.com/GZWSAMA/DexHCI.git
cd DexHCI
npm ci
npm start
```

打开 **http://localhost:5173**。启动命令会构建并提供静态页面。机器人资产、识别模型与字体已包含在仓库中，依赖版本由 lockfile 固定。运行应用无需 Python 环境、机器人 SDK 或推理服务器。

### 完成第一次交互

1. **准备**：打开页面，等待后台资源准备完成。可先用手指滑杆进行手动体验。
2. **标定**：点击“开启摄像头”和“开始标定”，张开单手、掌心朝向镜头并保持稳定。
3. **抓取并提起**：用 `WASD` 与 `Q/E` 对准掌心提示圈，弯曲手指握住，再按 `E` 抬高使底端离开插槽。
4. **放置**：移动到篮子上方，张开手指，等待物体落稳后计数。

当前界面使用中文。摄像头访问需要 **HTTPS 或 localhost**；标定后请保持使用同一只手。浏览器权限、标定建议与常见问题见[使用指南](docs/getting-started.md)。

<details>
<summary><strong>键盘、摄像头与视角控制</strong></summary>

| 输入 | 功能 |
| :--- | :--- |
| 摄像头 | 标定后连续控制手指关节目标 |
| `W A S D` / 方向键 | 沿桌面移动手腕 |
| `Q` / `E` | 下降 / 上升 |
| `Shift` + 移动 | 以四分之一速度精细定位 |
| `G` | 满足位置与接触条件时的可选抓取辅助 |
| `Space` / `R` | 暂停或继续 / 重置任务 |
| 拖动 / 滚轮 | 旋转视角 / 缩放 |
| 手指与手腕滑杆 | 手动调整姿态和位置 |

跟踪丢失时保持最后的关节目标，键盘仍可移动手腕。布局适配小屏幕，操作任务主要面向配备键盘的桌面环境。

</details>

## 系统架构

![DexHCI 控制流程](docs/media/architecture.svg)

摄像头分支估计关键点，经标定转换到掌心局部表示，使用投影阻尼最小二乘匹配目标向量，再通过 One Euro 滤波。键盘分支独立提供手腕平移。

**期望姿态与执行姿态是两个独立状态。** 接触过程中，重定向求解器继续输出关节目标；执行层在 120 Hz 物理步前应用关节限速和接触约束。因此，用户可以继续表达握紧意图，而受阻关节停在物体表面。

抓持包含**固定关节辅助**。DexHCI 是交互原型，尚未验证摩擦力闭合、真实硬件行为或真人任务表现；浏览器优化器也与上游 Sharpa SDK 优化器不同。[架构文档](docs/architecture.md)提供公式、接触与释放规则、源码模块对应关系。

## 评测

评测分别考察**数值拟合**、**时序跟随**和**真实图像映射**。距离指标为 **16 组三维向量的 RMSE**，单位为毫米，使用求解器返回关节角重新计算。

**数值拟合：384 个合成可达姿态**

| 求解协议 | 中位数 ↓ | P95 ↓ | 最大值 ↓ |
| :--- | ---: | ---: | ---: |
| 冷启动，7 次迭代 | 24.620 | 46.506 | 59.394 |
| 单次调用，28 次迭代 | 1.942 | 2.609 | 10.065 |
| 连续 4 次更新，每次 7 次迭代 | 0.323 | 0.830 | 12.357 |

在关节范围内均匀采样，再用同一正向运动学生成目标。连续更新会在每次调用间刷新先验，与单次 28 迭代并不等价。这是数值压力测试，不能视作人类手型分布。

<details>
<summary><strong>时序跟随与真实图像映射结果</strong></summary>

**时序跟随：40 秒合成轨迹，评估 1,140 帧**

| 阶段 | 中位数（mm） | P95（mm） | 最大值（mm） |
| :--- | ---: | ---: | ---: |
| 原始求解输出 | 0.111 | 3.487 | 8.913 |
| One Euro 滤波后 | 3.521 | 5.665 | 9.577 |
| 关节限速执行后 | 3.523 | 5.680 | 9.577 |

本实验没有物体接触，统计排除了前两秒。滤波抑制噪声的同时，在这条运动轨迹上引入了额外跟随偏差。

**真实图像映射：两张 MediaPipe 示例图片**

以一张张手图片作为标定参考，测试图片的映射目标残差从一次更新后的 **57.751 mm** 降至 60 次更新后的 **30.892 mm**。两张图没有独立 3D 真值，也不是已知同一位受试者；结果混合了识别、标定、手型差异和优化误差，不能据此给出真人跟踪精度。

</details>

**评测范围**：这些实验描述指定输入条件下的实现表现。跨用户准确性、真人任务完成率与端到端摄像头延迟仍待评估。[完整协议、原始表格、接触回归与局限 →](docs/evaluation.md)

安装依赖后，可复现数值实验：

```bash
npm run vendor
npm run analyze
```

结果写入 `research/results/`，参考数据位于 [`docs/benchmarks/`](docs/benchmarks/)。

## 开发

```bash
npm test          # 运动学、标定、键盘输入与缓存恢复
npm run build     # 在 dist/ 中生成静态发布文件
npm run check     # 校验源资产、模块基线、资源包与链接
```

<details>
<summary><strong>浏览器集成验证</strong></summary>

```bash
npx playwright install chromium
npm run test:browser
```

测试会启动本地服务器，对公开图片执行真实 MediaPipe 推理，并验证键盘控制与四种物体的 Rapier 抓放过程，同时检查目标保留、小屏布局和缓存复访。测试无需实体摄像头。Linux 的浏览器系统依赖见[故障排查](docs/getting-started.md#troubleshooting)。

测试已部署站点时，将 `TEST_URL` 设置为以斜杠结尾的完整网址。[Pages 工作流](.github/workflows/pages.yml)通过该方式验收公开部署。

</details>

<details>
<summary><strong>仓库结构</strong></summary>

```text
web/                  浏览器应用与交互界面
  kinematics.js       正向运动学、重定向、映射与滤波
  tracking-worker.js  手部关键点识别与姿态求解
  contact-joints.js   执行关节的接触约束
  pick-place.js       手腕移动、插槽、抓持与放置
  assets/             机器人几何、碰撞数据、模型与字体
scripts/              静态构建、本地服务器与完整性检查
tests/                单元检查、图片样例与浏览器集成
research/             可复现数值评测
docs/                 技术文档、参考结果与展示素材
validation/           资产和模块哈希、发布验证记录
```

修改 `web/` 中的应用源码后重新构建。生成的 `dist/`、`web/vendor/` 与实验输出不进入 Git。

</details>

## 部署

`npm run build` 会在 **`dist/`** 中生成完整静态站点。将其中内容发布到 HTTPS 主机即可，支持 `/DexHCI/` 这样的子目录。Node 服务器仅用于本地开发。

本项目在 `main` 更新后自动发布到 [GitHub Pages](https://gzwsama.github.io/DexHCI/)。首次访问仍需从站点下载资源并初始化引擎；经过校验的浏览器缓存与断点续传可减少重复传输。摄像头帧在本机处理，应用没有画面上传或分析统计接口。

[静态托管、首次启用 Pages 与缓存机制 →](docs/getting-started.md#static-hosting)

## 文档索引

| 资源 | 内容 |
| :--- | :--- |
| [使用指南](docs/getting-started.md) | 环境要求、操作、标定、部署与故障排查 |
| [系统架构](docs/architecture.md) | 求解器、控制状态、接触处理与源码导航 |
| [评测说明](docs/evaluation.md) | 实验协议、可复现测量与结果解释 |
| [第三方声明](THIRD_PARTY_NOTICES.md) | 资产来源、转换记录与依赖许可证 |
| [讲解演示](https://genwm.cn/sharpa/presentation-20261205/preview.html) | 交互设计与重定向原理的图文讲解 |
| [更新记录](CHANGELOG.md) | 已发布版本与变更 |

## 参与贡献

欢迎改进标定、遮挡处理、交互设计、浏览器兼容性与可复现评测。修改行为时，请附上最小复现步骤以及相关几何或交互测量。可从[贡献指南](CONTRIBUTING.md)开始，或[提交 Issue](https://github.com/GZWSAMA/DexHCI/issues/new/choose)。

### 项目贡献者

- [<img src="https://avatars.githubusercontent.com/u/87168098?s=64" width="28" height="28" alt=""> **Zheng Geng**](https://github.com/GZWSAMA) — 维护者
- [<img src="https://avatars.githubusercontent.com/u/321021274?s=64" width="28" height="28" alt=""> **chenhanning2026**](https://github.com/chenhanning2026) — 共同贡献者 · [邮箱](mailto:chenhanning2026@ia.ac.cn)
- [<img src="https://avatars.githubusercontent.com/u/205317756?s=64" width="28" height="28" alt=""> **Daybreak-css**](https://github.com/Daybreak-css) — 共同贡献者 · [邮箱](mailto:chenshushen22@mails.ucas.ac.cn)

[贡献者记录](AUTHORS.md) · [GitHub 原生贡献记录](https://github.com/GZWSAMA/DexHCI/graphs/contributors)

## 引用

在研究或教学中使用 DexHCI 时，请通过 [CITATION.cff](CITATION.cff) 或 GitHub 的 **Cite this repository** 功能引用软件。为便于复现，请同时注明使用的版本或提交编号。

## 致谢与许可

本项目使用 [Sharpa 机器人资产与重定向配置](https://github.com/sharpa-robotics/sharpa-vision-retargeting-sdk)、[MediaPipe](https://github.com/google-ai-edge/mediapipe)、[Three.js](https://threejs.org/)、[Rapier](https://rapier.rs/) 与 [1€ Filter](https://gery.casiez.net/1euro/) 的相关成果。DexHCI 是独立项目。

项目代码使用 **[Apache-2.0](LICENSE)** 许可证。模型、字体、图片与依赖保留上游许可证和声明，完整信息见[第三方声明](THIRD_PARTY_NOTICES.md)。
