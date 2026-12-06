<p align="center"><img src="docs/media/hero.png" alt="DexHCI：基于视觉重定向的灵巧手人机交互仿真平台" width="100%"></p>

<h3 align="center">用手表达姿态，用键盘掌控空间。</h3>

<p align="center"><a href="https://gzwsama.github.io/DexHCI/"><b>GitHub Pages 在线体验 ↗</b></a> · <a href="https://genwm.cn/sharpa/">备用体验入口</a> · <a href="README.md">English</a> · <a href="docs/evaluation.md">定量分析</a> · <a href="https://genwm.cn/sharpa/presentation-20261205/preview.html">讲解 PPT</a></p>

**DexHCI** 是一个开源的浏览器灵巧手人机交互平台：普通摄像头识别手型，将连续动作映射到 Sharpa Wave 的 **22 个关节**；键盘独立控制手腕的 **3 个平移自由度**。从插槽抓起立柱，再放进中央篮子，让手型表达、空间定位和物理反馈形成完整交互。

<p align="center"><img src="docs/media/pick-place.gif" alt="侧向手掌抓起立柱并放入篮子" width="900"><br><sub>真实浏览器仿真，使用程序驱动输入展示操作流程；不是真人摄像头录像。</sub></p>

## 核心设计

- **连续重定向**：21 个视觉关键点 → 16 组目标向量 → 22 个关节角，各手指独立表达。
- **输入分工明确**：键盘定位手腕，摄像头控制手型，手腕朝向固定。
- **接触限制执行**：握紧后受阻关节停止继续闭合，期望目标仍更新；张开与自由关节继续响应。
- **容易理解的任务**：四种竖立物体、导向插槽、固定篮子、对准掌心的提示圈。
- **浏览器本地处理**：摄像头帧不上传；后台准备、校验缓存和分块续传降低重复等待。
- **可复现分析**：提供随机可达姿态、连续运动和真实图像映射的独立实验。

## 开始运行

需要 **Node.js 22+**，推荐近期桌面 Chrome / Edge。

```bash
git clone https://github.com/GZWSAMA/DexHCI.git
cd DexHCI
npm ci
npm start
```

打开 **http://localhost:5173**。首次安装获取锁定版本的依赖，启动时自动构建；手部模型、机器人资产与字体已经随仓库提供，运行时没有外部模型服务依赖。

1. 可先使用手指滑杆体验；识别资源会在后台准备。
2. 点击“开启摄像头”，张开单手、掌面朝向镜头，再点击“开始标定”。
3. 标定成功后保持使用同一只手，分别屈指观察响应。
4. 移动掌心对准物体，握住后先向上拔出插槽，再搬到篮子上方张开放下。

| 输入 | 功能 |
| :--- | :--- |
| 摄像头 | 标定后持续控制手指关节 |
| WASD / 方向键 | 桌面平移 |
| Q / E | 下降 / 上升 |
| Shift + 移动 | 四分之一速度精细定位 |
| G | 满足位置与接触条件时的可选辅助抓取 |
| 空格 / R | 暂停 / 重来 |
| 拖动 / 滚轮 | 旋转视角 / 缩放 |

摄像头需要 **localhost 或 HTTPS**，远程机器的普通 HTTP IP 地址不能直接获得相机权限。部署时发布 `dist/` 即可，详见 [运行与部署](docs/getting-started.md)。

## 技术与边界

<img src="docs/media/architecture.svg" alt="摄像头、重定向、滤波、接触限位、物理反馈的系统架构" width="100%">

网页采用投影阻尼最小二乘求解，不宣称与上游 SDK 的优化器数值等价。抓持带有固定关节辅助，并非纯摩擦力闭合仿真；项目没有控制真实硬件的接口。

384 个运动学可达姿态的 16 向量 RMSE：单帧 7 次冷启动中位数 **24.620 mm**，连续 4 次更新后 **0.323 mm**，后者最大值仍有 **12.357 mm**。40 秒合成连续轨迹的原始求解中位数 **0.111 mm**，滤波后为 **3.521 mm**。两张真实图像的映射测试仍有 **30.892 mm** 残差。

这些分别衡量数值求解、动态跟随与图像目标拟合，不能混称为“真人识别精度”。两张测试图没有 3D 真值，也不是已知同一个人。完整协议、分位数、原始表格和实验局限见 [定量分析](docs/evaluation.md)。

```bash
npm test
npm run build
npm run check
npm run analyze
npx playwright install chromium
npm run test:browser
```

## 项目贡献者

完整署名见[项目贡献者记录](AUTHORS.md)。

| [<img src="https://avatars.githubusercontent.com/u/87168098?s=96" width="72" alt="GZWSAMA">](https://github.com/GZWSAMA) | [<img src="https://avatars.githubusercontent.com/u/321021274?s=96" width="72" alt="chenhanning2026">](https://github.com/chenhanning2026) | [<img src="https://avatars.githubusercontent.com/u/205317756?s=96" width="72" alt="Daybreak-css">](https://github.com/Daybreak-css) |
| :---: | :---: | :---: |
| **[Zheng Geng](https://github.com/GZWSAMA)** | **[chenhanning2026](https://github.com/chenhanning2026)** | **[Daybreak-css](https://github.com/Daybreak-css)** |
| 项目维护者 | 共同贡献者 | 共同贡献者 |
| [@GZWSAMA](https://github.com/GZWSAMA) | [chenhanning2026@ia.ac.cn](mailto:chenhanning2026@ia.ac.cn) | [chenshushen22@mails.ucas.ac.cn](mailto:chenshushen22@mails.ucas.ac.cn) |

欢迎围绕同用户标定、遮挡恢复、交互提示与用户评估贡献改进。提交前请阅读 [贡献指南](CONTRIBUTING.md)。项目代码使用 [Apache-2.0](LICENSE)，第三方资产保留各自授权与来源，见 [第三方声明](THIRD_PARTY_NOTICES.md)。
