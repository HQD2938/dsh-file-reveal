# dsh-file-reveal

Open local files from [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) chats, including existing Markdown links like `[photo](file:///Users/example/old%20photo.jpg)`. No changes to messages or agent instructions are needed.

This dependency-free plugin uses the standard `dsh.bundle` manifest. The macOS file-link flow was tested on **DSH Desktop 0.4.0-rc.1**. The original Windows release was tested on **0.2.0-rc.2**.

中文说明在下方：[中文](#中文).

## What it does

| Action | Result |
| --- | --- |
| Click on macOS | Open a common document, image, media or model with its default app. Reveal folders, programs and unfamiliar types in Finder. |
| `Option` + click on macOS | Reveal in Finder |
| Click on Windows or Linux | Reveal in the file manager |
| `Alt` + click on Windows or Linux | Open with the system default app |
| Right-click a local link in DSH 0.4 | Show the DSH file menu with actions such as reveal and copy path |
| `Ctrl` / `⌘` + click | Keep DSH's native behaviour (sidebar preview / new tab) |
| Hover | Pointer cursor + dashed underline; native tooltip explains the shortcuts |
| Relative path (e.g. `research/preview/x1.png`) | Resolved against the **current session's working directory** |
| Host fails to open a file | A toast explains why |
| Small folder icon in the session header | Toggle the feature on/off (state in `localStorage`); hidden automatically when native desktop APIs are unavailable |

Recognised tokens: Windows absolute paths (`D:\...`), UNC paths (`\\server\share\...`), POSIX absolute paths, `file:///` URLs, and paths with `:42` / `#L24-L30` line anchors. Wrapping quotes, brackets and CJK punctuation are stripped. Inline code, file-mention buttons and local-file links inside the chat region are handled; `pre` code blocks and the composer are deliberately left alone.

## How it works

- The plugin delegates native actions to the Host through `desktopFiles.open` on DSH 0.4 or `session.openWorkspacePath` on older builds. Both use the Host's path verification. The DSH context menu provides file actions when available.
- Local `file:///` URLs are decoded once. POSIX separators, spaces, Unicode, and escaped punctuation survive. Web links and `file://server/…` destinations are left to the existing UI.
- Relative tokens are resolved against the session `cwd` (from the session snapshot). Absolute tokens resolve to themselves.
- The browser half is a hand-written DSH client module (`window.__ModuleLoader__.load({ id, factory })`), so no bundler is involved. It only does DOM event delegation on the conversation region and registers one 24 px header button in the `conversation.session.header.utilities` slot.

## Requirements

- A DSH **desktop** build with native file actions.
- No npm dependencies, no build step, no network access.

## Install

With the DSH CLI (replace `HQD2938` with this repository's owner, and `desktop` with your profile name if different):

```sh
dsh plugin --profile desktop add github:HQD2938/dsh-file-reveal
```

From a local checkout:

```sh
git clone https://github.com/HQD2938/dsh-file-reveal.git
dsh plugin --profile desktop add /absolute/path/to/dsh-file-reveal
```

Desktop GUI: Plugins → Add plugin → paste the GitHub spec or the local path. Restart or refresh the page if the header icon does not appear immediately.

## Limitations

- Only paths inside the **conversation region** are handled (`[data-conversation-region="chat"]`); `pre` code blocks and the composer are ignored on purpose, to avoid interfering with selection/editing.
- Bare filenames in inline code (e.g. `README.md`) are ignored unless an explicit link provides the destination — otherwise prose like `package.json` or `ctx.foo` would trigger false positives.
- Relative paths need a session working directory; gestures pass through if it is unavailable.
- The page structure (`data-conversation-*` attributes, header slot names) may change across DSH versions; re-check the selectors after a major upgrade.
- Opening/revealing depends on a desktop host; on remote or headless deployments the header icon hides and gestures pass through. Links from sessions running on a different host stay with DSH on 0.4.

## Development

```sh
node --check lib/index.js
node --check lib/client.js
node --test test/parse.test.mjs
```

```
dsh-file-reveal/
  package.json          # dsh.bundle.patch + dsh.client (platform: web)
  cordis.patch.yml      # inserts the plugin row into the profile composition
  lib/index.js          # host half: empty on purpose (the host already owns the native APIs)
  lib/client.js         # browser half: hand-written DSH client module, zero deps, no build
  test/parse.test.mjs   # path, gesture and Host integration tests with stubs
```

## Privacy

The plugin performs no network requests, has no telemetry, and never reads credentials. It only inspects rendered conversation text in the page and forwards the clicked path through DSH's native file APIs.

## License

MIT

---

# 中文

可以直接点击历史对话里的本地链接，例如 `[照片](file:///Users/example/old%20photo.jpg)`。无需改写消息或添加全局指令。

本插件使用标准 `dsh.bundle` 清单。已在 **macOS 版 DSH Desktop 0.4.0-rc.1** 实测旧消息的本地文件链接。原版在 **Windows 版 0.2.0-rc.2** 上验证过。

## 行为

| 操作 | 结果 |
| --- | --- |
| Mac 单击 | 用默认应用打开常见文档、图片、影音及模型。文件夹、程序和未识别类型在 Finder 中显示 |
| Mac 按住 Option 单击 | 在 Finder 中显示 |
| Windows 或 Linux 单击 | 在文件管理器中定位并选中文件 |
| Windows 或 Linux 按住 Alt 单击 | 用默认应用打开 |
| 在 DSH 0.4 里右键单击本地链接 | 使用原生文件菜单显示文件位置或复制路径 |
| `Ctrl` / `⌘` + 单击 | 保留 DSH 原有行为（侧栏预览 / 新标签等） |
| 悬停 | 手型 + 虚线下划线；原生 tooltip 说明用法 |
| 相对路径（如 `research/preview/x1.png`） | 用**当前会话的工作目录**解析为绝对路径 |
| 主机打开失败 | 底部 toast 说明原因 |
| 会话头部的小文件夹图标 | 开关本功能（状态存 `localStorage`），桌面能力不可用时自动隐藏 |

识别范围：Windows 绝对路径、UNC、POSIX 绝对路径、`file:///` URL，以及带 `:42` / `#L24-L30` 行号后缀的路径；行内代码外的引号/括号/中文标点会自动剥离。代码块（`pre`）和输入框不处理。

## 安装

```sh
# 用 DSH CLI（HQD2938 换成仓库所有者；profile 名按需改）
dsh plugin --profile desktop add github:HQD2938/dsh-file-reveal

# 本地源码
git clone https://github.com/HQD2938/dsh-file-reveal.git
dsh plugin --profile desktop add /absolute/path/to/dsh-file-reveal
```

桌面端也可以在「插件 → 添加插件」里粘贴 GitHub 规格或本地路径。装完如果没看到头部图标，刷新一次页面。

## 实现与安全

- DSH 0.4 使用 `desktopFiles.open`，旧版使用 `session.openWorkspacePath`。两者都由主机校验路径并调用系统应用。右键操作使用 DSH 自带的文件菜单。
- 本地文件网址只解码一次，可保留 Mac 和 Linux 路径的斜杠、中文、空格和转义字符。网页和 `file://server/…` 这类远程网址仍由原界面处理。
- 浏览器半片是手写的 DSH client module（`window.__ModuleLoader__.load`），零依赖、零构建；只做对话区的事件委托，并在 `conversation.session.header.utilities` 槽注册一个 24px 图标按钮。
- 不联网、无遥测、不读凭据。

## 限制

- 只处理**对话区**内可识别的路径 token（行内代码、文件提及按钮、本地文件链接）；代码块与输入框不处理。
- 行内代码只有文件名时（如 `README.md`）不处理。链接有明确目标时可识别单独的文件名。
- 相对路径需要当前会话的工作目录。无法取得工作目录时，保留原点击行为。
- 页面结构（`data-conversation-*` 属性、头部槽名）随 DSH 版本可能变化；大版本升级后请回归一次。
- 打开/定位依赖桌面 Host；不支持时隐藏图标，保留原点击行为。DSH 0.4 上远程执行的会话也保留原行为。

## 开发

```sh
node --check lib/index.js
node --check lib/client.js
node --test test/parse.test.mjs
```

## 隐私

不发起网络请求、无遥测、不读取凭据；只检查页面中已渲染的对话文本，并把被点击的路径交给 DSH 原生文件接口。

## 许可

MIT
