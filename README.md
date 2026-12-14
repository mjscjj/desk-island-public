# 桌面小岛

一座浮在桌面上的小岛。点居民聊天，点右边的木牌看心愿和进度。右键点岛可以打开设置、静音、收起小岛或退出。点缩影就能展开。

[免登录下载源码 ZIP](https://github.com/mjscjj/desk-island-public/archive/refs/heads/dev.zip) · [直接玩网页版](https://desk.mindflow.zone/) · [查看菜单和设置截图](https://demo.mindflow.zone/desk-island-slider/)

## 调整小岛大小

网页和 Mac 都可以右键点岛，选「小岛设置」，也可以点心愿板右上角的「设置」。手机上长按岛面就能打开菜单。在「小岛」页拖动「小岛大小」旁的圆点，范围为 30% 到 140%。松手后自动保存，点百分比旁的回转箭头恢复到 100%。各端在本机分别保存。

## 在 Mac 上从源码安装

目前打包脚本支持 **Apple 芯片 Mac**。在终端运行 `uname -m` 应显示 `arm64`。Intel Mac 可以使用网页版。

准备好 Git、Node.js（建议 22.16 或 24 系列）和 npm。下载源码无需登录 GitHub。打包时需要能访问 npm 和 GitHub Releases。

使用 Git 时，在终端依次执行以下命令。下载 ZIP 的用户可以解压后在源码目录里打开终端，直接从 `npm ci` 这行开始。

```bash
git clone --branch dev https://github.com/mjscjj/desk-island-public.git desk-island
cd desk-island
npm ci --include=dev --ignore-scripts
npm run pack:mac
open release
```

在打开的访达窗口里，把「桌面小岛.app」拖到「应用程序」文件夹，双击启动。也可以放在个人的 `~/Applications` 目录。安装后可以关掉终端。

小岛默认贴在当前桌面，普通应用窗口会盖住它。想让它一直显示，可以右键点岛，选择「始终置顶」。再选「贴在桌面」就能切回去。在心愿板右上角点「设置」，打开「小岛」页，也能切换底层和顶层。默认是底层，重启后会记住选择。

- 脚本会下载并校验 Electron，生成本机签名的应用。当前没有做 Apple 公证。
- 安装版自带界面，聊天、生成造物等 AI 功能联网使用 `https://desk.mindflow.zone/api`。无需配置 `.env`、提供模型密钥或另起本地服务。
- 小岛进度保存在本机。Mac 应用和浏览器各用一份存档。

## 更新应用

先右键点岛，选「退出桌面小岛」。用 ZIP 安装的用户可以重新下载并打包。用 Git 安装的用户在上次克隆的 `desk-island` 目录里运行以下命令。

```bash
git pull --ff-only
npm ci --include=dev --ignore-scripts
npm run pack:mac
open release
```

用新应用替换原位置的旧版，再打开。网页版更新后，已安装的 Mac 应用需要重新打包才能用上新界面。
