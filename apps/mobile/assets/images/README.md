# Onboarding 开发素材

onboarding-portraits.png 是本轮生成的 3 列 × 2 行、六位虚构成年人的人物联系表，用于用户给定 onboarding 参考的开发预览。Portrait 组件在渲染时选择对应区域，不修改原图。正式角色素材、运营审核与图片权限系统在后续阶段接入；该素材不代表已发布角色或已购买照片。

`startup-wordmark.png` 是原生启动屏本地字标（透明 PNG，1024×320），使用 Liberation Sans Bold 绘制 TEMPTA。背景色由 expo-splash-screen 插件配置为 #111112，不从网络下载。

`me-background.webp` 是用户于 2026-12-06 提供的 girl_2.webp 原文件（1500×2667，141304 字节，未重新压缩），由 Me 页与 React 启动加载页共用。素材随前端更新打包，不上传 Supabase、不依赖角色目录或远程图片链接。原生启动屏仍使用上述字标；照片显示在其后的 React 加载页。

`onboarding-welcome.webp` 是 2026-12-06 从当前已发布 Discover 角色 Luna 封面选择的欢迎页素材，原文件复制、未重新压缩（196394 字节，SHA-256 2813742c07455f38c7dac843ceb7fced846872c8679d0a2937f2b09ec630cf08）。引导 splash/welcome 两步共用该本地图片，通过布局上移以保留脸部；新用户无需匿名会话、远程目录或签名 URL 即可显示。共享引导字标统一为 TEMPTA。

## Discover character photos throughout onboarding

The remaining onboarding backgrounds and blurred photo teaser use these current published Discover covers, copied on 2026-12-06 without recompression. They are bundled locally and do not request a character catalog, session or signed Storage URL during onboarding. Profile uses Mei; interests Ava; favorites Sofia; goals Isla; match Ruby; offer Sofia with a Ruby teaser. Welcome retains Luna. The original contact sheet remains available for other existing app fallbacks but is no longer rendered by onboarding.

- `onboarding-ava.webp`: Ava (95146 bytes, SHA-256 `207b6feb051e4e6d331a5cb20c60c70e5fe4f9618f4b5c27deeb07d36c3dee99`).
- `onboarding-mei.webp`: Mei (173542 bytes, SHA-256 `a3612a23ddafc7ffe0e3a2850e69aa5c14656bf4bc381a894b67c0c85a6e6e58`).
- `onboarding-isla.webp`: Isla (200308 bytes, SHA-256 `3ccd13b41ce9817e7c3a6160a3a71fb715a3d68fbde955960fb713395fe58ca3`).
- `onboarding-ruby.webp`: Ruby (108196 bytes, SHA-256 `feebeedc08ba0b5f03f05daa8bbb8ed6564be724f476a1b34ec1fc3a14aa9471`).
- `onboarding-sofia.webp`: Sofia (83568 bytes, SHA-256 `1cead0a87de30f71f80c2112d538774bcdc02a3d8533f473d1b1e97e4fbec684`).
