# transcriber — 视频转录

- **阶段**：Phase 1（Day 4–8，collector 的支撑）
- **优先级**：P0
- **复用策略**：复用（`faster-whisper`/`whisper.cpp` + `yt-dlp` + `youtube-transcript-api`）
- **依赖**：core、subprocess
- **被依赖**：collector

**职责**
- 视频 → 下载音频（yt-dlp，或优先拉 YouTube 现成字幕）→ 语音识别 → 带时间戳文字稿
- 异步处理；单视频 < 2 小时；支持中英文混合
- 成本档位：本地 Whisper（默认，零外发）或云端 ASR（可选）

**对外契约（DSH 工具/服务）**：`transcribe(videoUrl)` → 文字稿 + 时间戳

**关键文件（待建）**
```
src/
├── whisper.ts       # 本地 Whisper 封装（faster-whisper / whisper.cpp）
├── download.ts      # yt-dlp 音频下载
├── subtitles.ts     # youtube-transcript-api 字幕直取（零成本首选）
└── index.ts         # 工具注册 + 异步队列
```

**复用来源**：[faster-whisper](https://github.com/SYSTRAN/faster-whisper)、`whisper.cpp`、[yt-dlp](https://github.com/yt-dlp/yt-dlp)、`youtube-transcript-api`

**验收**：转录 WER < 15%；1 小时视频转录 < 10 分钟。

> 边界：transcriber 只负责「视频→文字」，不做理解与蒸馏（那是 distiller 的事）。
