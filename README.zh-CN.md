# szViewer

[한국어](README.md) · [English](README.en.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

## 安装和自动更新

运行 [Windows x64 安装程序](https://github.com/dev-zerosky/szViewer/releases/latest/download/szViewerSetup.exe)。通过 Velopack 安装后，应用会在启动后及每隔 4 小时检查 GitHub 上的最新正式版本。下载的更新将在下次启动时生效。开发版和未安装的版本不会自动更新。

一款基于 Electron 的 Windows 图片查看器。图片列表和快捷键的设计参考了 [szPlayer](https://github.com/dev-zerosky/szPlayer)。

## 快速开始

已安装依赖时，双击 `start.cmd` 即可启动。首次配置时，请先安装 Node.js 22.12+ 和 npm，再依次运行 `npm ci` 和 `npm start`。

将图片、文件夹、ZIP 或 CBZ 压缩包拖入窗口。支持 JPG、JPEG、PNG、GIF、WebP、BMP、AVIF、ICO、SVG、APNG、TIFF、TIF、PSD、ASE 和 ASEPRITE。打开文件夹时只读取当前目录中的图片。压缩包最大为 512 MB，每张图片须小于 100 MB。

TIFF 显示第一张图片，PSD 显示文件中保存的合成图像，不支持编辑图层。TIFF 和 PSD 预览最多支持 5000 万像素。

## Aseprite

合成可见图层后，按原始帧时长自动播放。按 **Space** 播放或暂停，按 **[ / ]** 逐帧切换，按 **Shift+Space** 切换文件幻灯片放映。

按 **P** 切换像素平滑，按 **B** 切换透明棋盘格。按 **3 / 4 / 5 / 6** 放大至 2、4、8、16 倍。暂不显示瓦片地图，部分特殊混合模式按正常模式合成。

## 语言

**右键 → 语言**，可选择韩语、英语、日语或简体中文。切换语言立即生效，当前图片保持打开，下次启动时会沿用所选语言。首次启动时使用 Windows 首选语言列表中的第一种语言。所有中文变体均显示为简体中文，其他不支持的语言则显示为英语。

## 操作

- **Ctrl+O** 打开图片，**Ctrl+W** 全部关闭，**F1** 查看快捷键。
- 按 **Ctrl+P** 打开图片列表，可设置是否自动添加同一文件夹中的图片。**Delete** 仅从列表移除图片，保留原文件。
- 按 **← / →** 或 **PgUp / PgDn** 切换上一张和下一张。
- 滚动鼠标滚轮缩放，拖动平移。按 **1 / 2 / 3** 切换至 50%、100%、200%。按 **F** 适应窗口，按 **R** 顺时针旋转 90°。
- 按 **Space** 开始或暂停幻灯片放映，每 3 秒切换一张。按 **Enter** 或双击切换全屏。

- **Home / End** 跳到第一张或最后一张。按 **T** 切换窗口置顶。
- **Shift+R** 向左旋转，**H / V** 水平或垂直翻转。**Ctrl+C** 按当前方向复制完整图片，保留原文件。
- 按 **I** 查看分辨率、文件大小和 EXIF 拍摄信息。按 **Ctrl+E** 在资源管理器中选中图片或所在压缩包。
- **Delete** 仅从列表移除。**Ctrl+Delete** 经确认后将原文件移到回收站。无法删除压缩包内的图片。

## Windows 文件关联

启动时，szViewer 会为当前用户注册为上述 15 种图片格式的候选默认应用。ZIP 和 CBZ 的关联保持不变。按 **Ctrl+Shift+D** 打开 Windows 默认应用设置，搜索 szViewer 并为所需的扩展名选择该应用。在提示中选择“稍后”，本次运行期间将不再提示。

在文件资源管理器中双击已关联的图片，会在现有窗口中打开。开发环境的设置保存在 `.runtime/profile`。移动项目后，请在新位置运行 `start.cmd`，以更新已注册的 Electron 路径。

本应用在 AI 的协助下开发完成。
