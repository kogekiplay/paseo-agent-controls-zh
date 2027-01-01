# Paseo Chinese Localization

[简体中文](README.zh-CN.md)

Fills gaps in Paseo's Simplified Chinese interface, including subagents, the sidebar, workspaces, settings, reviews and Git actions. It also translates composer controls, the thinking effort and permission labels in agent subtitles, and tool action labels in the timeline.

![Isolated interface preview using the plugin's actual translator](assets/controls-demo.png)

This preview shows the composer with sample data.

| Agent | Low | Medium | High | Extra high | Max | Ultra | Persistent |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | 轻度 | 中 | 高 | 极高 | 最大 | 极致 | 持久 |
| Claude Code | 低 | 中 | 高 | 极高 | 最高 | Ultracode | — |

The Codex Persistent (持久) thinking control displays an infinity icon (∞) in the host's stroke color, including on narrow screens in Paseo 0.23. Turning translation off restores the original icon.

Claude Code's effort names follow the effort-menu mappings in [javaht/claude-desktop-zh-cn](https://github.com/javaht/claude-desktop-zh-cn/blob/25afa23cd37d32ec4f95a640213c2bb19fa4fa8d/resources/frontend-hardcoded-zh-CN.json). Its “Extra” maps to Paseo's “Extra high”. The reference does not define the final Ultra level; this plugin displays it as Ultracode for Claude Code.

## Install

Supports Paseo 0.15.4 through 0.23.x on desktop, browser, native iOS and native Android clients. On 0.17.x through 0.23.x, the plugin fills gaps in the built-in `zh-CN` resources. It keeps existing Chinese text and applies a translation only when its placeholders match the host string. Composer control translation also works on the supported 0.15 and 0.16 versions.

```sh
paseo plugin add git:kogekiplay/paseo-agent-controls-zh --ref v0.3.13
```

Translation is enabled on installation. Choose Simplified Chinese in Paseo to see the interface translations. Open the Command Center and search for **Paseo 整体汉化：翻译设置**, or open this plugin's settings. The browser saves the switch locally. On native clients the switch lasts for the current app run and starts enabled after relaunch. Turning off translation or unloading the plugin restores the original interface and composer labels.

Menus and tooltips retain Chinese through their exit animations. Original option IDs, event handlers and permission behavior stay intact.

## Native GPUI desktop app

Version 0.3.13 adds support for Paseo's native GPUI desktop client on macOS, Windows and Linux. It translates toolbar controls, menus, tooltips and the effort and permission labels in agent and subagent subtitles. After updating, switch conversations or reopen the current one to refresh existing controls.

## Native phone and tablet apps

Install or update the plugin on the host selected by your phone. After the update, return to the agent list and reopen the conversation once so existing controls are recreated. If the old bundle is cached, close and reopen the phone app. No daemon restart or custom app build is needed.

Both the phone app and host must satisfy the manifest version range. A plugin installed on one host is not automatically installed on another host.

On Paseo 0.23 for iOS and Android, the compact model button shows the current thinking level in Chinese. Tap it to open the agent settings drawer. The plugin translates the thinking slider, permission list, speed and plan controls, and options on secondary pages. Claude Code shows Low as 低 and Max as 最高. Codex shows Persistent as 持久 (∞) and Ultrafast as 超级快速 with two lightning bolts.

Native toolbars reserve the width of effort and permission labels, letting long model names shrink first. This avoids ellipsized Chinese controls on landscape tablets. Condensed tablet toolbars measure their local available width and budget for the system font scale and current labels, restoring hidden effort text when space permits. Narrow split views, phone controls and selection sheets retain their original layout. Paseo still decides whether to group features such as speed and plan mode into settings. Disabling translation restores the original width and label-visibility rules.

On Paseo 0.16, the folded native model trigger uses the platform's single-line tail ellipsis instead of dropping whole trailing words. Long routed model names can show more characters in the same space. The model string, font and surrounding button remain unchanged; disabling translation restores the host's word-boundary ellipsis.

Codex speed choices include Normal, Fast and Ultrafast. Their translated labels are 普通, 快速 and 超级快速. In the Paseo 0.16 composer toolbar, Ultrafast displays two lightning bolts in the speed button. Tooltip text stays translated while the hover surface exits.

## Data and compatibility

This client-only plugin subscribes to agent updates over the existing Paseo connection. Browser and native clients keep an in-memory map of agent IDs to providers. Native controls use the provider supplied by Paseo when available. When a control omits it, the plugin looks up the agent's provider and refreshes the labels as updates arrive. A Claude Code subagent can therefore show Max as 最高 while its Codex parent shows 最大. Browser drafts without agent metadata recognize Claude by the displayed model family.

Translation uses a local dictionary for known interface strings and composer labels. Chat messages, input drafts, code diffs, terminal output and model names render from their original data. The browser adapter depends on host page structure. The native adapter wraps recognized controls and menus through Paseo's shared React element factories. It handles 0.15 controls and the precomputed control items and provider options in 0.16 through 0.23.

## Development

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
paseo plugin install /absolute/path/to/paseo-agent-controls-zh
paseo plugin reload paseo-agent-controls-zh
```

- `shared/paseo-i18n-zh.ts`: overrides for Paseo's `zh-CN` interface strings.
- `shared/i18n-guard.ts` checks for untranslated English and matching placeholders.
- `client/i18n.ts`: applies and restores the interface overrides.
- `shared/translations.ts`: composer phrases and Claude-specific effort labels.
- `client/web.ts`: scoped text replacement, overlay ownership, lifecycle cleanup and browser-only APIs.
- `client/native.tsx`: native React component/option adaptation and runtime cleanup.
- `client/settings.tsx`: React Native settings using the host theme.
- `index.client.tsx`: registrations and provider metadata observation.

Paseo compiles the TypeScript source. There is no preparation step, backend entry or runtime dependency installation.

To regenerate the sample interface image, run `npm run preview:render` with a local Chrome/Chromium installation. Set `CHROME_BIN` when Chrome is outside the usual installation paths. The renderer uses an isolated temporary profile.

Native verification includes React rendering, Yoga layout regressions and tests of the daemon-compiled client bundle. Set `PASEO_TEST_BUNDLE` to that bundle file and run `npm test -- tests/native-bundle.test.tsx`. The tests simulate iOS, Android, macOS, Windows, Linux and a host reporting web without a DOM. Yoga uses fixed text measurements to check width allocation. Verify font metrics and rendering on the target device.

## License

MIT. Translation label reference: [javaht/claude-desktop-zh-cn](https://github.com/javaht/claude-desktop-zh-cn).
