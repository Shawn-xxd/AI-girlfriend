# 原生启动屏与首屏准备

采用 Expo SDK 58 官方 expo-splash-screen 58.0.14 和 config plugin；深色底色与 App 一致，本地 TEMPTA 字标，使用官方 180ms 淡出。不设最短展示时间，不新增自定义原生启动框架。模块作用域 preventAutoHideAsync，React 封面完成布局且本地字标解码完成后隐藏原生启动屏，交接到相同背景和字标的 React 准备封面，资源就绪立即进入。更改原生启动资源需要新的 Preview 包，直接覆盖安装，不先卸载。

字标下方显示 160×3 的持续流动加载条。用户反馈按任务完成数推进会停在某个位置、完成后又直接进入，因此改为不确定进度的等待提示：56px 红色短条从轨道左侧外匀速穿过，在右侧外循环返回；每次循环约 1.1 秒，与真实加载耗时无关，不表示百分比，不模拟完成率。

动画复用 Expo 推荐且已安装的 Reanimated 4.7.1，通过 UI 线程的 withRepeat/withTiming 平移运行；准备任务更新不会重启动画。减少动态效果开启时，轨道中央保留静态短条；读屏仅报告正在准备，不报告虚构百分比。离开封面或出现重试页面时取消循环，重试重新挂载等待条。首屏就绪立即进入，不等一轮动画播完，不新增最短等待。原生静态启动资源不变，核对 fingerprint 匹配 build 3 后可热更新；原生启动屏尚未交接给 JS 时不显示动态等待条。

AppStartup 不阻止 Auth、现有加密历史恢复和导航挂载，避免等待流程自身无法开始。返回用户复用现有 owner 分区的 TanStack Query：/me 与角色目录在身份恢复后并行，角色目录与首页共用进行中请求；首张封面使用现有 public cover/native Image 预载队列。查询成功且首张封面就绪后进入；封面预载失败或超过六秒软等待时不再阻挡已经验证的首屏数据。没有封面的角色/空目录使用现有空态，不无限等图。新用户本机引导状态恢复后直接进入 onboarding，显式设计 Preview 也不等后端身份。

聊天列表在同 owner 的 viewer 可用后并行读取，不阻塞首页；前三个聊天头像在首张封面预载完成后再预取，避免抢占首屏图片下载槽。完整历史、相册、私照、钱包不加入启动屏的阻塞条件。进入页面继续使用同一 QueryClient 和新鲜期，不重复初始化游客或创建替代身份。仅接受当前恢复身份的 viewer；已知权限/异常响应不能因为旧缓存而视为就绪，暂时网络失败仍按既有缓存策略处理。

六秒软截止从本次冷启动的准备组件挂载开始计算。正常情况资源就绪立即进入；真实身份/API 请求失败时在准备封面显示简洁的重试/继续页面；仅超过六秒时继续显示加载条，并提供手动继续入口，不显示失败。重试复用进行中请求，重新尝试首张封面；继续只关闭启动提示，页面自身的身份、权限和错误处理仍生效，可以进入有缓存的其他 Tab。之后后台请求成功也可自动完成。失败不会让准备封面永久阻塞 App。

cover prefetch 只增加成功/失败返回值供启动屏判断，没有改变并发数、缓存窗口或下载逻辑；首图预载失败仍保留其失败结果，但作为可选预热不会阻挡已验证的首屏；页面继续通过正常图片组件加载。准备完成后组件卸载，释放查询观察和计时器。切 Tab、从后台回前台不重新展示；杀掉进程后再启动才重新准备。

验证：就绪条件、首次引导、同 owner 缓存、身份不匹配/已知拒绝、首图失败、截止与重试状态；实际 QueryClient 证明启动和页面请求去重及就绪后复用。pnpm check、Web 导出、Preview fingerprint、EAS 构建、IPA 原生模块/资源/runtime 核验。iPhone 冷启动首帧、真实等待时长、淡出、弱网重试/继续、首次引导和原有键盘交互仍需真机验证，不能以导出或编译代替。

字标为本地透明 PNG，1024×320；使用 Liberation Sans Bold 绘制 TEMPTA，深色背景由插件配置。不是远程图片，不依赖网络加载品牌封面。

参考：[Expo SplashScreen](https://docs.expo.dev/versions/latest/sdk/splash-screen/)、[Expo Animation](https://docs.expo.dev/develop/user-interface/animation/)、[Reanimated withRepeat](https://docs.swmansion.com/react-native-reanimated/docs/animations/withRepeat/)、[useReducedMotion](https://docs.swmansion.com/react-native-reanimated/docs/device/useReducedMotion/)、[Apple Launching](https://developer.apple.com/design/human-interface-guidelines/launching)。本次核对当前安装版 expo-splash-screen 的 API/README 与 Expo/Reanimated 官方动画文档。

# Slow startup is not a failed startup (2026-12-01)

The six-second overlay timer is now a soft wait threshold. Pending identity, hydration, routing, viewer and catalog work continues to show the existing loading bar instead of `Unable to load`. A Continue button becomes available after that threshold, without cancelling shared queries or bypassing their normal authorization checks. Once identity, viewer and catalog are valid, cover prefetch is best effort: a failed cover warmup or the elapsed soft wait cannot block entry. Genuine settled session/API failures retain the existing error and retry controls; unauthorized/foreign-owner data is never accepted as a successful startup.

Regression validation covers a request still pending after six seconds followed by success, slow identity/hydration/routing, optional image warmup, and settled authorization/network/response failures. No backend, database, session storage, gesture or native dependency change is included. Native update publication must preserve the existing swipe route and exclude the abandoned Discover grid experiment.

## Bundled character background (2026-12-06)

The React preparation overlay now uses the same user-supplied local WebP as Me, through CharacterBackdrop and the existing Expo Image/LinearGradient dependencies. The image is decorative: no network fetch, added startup delay, new preparation dependency or wait for image decoding. The existing wordmark readiness, query hydration, animated indeterminate progress, reduced motion, retry and Continue behavior remain unchanged. The native expo-splash-screen configuration remains the installed black/wordmark screen; the photograph appears after the existing native-to-React handoff. This allows the loading-page background change through the compatible Preview update without claiming the installed native splash changed.
