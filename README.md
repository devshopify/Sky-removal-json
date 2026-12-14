# Shopify 资源搬迁分析

把 A 站点的某个 JSON 搬到 B 站点之前，先看清楚它到底牵出了哪些文件。

选中 A 站的一个模板 JSON，工具会顺着 Shopify 的引用结构展开 `template → section → snippet`，
连同它们引用的 CSS / JS / 图片一起列出来，逐个检查 B 站是否已有；
图片可以从你的 CDN 地址直接下载打包。最后给出一个可勾选的表格，确认后才动文件。

**纯前端运行**：所有解析都在浏览器里完成，主题文件不会上传到任何服务器。

## 在线使用

构建产物是纯静态文件，部署到任意静态托管即可（Vercel / Netlify / GitHub Pages / 对象存储）。
打开网址就能用。

操作手册（带界面功能标注图）：**https://devshopify.github.io/Sky-removal-json/docs/**
源文件在 `docs/`，构建时会自动复制到 `dist/docs`。

## 本地运行

```bash
npm install
npm run dev        # 开发模式 http://localhost:5173
npm run build      # 产出 dist/
npm run preview    # 预览构建结果
```

## 使用步骤

1. **载入 A 站**：点「选择主题文件夹」，或在卡片里拖入主题的 zip。
2. **载入 B 站**：同上。Chrome / Edge 会询问是否允许写入，允许后可直接把文件写进 B 站目录；
   不允许（或拖的是 zip）时，执行结果会打包成一个增量 zip 给你。
3. **填图片来源地址**：例如 `https://es.dreametech.com/cdn/shop/files/`。
   JSON 里 `shopify://shop_images/a2-bg.jpg` 会拼成
   `https://es.dreametech.com/cdn/shop/files/a2-bg.jpg` 然后下载。
4. **选入口 JSON**：左侧列表点选，或搜索框输入路径回车。
5. **看表格、勾选、执行**：缺失和待下载默认勾上，冲突默认不勾（避免误覆盖）。

想看效果可以在首页点「载入示例」。

## 分析范围

默认覆盖 liquid、媒体、样式和脚本：

| 类型 | 处理方式 |
| --- | --- |
| **liquid**（section / snippet / layout） | 顺着 `{% render %}` `{% section %}` 递归展开，逐个比对 B 站 |
| **样式 / 脚本** | `{{ 'x.css' \| asset_url \| stylesheet_tag }}`、`script_tag`、`page_css` 字段、CSS 里的 `url(...)` 都会识别，命中的 CSS / JS 一起纳入比对 |
| **媒体** | `shopify://` 协议的引用（`shop_images` / `files`）进下载清单；HTML / settings 里直接写的相对路径 `/cdn/shop/files/xxx.webp` 同样识别并下载；`videos` 只列清单不下载（见下文）；A 站 `assets/` 里有同名文件的走文件比对 |

`https://cdn.shopify.com/...` 这类带完整地址的图片本身就能跨站访问，不进下载清单，
只在「其他外部引用」里列出来备查。

`page_css` 字段存的是不带扩展名的样式名，支持分号分隔多个：

```
"page_css": "product-s9-pro"                  → product-s9-pro.css
"page_css": "product-s9-pro; product-s9-diff" → product-s9-pro.css + product-s9-diff.css
```

入口 JSON 自身始终在清单里。

## 结果状态

- **缺失** —— B 站没有，需要搬迁（默认勾选）
- **待下载** —— `shopify://shop_images/...` 引用的图片，执行时按 CDN 地址下载并打包
- **冲突** —— B 站有同名文件但内容不同（大小 + SHA-256 判定），默认不勾
- **已存在** —— 内容完全一致，不需要动
- **仅展示** —— 视频，只列名字不下载，行尾可「复制视频文件名」到后台搜索

另有单独列出、不自动处理的：CDN 完整地址、App 嵌入块、外部链接、
`{% render some_var %}` 这类动态引用。

## 执行后拿到什么

- **B 站目录已授权写入**：文件直接写进去，并自动重新扫描 B 站。
- **拖的是 zip / 未授权写入**：生成 `主题文件-<模板名>-<时间戳>.zip`，解压覆盖到 B 站主题根即可。
- **图片单独打包**：解压后把文件上传到 B 站后台 **Files**，保持同名，
  JSON 里的 `shopify://shop_images/xxx.jpg` 就会直接生效。
- **视频不打包**：只给出清单和文件名，需要人工在后台 Files 里按名字找到后处理。

导出 ZIP 名称填了自定义值时，图片包直接用它，主题包加类型后缀区分：

| 包 | 文件名 |
| --- | --- |
| 图片 | `<自定义名>.zip` |
| 主题文件 | 只有这一个包时用 `<自定义名>.zip`，与其它包同时存在时用 `<自定义名>-主题文件.zip` |

## 浏览器要求

| 功能 | Chrome / Edge | Safari | Firefox |
| --- | --- | --- | --- |
| 选择文件夹 | ✅ | 部分版本 | ❌ |
| 拖入 zip | ✅ | ✅ | ✅ |
| 直接写回目录 | ✅ | 部分版本 | ❌ |

不支持目录选择的浏览器会自动降级为 zip 模式。

## 部署到 GitHub Pages

线上地址：**https://devshopify.github.io/Sky-removal-json/**

GitHub Pages 在 Free 计划下只支持公开仓库，所以这个仓库是 public 的（业务仓库和 `data/` 都已 gitignore）。

更新线上版本只要一条命令：

```bash
npm run deploy:gh
```

它做三件事：以 `.env.ghpages` 里的 `VITE_BASE`（当前为 `/Sky-removal-json/`）为 base 构建 → 写入 `.nojekyll` → 强制推送到 `gh-pages` 分支。约 30~60 秒后生效。

改仓库地址的话，设环境变量 `GH_PAGES_REPO` 即可；改子路径改 `.env.ghpages` 里的 `VITE_BASE`。

## 视频：只列清单，不下载

`{{ 'videos/t16ph.mov' | file_url }}` 这类引用，真实地址在 CDN 上是哈希路径
（`cdn.shopify.com/videos/c/vp/<hash>/...`），靠文件名拼不出来，按文件名拼地址只会拿到 404。

所以工具对视频只做两件事：

1. 在「视频」分组里列出来，标 **仅展示**；即使一个都没识别到，这一栏也会保留
2. 行尾提供「复制视频文件名」，把 `videos/xxx.mov` 变成 `xxx.mov`，方便去后台 Files 搜索

搬视频走手工流程：B 站后台 Files 搜文件名 → 下载并上传 → 确认 JSON 里的
`shopify://videos/...` 引用在新站能对上。

> 仓库里的 `scripts/fetch-files.js` 是早期实验脚本（走 Admin API 取真实地址），
> 没有接入界面，也不在正式流程里。

## 开发

```
src/core/           纯逻辑，不依赖 Node 或 DOM
  indexer.js        扫描站点、推断主题根、建索引
  resolver.js       依赖图展开（BFS）
  parsers/          json / liquid / css / js 各自的引用解析
  compare.js        A/B 比对（SHA-256）
  downloader.js     CDN 拼接与并发下载
  fsa-reader.js     两种 IO 实现：File System Access / 内存
src/composables/    状态与流程编排
src/components/     界面
server/node-reader.js  Node 环境下的 IO（跑测试用）
```

核心层不直接碰文件系统，读文件统一走 reader 接口，所以同一套解析逻辑在浏览器和 Node 里都能跑。

```bash
npm test    # 用 test/fixtures 里的 A/B 主题跑断言
```

## 已知边界

- `locales/*.schema.json` 里的翻译 key 不在解析范围内。搬的 section 若用了 `"t:"` 翻译，
  记得同步语言文件。
- `settings_data.json` 这类店铺配置不会被分析。
- JS / CSS 里动态拼接的路径（`'/assets/' + name + '.js'`）抓不到，会归到「未解析引用」，需要人工确认。
- 视频只做清单不下载，见上文。
