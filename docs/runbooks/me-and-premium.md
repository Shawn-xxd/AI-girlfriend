# Me 与付费页（2026-11-19）

本轮是移动端页面与现有功能接入。Me 展示匿名用户的真实钱包余额；姓名、称呼沿用本机引导资料，通过独立 updateProfile 操作在引导完成后编辑、保存并恢复。不得更改完成状态、年龄/条款同意、偏好或匿名身份；读写错误不显示保存成功。资料尚不上传给聊天模型，也没有新增语言切换、账号登录或跨设备资料恢复。

付费页统一接入 Me、Discover、聊天与相册的会员/钻石入口。用户确认方案：月 USD 12.99、年 USD 49.99；年方案月均按四舍五入显示 USD 4.17，节省约 68%。权益为不限量聊天、Private photos 入口、全部角色；定期赠钻见下文 2026-12-06 确认方案。用户明确会员私照仍扣钻，不能文案承诺免费解锁全部私照。权益仅是已确认待接入方案，本轮没有启用订阅、发钻、扩权或修改现有额度。

用户确认 App Store Connect 应用、月/年订阅商品、RevenueCat 项目尚未创建，因此付款按钮明确不可用；恢复购买不模拟成功。钻石包价格/数量尚未确定，不编造充值商品。当前只有本地选择计划，不接受客户自报金额、订单、钻石余额或会员标记。真实上线时商品本地化价格与订阅周期必须来自 Apple/RevenueCat offering，当前 USD 为已确认方案展示。

帮助/反馈、隐私和条款通过现有公开配置 EXPO_PUBLIC_SUPPORT_URL、EXPO_PUBLIC_PRIVACY_URL、EXPO_PUBLIC_TERMS_URL 打开 HTTPS 页面。缺少时说明尚不可用，不生成冒充正式法律文件的内容。配置值及正式内容仍待用户准备。

后续支付接入需要：创建 App Store Connect 应用与同订阅组中的月/年商品；创建并关联 RevenueCat；安全环境变量提供服务端密钥/webhook 鉴权，公开 SDK key 可进入移动端；新增验单订单、权益校验与退款事件处理；单独确认匿名身份下跨设备恢复和钻石归属。真实商品以 com.tempta.ai 对应应用为准，不能把当前 com.tempta.ai.preview 的 ad hoc 包视为已可购买。新增原生 SDK 后需按新 fingerprint 重新构建签名包，并在沙盒/TestFlight 验证购买、恢复、续费、退款和重复事件。不会重建现有 Supabase 或 Railway 服务；支付接入可能需要新增数据库迁移及后端接口，本轮均未改动。

验收范围：pnpm check、移动端 iOS 导出和兼容 runtime 的 OTA 发布；真机视觉、键盘、资料保存以及页面导航由更新后的设备验证。不能将页面发布写成真实支付已完成。

2026-11-19 付费页紧凑排版：底部订阅提示、主按钮和 Privacy/Terms/Restore 从滚动容器移至安全区内的独立区域；关闭按钮同样独立固定。图片高度使用可用屏高与字体倍率调整；权益字号、套餐两行布局及段落间距压紧。常规竖屏/字号以一屏展示为目标，小屏和系统大字体保留内容区滚动，不截断权益或缩小字体倍率；主按钮不随内容滚出。仅排版调整，付款仍不可用，价格、权益及一次性赠钻规则保持不变。没有真机视觉验收工具，最终一屏效果需手机确认。

# Me banner visual cleanup (2026-12-06)

The Me membership banner now uses the first available published Discover cover from the same owner-scoped catalog query/cache, replacing the unrelated onboarding artwork. It reuses CharacterAvatar's native image cache and focus-aware cover cropping. Horizontal and bottom gradients blend the portrait into the settings background; the only visible banner copy is PREMIUM and Explore. The banner remains a single accessible navigation button. When no cover is available, the membership entry still works without substituting another visual style.

Remove the profile-storage hint from Me. Profile storage behavior, editing, wallet handling, subscription prices, purchase availability and legal/help actions remain unchanged. No native dependency or backend change is required. Responsive browser checks at 320, 390 and 430 px use an actual published Discover cover and verify cropping/layout, the empty-artwork fallback, membership navigation and opening the profile editor. The shared cropper uses the official Image.getSize fallback when React Native Web omits source dimensions from onLoad; native events retain their existing path. Final iPhone appearance still needs device acceptance.

## Approved full-page photographic direction (2026-12-06)

The user approved the full-page character-photo mockup before requesting implementation. Me now places one decorative Expo Image behind the scroll content, with a top scrim for the header and an Expo LinearGradient fading the lower image into charcoal. The existing SDK 58 dependencies provide content positioning and memory/disk caching; no new image loader, native dependency, loading gate or backend call is added. Safe-area padding lives inside the scroll content so the artwork also extends behind the status bar. The photograph keeps its portrait proportions rather than stretching with settings content.

PREMIUM and JOIN share a horizontal membership entry below the portrait space. Section labels no longer have gray rectangular backgrounds. Profile editing, wallet retries, membership navigation, legal/help actions and the existing bottom tabs retain their behavior. Small screens and landscape can scroll to every setting, retaining usable text and touch targets.

The supplied girl_2.webp photograph is bundled unchanged as assets/images/me-background.webp (1500×2667, 141304 bytes). CharacterBackdrop is shared by Me and the React startup cover, with separate gradient strengths for readable settings and loading controls. Me no longer reads the character catalog for its artwork; background display needs no storage bucket, signed URL or backend fetch. The original image is reused without recompression or a duplicate copy.

Verification: pnpm check passed (45 suites, 245 tests); responsive browser checks passed at 320, 390 and 430 px, landscape and missing-artwork mode before the final local-asset switch. Checks cover membership navigation, profile editor opening, all settings remaining reachable and no horizontal overflow. Final local-artwork responsive checks, the shared startup cover and compatible iOS export are verified separately for this release. Native device appearance still needs iPhone acceptance.

## Premium A layout and approved diamond allowances (2026-12-06)

The user selected design A after comparing both options: the bundled character photograph is shifted upward within a clipped header and fades fully to black before the title and single-column benefits. Annual/monthly plan rows stay full-width and stacked vertically. All benefit text sits on an opaque black background; the image does not extend behind it. Yearly is initially selected. Keep the close control, disabled COMING SOON action and Privacy/Terms/Restore accessible outside the content scroller. On standard portrait sizes the content should fit one screen; small screens and large text may scroll, with the action/footer still reachable. Benefits use one column at every font size. Remove the old slogan, eyebrow, repeated billing/unavailability notes and all 2× diamond reward/exclusive-deal claims.

Approved USD prices remain $12.99/month and $49.99/year ($4.17 monthly equivalent, ~68% saving). Monthly membership includes 200 diamonds per subscription month. The user’s latest decision is that annual membership grants all 2,400 diamonds at once for a verified annual purchase, with no monthly installments. The visible benefit changes with the selected plan: “200 diamonds / month” versus “2,400 diamonds / year.” The quantity row has no delivery subtitle, empty helper-text space or installment explanation, including in accessibility labels. The user cancelled the 150-diamond welcome gift. There is no extra first-time bonus: the first subscription month includes 200 diamonds and a full annual term includes 2,400. Switching the UI selection does not grant, spend or simulate any diamond balance. Private photos continue to cost diamonds.

These values are approved product rules and paywall presentation. Apple/RevenueCat subscriptions, verified entitlement handling, allowance fulfillment and real cross-plan transitions remain pending billing integration. Future billing must credit 200 diamonds for a verified monthly purchase or all 2,400 for a verified annual purchase, using transaction idempotency and preventing repeated or overlapping allowances on upgrades, downgrades and retries. Current purchase action remains disabled; Restore does not pretend to succeed. No backend, database, native dependency or runtime configuration changes are needed for this UI update.
