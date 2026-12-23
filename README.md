<div align="center">
  <img src="assets/icon.png" width="88" alt="OOPZ 图标">
  <h1>OOPZ for macOS</h1>
  <p>在 Mac 上发起屏幕共享，队友直接在 Oopz 语音频道观看。</p>
  <p><a href="https://github.com/ZiyueW1116/OOPZ-macOS/releases/latest">下载 Apple 芯片版 DMG</a> · <a href="#从源码安装">从源码安装</a> · <a href="#使用方法">使用方法</a> · <a href="#常见问题">常见问题</a> · <a href="LICENSE">MIT</a></p>
</div>

这是基于 [rootphantomer/Oopz_dmg](https://github.com/rootphantomer/Oopz_dmg) 的非官方客户端。它用 Electron 加载 [Oopz 网页版](https://web.oopz.cn/)，在窗口右上角提供一个「共享屏幕」按钮。队友无需安装这个客户端，也无需打开外部链接。

**发起共享需要账号具有 Oopz 屏幕共享权益。** 客户端会向 Oopz 查询可用画质和人数上限，普通会员与屏幕共享权益分开计算。当前只共享画面，频道语音沿用原设置，不传输系统声音。

## 下载安装

[下载 OOPZ 1.5.1 · Apple 芯片版 DMG](https://github.com/ZiyueW1116/OOPZ-macOS/releases/download/v1.5.1/OOPZ-1.5.1-arm64.dmg) · [发布说明和 SHA-256 校验值](https://github.com/ZiyueW1116/OOPZ-macOS/releases/tag/v1.5.1)

**仅提供 Apple 芯片（arm64）安装包。** 构建和实测环境为 Apple M5、macOS 26.5.2（25F84）。这是个人自用项目，不维护其他机型或系统版本的兼容性。没有 Intel 或通用安装包。其他环境请自行[从源码构建](#从源码安装)并按需适配。

1. 退出已运行的 Oopz，双击下载的 DMG。
2. 将 `OOPZ.app` 拖到「应用程序」，推出安装镜像。
3. 在「应用程序」里打开 OOPZ，登录后加入语音频道。

### Tips · 首次打开被 macOS 拦截怎么办？

OOPZ 只有本地临时签名，未使用 Developer ID 签名，也未经 Apple 公证。请先看清弹窗里的提示。

> [!TIP]
> **「无法验证开发者」或「Apple 无法检查是否包含恶意软件」**
>
> 1. 在「应用程序」里双击一次 OOPZ，出现提示后点「完成」或「取消」。
> 2. 确认安装包来自[本项目的 Releases](https://github.com/ZiyueW1116/OOPZ-macOS/releases)，校验通过且你信任此版本后，打开 **系统设置 → 隐私与安全性**。
> 3. 向下滚动，找到 OOPZ 旁的 **仍要打开**（Open Anyway），点击后按提示确认「打开」。以后一般可以直接双击启动。

<details>
<summary>如何校验下载的 DMG？</summary>

如果 v1.5.1 安装包保存在默认的「下载」文件夹中，打开「终端」，粘贴以下命令并回车。

```sh
cd ~/Downloads && echo '3162300e6773fa15795986fd01c4c3ce160c464aed49ccaab57d3e0a568a9f2a  OOPZ-1.5.1-arm64.dmg' | shasum -a 256 -c -
```

看到 `OOPZ-1.5.1-arm64.dmg: OK` 表示文件与发布版本一致。若显示 `FAILED`，请停止安装并重新下载。其他版本请核对对应发布页的 SHA-256。

</details>

如果提示 **「OOPZ.app 已损坏，无法打开」**（is damaged and can’t be opened），请先停止使用这份应用，重新下载 DMG，校验通过后再复制到「应用程序」。如果仍然报错，可以[从源码构建](#从源码安装)。

如果提示 **「将损坏你的电脑」** 或已检测到恶意软件，请停止安装，勿强行打开。各种提示的含义见 [Apple 官方说明](https://support.apple.com/zh-cn/102445)。

## 使用方法

1. 登录 Oopz，双击加入一个普通语音频道。
2. 点击右上角紫色的 **共享屏幕**，在选择器里选定要展示的内容。共享整个屏幕前请留意通知和其他窗口。
3. 按钮变为红色的 **停止共享** 后，队友就可以在你的频道成员卡片上点「观看屏幕共享」。按钮旁显示实际发送分辨率和帧率。
4. 再点同一个按钮即可停止。离开或切换频道时也会停止共享。

| 当前状态 | 点击右上角按钮 |
| --- | --- |
| 未加入语音频道 | 弹窗提示先加入频道，不采集画面 |
| 已在频道，尚未共享 | 检查共享权益，打开画面选择器。取消选择不会发送画面 |
| 正在共享 | 停止采集和推流，并通知频道结束共享 |

在应用内按 `⌘ ⇧ S` 可切换共享，按 `⌘ ⇧ E` 可停止共享。**关闭窗口只会隐藏应用**，共享期间可以从菜单栏托盘选择「停止屏幕共享」。

## 从源码安装

在 Mac 上准备好 Git、Node.js 22.12 或更高版本及 npm，先退出正在运行的 Oopz 客户端。下面以 Apple 芯片为例。

```sh
git clone https://github.com/ZiyueW1116/OOPZ-macOS.git
cd OOPZ-macOS
npm ci --ignore-scripts
node node_modules/electron/install.js
npm run check
CSC_IDENTITY_AUTO_DISCOVERY=false npm run build -- --arm64
codesign --force --deep --sign - dist/mac-arm64/OOPZ.app
codesign --verify --deep --strict dist/mac-arm64/OOPZ.app
open dist/mac-arm64
```

将 Finder 中的 `OOPZ.app` 拖进「应用程序」。上述命令对本机生成的应用进行临时签名，项目没有 Apple 开发者签名或公证。想先从源码运行，可以在依赖安装完成后执行 `npm start`。

如需生成同款 Apple 芯片安装镜像，在安装依赖后执行 `npm run build:dmg`，产物位于 `dist/`。其他架构请自行调整构建参数和签名路径。

本项目与上游沿用相同的应用标识和本地登录分区。请勿同时运行两个版本。应用不自动更新，请从 [Releases](https://github.com/ZiyueW1116/OOPZ-macOS/releases) 下载新版或拉取源码后重新构建。

## 兼容性与实测

- 在 Apple 芯片 Mac 上使用屏幕共享 PRO 权益进行过真实频道测试。通过 H.264 和 VideoToolbox 发送动态测试画面，发送端达到 1920 × 1080、约 60 帧/秒，手机端已验证能在频道内观看。实际帧率会随内容、设备和网络变化。
- macOS 15 及以上优先使用系统选择器。系统选择器不可用时，客户端会要求手动确认要共享的显示器。首次使用请根据 macOS 提示授予相应权限。
- 目前适配 Oopz 网页构建 `009184197aaa7tgk9`。共享功能依赖网页端内部实现，网页更新后可能需要重新适配。未验证 Intel Mac、Ultra 原画和长时间游戏推流的表现。

## 常见问题

**看不到按钮。** 请确认运行的是本项目构建的应用。按钮位于 Mac 窗口标题栏右侧，网页中的商城和会员中心用于管理权益。

**提示没有可用分辨率。** 请在 Oopz 道具商城查看屏幕共享权益。刚开通后可完全退出应用再打开。如果仍无可用档位，客户端会在采集前停止。

**无法采集画面。** 在「系统设置 → 隐私与安全性」中检查 OOPZ 的屏幕录制权限。修改后完全退出再打开。请使用普通语音频道，并先停止观看他人的共享。

**提示网页版本不兼容。** 运行下方的网页兼容性检查。提交 [Issue](https://github.com/ZiyueW1116/OOPZ-macOS/issues) 时请写明系统版本、芯片类型、复现步骤和提示文字。请勿贴出登录凭据、个人信息或未经同意的频道录屏。

## 开发与测试

`main.js` 负责本地标题栏、网页视图和权限。`lib/channel-share.js` 管理按钮、菜单和托盘状态。`preload.js` 使用网页现有的登录会话查询权益、申请发送授权、发布视频并处理观众进入和退出。

| 命令 | 检查内容 |
| --- | --- |
| `npm run check` | 语法、权限、模拟频道和按钮状态 |
| `npx electron scripts/check-share-button.js` | 真实标题栏与模拟频道之间的点击交互，不访问 Oopz |
| `npm run test:smoke` | 离线页重试行为 |
| `npm run test:share-runtime` | 线上网页版本和视频轨道兼容性 |
| `npm run test:share-loopback` | 使用本地动态测试窗口验证 H.264 编解码 |
| `npm run test:fuses` 和 `npm run test:boot` | 打包后检查 Electron 安全开关和应用启动 |

线上兼容性和本机收发测试使用临时分区，不登录、不加入频道、不上传桌面。端到端验证需要有共享权益的账号发起共享，并由另一位频道成员确认能看到动态画面、停止后观看入口消失。

## 致谢与许可

基于 [rootphantomer/Oopz_dmg 的上游源码](https://github.com/rootphantomer/Oopz_dmg/tree/baa42262ec4f1024a3eba37a9b1f14c76043633a) 修改，保留原作者版权声明。项目代码采用 [MIT 许可证](LICENSE)。Oopz 的名称、商标及在线服务归各自权利人所有。本项目与 Oopz 官方无隶属关系。
