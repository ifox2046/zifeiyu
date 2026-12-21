# 子非鱼 · Zifeiyu

> *「子非鱼，安知鱼之乐？」* —— 《庄子·秋水》
>
> 融合《人间世》不材之木、《逍遥游》五石之瓠与坐忘之境——**一幅水墨画卷、三处境地**的纯本地、零焦虑、反效率东方数字江湖 PWA。

[中文](#中文说明) | [English](#english)

> **姊妹项目**：三境中的「忘」源自独立项目 [**忘川笔记 · Lethe Notes**](https://github.com/ifox2046/lethe-notes)，只想用忘川的话可以直接去那边。在线体验：[大陆入口](https://lethe-notes.netlify.app) · [海外入口](https://lethe-notes.vercel.app)

---

## 中文说明

### 三境空间架构（忘 · 栖 · 游）

无传统 App 底部 Tab 栏，仅于画卷顶部悬浮一枚水墨汉字切换器 **「忘 · 栖 · 游」**，宣纸淡入淡出流转三境：

1. **忘（忘川笔记）—— 处理过去**
   - 极简宣纸写字，严禁文件夹、标签、搜索、回收站与导出。
   - **四阶段风化引擎**（1 日初落墨 → 3 日去功利化 → 7 日意象坍缩 ≤20 字 → 30 日彻底蒸发留白；Debug 模式 1 天 = 1 分钟）。
   - **全链路反执念惩罚**：拦截桌面端与移动端复制/剪切，以及单篇回望超过 3 次；触发即原地墨尘消散并强制坍缩至 Stage 3。
   - 零 API 默认内置 **96 句庄子与山水意象残句库**（四心境自动呼应避重）。
2. **栖（电子栎树）—— 安放当下**（首次默认落脚处）
   - 确定性水墨古栎（`mulberry32`），离线越久反而悄悄长粗、长歪；10 秒内密集点击超过 5 次触发 **30 秒闭目休眠**。
   - 保留「匠石量材」「试以斧斤」（世俗有用度恒为 `0%`）、「执念挂签」（纯预设，微风中渐淡化叶归土）与「树下小憩」模式，寿元与树荫收进左上角朱印「散木之荫」。
   - **后台无用生态**：十二时辰/离屏时长/电量（降级兼容）赛博物候 + 内置 **46 组原创庄子式树下辩经**（绝无 Prompt 输入框）。
3. **游（大樽升维）—— 释放想象**
   - 江面浮游五石大葫芦，投入 100 字以内闲念或「随手拾一念」。
   - **双按钮对峙**：「剖之为瓢」（实用主义分析陷阱——触发大葫芦水墨裂纹与碎裂沉水动效 + 冷幽默报错） vs 「系腰浮游」（按 **山海奇观 / 荒诞装置 / 江湖漫游 / 异界制度** 四维放大十倍，生成「浮游笺」与动态四字朱印）。
   - 零 API 内置 **44 组原创结构化升维模板**；江面仅留最近 **7 只**漂流葫芦，超量后最早的自然顺流漂出（反囤积）。

### 三条跨境诗意联动

- **落叶归根（忘 → 栖）**：忘川中有笔记彻底蒸发，或因执念过重被强制消散后，下次切入「栖」时古栎自动飘落一阵墨色栎叶，微增寿元树荫，并浮现：`岸边有旧念随水而去，化作树下新叶。`
- **顺水入樽（忘 → 游）**：忘川写字区提供次级动作「入樽」，点击后文字不存忘川，顺水滑入「游」自动填入并直接触发「系腰浮游」升维。
- **江湖余韵（游 → 栖）**：在「游」中击碎葫芦或放流「浮游笺」后，切回「栖」时低语区会轻描淡写提及上游异象。

### 统一底层体验

- **四款 WCAG AA 东方纸境**：**生宣**（`#F7F5F0`）、**夜宣**（`#1C1E1F`）、**竹青**（`#EDF2EE`）、**旧笺**（`#EFE8D8`），叠加程序化宣纸纤维噪点纹理，支持 **跟随系统自动入夜** 与 `<meta name="theme-color">` 同步。
- **纯 Web Audio API 跨境声景（1.2s Crossfade）**：零外部音频文件，默认静音；开启后在 忘（轻流）· 栖（微风/古琴/细雨/远钟）· 游（江波与碎裂/入水音效）之间平滑过渡。
- **统一「拓印」3:4 明信片导出**：在「栖」与「游」均支持一键导出 `1200×1600` 高清水墨 PNG，统一落款 `子非鱼 · 安知鱼之乐`。
- **极低算力与 PWA 离线安装**：切至后台自动暂停 Canvas `requestAnimationFrame` 与 LLM 轮询；内置 `vite-plugin-pwa`，支持手机浏览器一键「添加到主屏幕」。

### 快速开始（零 API 开箱即玩）

```bash
npm install
npm run dev      # 本地开发
npm test         # 运行全套单元测试 (Node 22+)
npm run build    # 构建纯静态 Web + PWA 产物 (dist/)
npm run preview  # 预览生产包与 PWA
```

### 统一 BYOK / 本地 Ollama 配置（可选）

点击右上角 **「设置」→「统一 BYOK 大模型」**，一次配置即可同时解锁三境 AI 引擎（配置仅存本地 `localStorage`）：

- **OpenAI / 国内兼容中转站**：填写 `Base URL`、`API Key` 与 `Model Name`（可点击「拉取模型列表」自动获取）。
- **本地 Ollama（完全私密、免 Key）**：点击「填入 Ollama 示例」自动填充 `http://localhost:11434/v1`；浏览器端访问前请开启跨域：
  ```bash
  # macOS / Linux
  OLLAMA_ORIGINS="*" ollama serve

  # Windows PowerShell
  $env:OLLAMA_ORIGINS="*"; ollama serve
  ```

### 部署（Vercel / Netlify）

仓库已内置 [vercel.json](vercel.json) 与 [netlify.toml](netlify.toml)，纯静态产物直接部署即可国内直连流畅访问：
- **Build Command**: `npm run build`
- **Output Directory**: `dist`

---

## English

### Three Realms in One Ink Scroll (**忘 · 栖 · 游**)

**Zifeiyu (子非鱼)** is a local-first, zero-framework, anti-efficiency Eastern ink-wash PWA uniting three Zhuangzi-inspired digital realms under a single floating ink-seal switcher:

1. **忘 · Lethe Notes (Past)**: Ephemeral Xuan-paper writing with 4-stage irreversible weathering (Day 1 → 3 → 7 → 30), full-chain anti-obsession copy/re-read penalties, and 96 built-in Zhuangzi & shanshui poetic remnants.
2. **栖 · Digital Oak (Present — Default Realm)**: Deterministic `mulberry32` crooked oak with offline natural growth, 30-second anti-disturbance sleep cooldown, dissolving preset burden charms, 12-Shichen cyber-phenology, and 46 local under-tree dialogues (zero prompt box).
3. **游 · Dazun Gourd (Imagination)**: Floating 5-dan giant gourd on an ink river. Confronting actions: **Shatter into a Ladle (剖之为瓢)** (utilitarianism trap with ink crack/shatter physics) vs **Float Across Rivers (系腰浮游)** (10× surreal elevation across 4 dimensions using 44 local templates or BYOK LLM at `temperature: 1.0`, keeping only the latest 7 drifting gourds).

### Cross-Realm Poetic Linkages
- **Falling Leaves Return to Roots (忘 → 栖)**: Dissolved/evaporated Lethe notes trigger an extra shower of ink leaves and quiet reflection upon returning to the Oak.
- **Drift into the Gourd (忘 → 游)**: Secondary action **入樽** glides your draft straight out of Lethe into Dazun for immediate elevation.
- **Ripples Downstream (游 → 栖)**: Shattering or floating a gourd subtly echoes in the Oak's quiet whispers when you return.

### Unified Core & PWA
- **4 WCAG AA Paper Themes**: Xuan (`#F7F5F0`), Night Ink (`#1C1E1F`), Bamboo (`#EDF2EE`), Antique (`#EFE8D8`) with auto-night system sync.
- **Global Web Audio Soundscape**: 1.2s GainNode crossfades across realms (zero external audio files).
- **Unified 3:4 High-Res Postcard Export (`1200×1600` PNG)** for both Oak and Dazun.
- **Single BYOK Config** (OpenAI-compatible / local Ollama) unlocks all 3 realms simultaneously, with zero-API local fallbacks out of the box.
- **PWA Offline Ready**: Powered by `vite-plugin-pwa`, deployable as static files to Vercel or Netlify.

```bash
npm install
npm run dev
npm test
npm run build
```

---
## 许可证 · License
[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)
本项目采用 [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE)：除 Anthropic, PBC 及其关联方、代表其行事的人员、爬虫与训练/评测流水线外，任何人均可按 MIT 式条款使用、复制、修改、分发与销售本项目；Anthropic 不获任何权利，文本与数据挖掘权利明确保留。本许可证为源码可见（source-available）许可，并非 OSI 认证的开源许可证。第三方依赖与字体仍遵循其各自的许可证。
Licensed under the [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE): MIT-style permissive terms for everyone except Anthropic, PBC (its affiliates, personnel acting on its behalf, crawlers, and training/evaluation pipelines), which receives no rights whatsoever; all text-and-data-mining rights are reserved. This is a source-available license, not an OSI-approved open source license. Third-party dependencies and fonts remain under their own licenses.
