import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import React, { useRef } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import { INFINITY_ICON_DATA } from "../shared/thinking-icon";

const require = createRequire(import.meta.url);
const jsx = require("react/jsx-runtime");
const rawReact = require("react");
const bundlePath = process.env.PASEO_TEST_BUNDLE;

// Namespace shape used by Metro in Paseo 0.15.4 and 0.16's plugins/evaluate.ts:
// named exports are getters; `default` points to the underlying CommonJS module.
function hostNamespace(module: Record<string, unknown>) {
  const result: Record<string, unknown> = { default: module };
  for (const key of Object.keys(module)) {
    Object.defineProperty(result, key, { enumerable: true, get: () => module[key] });
  }
  return result;
}

it.skipIf(!bundlePath).each([
  ["0.15", "ios"], ["0.15", "android"], ["0.16", "ios"], ["0.16", "android"],
  ["0.17", "ios"], ["0.17", "android"], ["0.18", "ios"], ["0.18", "android"],
  ["0.19", "ios"], ["0.19", "android"], ["0.20", "ios"], ["0.20", "android"],
  ["0.21", "ios"], ["0.21", "android"], ["0.22", "ios"], ["0.22", "android"],
  ["0.23", "ios"], ["0.23", "android"], ["0.23", "macos"], ["0.23", "windows"], ["0.23", "linux"],
])(
  "executes the daemon-compiled bundle with Paseo %s's %s host boundary",
  async (version, platform) => {
    const isDesktopGpui = platform === "macos" || platform === "windows" || platform === "linux";
    const usesItems = version !== "0.15";
    const usesModern = !["0.15", "0.16"].includes(version);
    const usesToolTimeline = !["0.15", "0.16", "0.17"].includes(version);
    const usesAsyncLocale = ["0.20", "0.21", "0.22", "0.23"].includes(version);
    const usesPersistent = ["0.21", "0.22", "0.23"].includes(version);
    const usesSettingsDrawer = version === "0.23";
    const originalJsx = jsx.jsx;
    const originalCreate = rawReact.createElement;
    const originalUseContext = rawReact.useContext;
    let release: (() => void) | undefined;
    let app: ReactTestRenderer | undefined;
    let settings: ReactTestRenderer | undefined;
    let Settings: React.ComponentType<any> | undefined;
    let agentHandlers: {
      snapshot?: (payload: { entries: { agent: { id: string; provider: string } }[] }) => void;
      update?: (message: {
        type: string;
        payload: { kind: "upsert"; agent: { id: string; provider: string } }
          | { kind: "remove"; agentId: string };
      }) => void;
    } | undefined;
    let subscriptionSignal: AbortSignal | undefined;
    const commands: unknown[] = [];
    const error = vi.spyOn(console, "error").mockImplementation((message, ...args) => {
      if (!String(message).includes("react-test-renderer is deprecated")) {
        throw new Error([message, ...args].join(" "));
      }
    });
    Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
    try {
      expect(typeof (globalThis as Record<string, unknown>).document).toBe("undefined");
      expect(typeof (globalThis as Record<string, unknown>).localStorage).toBe("undefined");
      const factory = (0, eval)(readFileSync(bundlePath!, "utf8"));
      const exported = factory((name: string) => {
        if (name === "react") return hostNamespace(rawReact);
        if (name === "react/jsx-runtime") return hostNamespace(jsx);
        if (name === "react-native") return {
          Platform: { OS: platform }, Pressable: "NativePressable",
          ScrollView: "NativeScrollView", Text: "NativeText", View: "NativeView",
          useWindowDimensions: () => ({ fontScale: 1 }),
        };
        throw new Error(`Unexpected native runtime dependency: ${name}`);
      });
      release = exported.default({
        ...(isDesktopGpui ? {
          paseo: {
            agents: {
              list: async ({ signal }: { signal?: AbortSignal }) => {
                subscriptionSignal = signal;
                return {
                  subscription: {
                    subscribe: (callbacks: typeof agentHandlers) => {
                      agentHandlers = callbacks;
                    },
                  },
                };
              },
            },
          },
        } : {}),
        addSettingsScreen: ({ Component }: { Component: React.ComponentType }) => {
          Settings = Component;
          return () => {};
        },
        addCommandCenterItem: (command: unknown) => { commands.push(command); return () => {}; },
      });
      expect(jsx.jsx).not.toBe(originalJsx);
      expect(rawReact.useContext).not.toBe(originalUseContext);
      expect(commands).toHaveLength(1);
      const I18nContext = rawReact.createContext(null);
      let zhBundle: Record<string, any> | undefined = usesAsyncLocale ? undefined : {
        subagents: { title: "Subagents", pillLabelOne: "1 个 subagent", pillLabelMany: "{{count}}个subagent" },
      };
      const i18nListeners = new Map<string, Set<(...args: unknown[]) => void>>();
      const storeListeners = new Map<string, Set<(...args: unknown[]) => void>>();
      const mockI18n = {
        language: "zh-CN",
        resolvedLanguage: "zh-CN",
        store: {
          on: (event: string, listener: (...args: unknown[]) => void) => {
            let set = storeListeners.get(event);
            if (!set) { set = new Set(); storeListeners.set(event, set); }
            set.add(listener);
          },
          off: (event: string, listener: (...args: unknown[]) => void) => {
            storeListeners.get(event)?.delete(listener);
          },
          emit: (event: string, ...args: unknown[]) => {
            for (const listener of Array.from(storeListeners.get(event) ?? [])) listener(...args);
          },
        },
        getResourceBundle: (lng: string, ns: string) => (lng === "zh-CN" && ns === "translation" ? zhBundle : undefined),
        addResourceBundle: (lng: string, ns: string, patch: Record<string, any>) => {
          if (lng !== "zh-CN" || ns !== "translation") return;
          zhBundle ??= {};
          for (const [k, v] of Object.entries(patch)) {
            if (v && typeof v === "object" && !Array.isArray(v)) {
              zhBundle[k] = { ...(zhBundle[k] ?? {}), ...v };
            } else {
              zhBundle[k] = v;
            }
          }
          mockI18n.store.emit("added", lng, ns, patch);
        },
        on: (event: string, listener: (...args: unknown[]) => void) => {
          let set = i18nListeners.get(event);
          if (!set) { set = new Set(); i18nListeners.set(event, set); }
          set.add(listener);
        },
        off: (event: string, listener: (...args: unknown[]) => void) => {
          i18nListeners.get(event)?.delete(listener);
        },
        emit: (event: string, ...args: unknown[]) => {
          for (const listener of Array.from(i18nListeners.get(event) ?? [])) listener(...args);
        },
      };
      function SubagentPill() {
        const ctx = rawReact.useContext(I18nContext) as { i18n: typeof mockI18n } | null;
        const rev = useRef(0);
        const subscribe = rawReact.useCallback((notify: () => void) => {
          const onChange = () => { rev.current += 1; notify(); };
          ctx!.i18n.on("languageChanged", onChange);
          return () => ctx!.i18n.off("languageChanged", onChange);
        }, [ctx]);
        rawReact.useSyncExternalStore(subscribe, () => rev.current, () => rev.current);
        const text = String(zhBundle?.subagents?.pillLabelMany ?? "{{count}} subagents").replace("{{count}}", "2");
        return jsx.jsx("NativeSubagentPill", { children: text });
      }
      function ThinkingControl(props: Record<string, unknown>) {
        const { surface: _surface, ...rest } = props;
        return jsx.jsx("NativeControl", {
          ...rest,
          style: ({ pressed }: { pressed: boolean }) => [{ flexShrink: 1 }, pressed && { opacity: 0.8 }],
        });
      }
      function Controls(props: Record<string, unknown>) {
        const ref = useRef(null);
        const item = (props.thinkingItems as any[] | undefined)?.[0];
        const label = item?.choices[0].label ?? (props.thinkingOptions as any[])[0].label;
        return jsx.jsx(ThinkingControl, {
          testID: "agent-controls-thinking", ref,
          surface: "toolbar",
          label: "Thinking", value: label, choices: item?.choices,
          showToolbarLabel: item ? !item.iconOnly
            : (props.presentation as Record<string, unknown>).showThinkingLabel,
          accessibilityLabel: `Select thinking option (${label})`,
        });
      }
      function WordBoundaryModelLabel(props: Record<string, unknown>) {
        return jsx.jsx("WordBoundaryLabel", props);
      }
      function FoldedModel(props: Record<string, unknown>) {
        return jsx.jsx(WordBoundaryModelLabel, {
          text: "GPT-6.1 Sol · routing group", testID: "combined-model-selector-model-label",
          style: { fontSize: 17, minWidth: 0, flexShrink: 1 },
        });
      }
      function ModeTrigger(props: Record<string, unknown>) {
        return jsx.jsx("NativeModeTrigger", props);
      }
      function ModeMenu(props: Record<string, unknown>) {
        return jsx.jsx("NativeModeMenu", props);
      }
      function ModeControl(props: Record<string, unknown>) {
        const anchorRef = useRef(null);
        const modeOptions = props.modeOptions as { id: string; label: string }[];
        const current = modeOptions.find((option) => option.id === props.selectedModeId) ?? modeOptions[0];
        return jsx.jsxs("NativeView", { children: [
          jsx.jsx(ModeTrigger, {
            testID: "mode-control", ref: anchorRef, surface: "toolbar",
            label: "Mode", value: current.label,
            accessibilityLabel: `选择 Agent mode（${current.label}）`,
          }),
          jsx.jsx(ModeMenu, {
            anchorRef, options: modeOptions, value: current.id, open: true,
            onOpenChange: () => {}, onSelect: props.onSelectMode,
            header: {
              title: "Mode",
              search: { placeholder: "搜索 modes...", testID: "mode-search-input", onChange: () => {} },
            },
          }),
        ] });
      }
      function AntigravityControls(props: Record<string, unknown>) {
        const thinkingRef = useRef(null);
        const item = (props.thinkingItems as any[])[0];
        const selectedChoice = item.choices.find((choice: any) => choice.value === item.value);
        return jsx.jsxs("NativeView", { children: [
          jsx.jsx("NativeAntigravityThinking", {
            testID: item.testID, ref: thinkingRef, surface: "toolbar",
            label: item.title, value: selectedChoice.label, choices: item.choices,
          }),
          jsx.jsx(ModeControl, props.modeControl as Record<string, unknown>),
        ] });
      }
      function QuestionOption({ option }: Record<string, any>) {
        return jsx.jsx("NativeQuestionOption", { children: option.label });
      }
      function QuestionInput({ placeholder }: Record<string, any>) {
        return jsx.jsx("NativeQuestionInput", { placeholder });
      }
      const BRAIN_ICON = {
        name: "brain",
        size: 24,
        node: [
          ["path", { d: "M12 18V5", key: "a" }],
          ["path", { d: "M15 13a4 4 0 0 1-3-4", key: "b" }],
        ],
      };
      const LucideBase = rawReact.forwardRef((props: Record<string, unknown>, _ref: unknown) =>
        jsx.jsx("NativeBundleLucideSvg", props));
      const ThinkingBrainIcon = rawReact.forwardRef((props: Record<string, unknown>, ref: unknown) =>
        rawReact.createElement(LucideBase, { ref, icon: BRAIN_ICON, ...props }));
      function PersistentControls(props: Record<string, unknown>) {
        const anchorRef = useRef(null);
        const item = (props.thinkingItems as any[])[0];
        const opts = item.choices.map((c: { value: string; label: string }) => ({ id: c.value, label: c.label }));
        const Icon = item.icon;
        return jsx.jsxs("NativeView", {
          children: [
            jsx.jsx("NativePersistentTrigger", {
              testID: item.testID, ref: anchorRef, surface: "toolbar",
              label: item.title, value: "Persistent",
              children: jsx.jsx(Icon, { size: 16, color: "#111" }),
            }),
            jsx.jsx(function PersistentMenu(menuProps: Record<string, any>) {
              return jsx.jsx("NativePersistentMenu", {
                children: (menuProps.options as { id: string; label: string }[]).map((opt) =>
                  jsx.jsx("NativePersistentMenuRow", {
                    testID: `bundle-opt-${opt.id}`,
                    children: menuProps.renderOption({ option: opt, selected: opt.id === menuProps.value, onPress: () => {} }),
                  }, opt.id)),
              });
            }, {
              anchorRef, options: opts, value: item.value, open: true,
              onOpenChange: () => {}, onSelect: () => {}, renderOption: item.renderOption,
            }),
          ],
        });
      }
      // 0.23 folds the composer into this shell; its sheet arrives through renderSheet.
      function CompactModelSheetShell({ thinkingLabel, renderSheet }: Record<string, any>) {
        return jsx.jsxs("NativeView", { children: [
          jsx.jsx(FoldedModel, {}),
          jsx.jsx("NativeEffortLabel", { children: thinkingLabel }),
          renderSheet({ visible: true, isMounted: true, onClose: () => {}, onDismiss: () => {} }),
        ] });
      }
      function AgentSettingsDrawer({ controls }: Record<string, any>) {
        return jsx.jsx(AgentSheetHome, { controls, disabled: false, onOpenSelect: () => {} });
      }
      function AgentSheetHome({ controls }: Record<string, any>) {
        const [thinking] = controls.thinkingItems;
        const [speed] = controls.featureItems;
        return jsx.jsxs("NativeSheetHome", {
          level: thinking.value, levels: thinking.choices.map((choice: any) => choice.label),
          speed: speed.value, speeds: speed.choices.map((choice: any) => choice.label),
          modes: controls.modeControl.modeOptions,
          children: [thinking, speed].map(({ icon: Icon, id }) => jsx.jsx(Icon, { size: 16, color: "#111" }, id)),
        });
      }
      const BoltIcon = (props: Record<string, unknown>) => jsx.jsx("NativeBundleBolt", { ...props });
      function expectSettingsDrawer(translated: boolean) {
        if (!usesSettingsDrawer) return;
        expect(app!.root.findByType("NativeEffortLabel").props.children).toBe(translated ? "持久" : "Persistent");
        const home = app!.root.findByType("NativeSheetHome");
        expect(home.props).toMatchObject({
          level: "persistent", levels: translated ? ["轻度", "持久"] : ["Low", "Persistent"],
          speed: "ultrafast", speeds: translated ? ["普通", "超级快速"] : ["Normal", "Ultrafast"],
        });
        // The host shows an unlabelled mode's ID, so only the translation adds a label.
        expect(home.props.modes).toEqual(translated
          ? [{ id: "auto", label: "默认权限" }, { id: "full-access", label: "完全访问" }]
          : [{ id: "auto", label: "Default Permissions" }, { id: "full-access" }]);
        expect(home.findByType("NativeBundleLucideSvg").props.icon)
          .toEqual(translated ? INFINITY_ICON_DATA : BRAIN_ICON);
        expect(home.findAllByType("NativeBundleBolt")).toHaveLength(translated ? 2 : 1);
      }
      function GpuiProviderlessControls(props: Record<string, any>) {
        return jsx.jsx("NativeGpuiControls", {
          labels: props.thinkingItems[0].choices.map((choice: { label: string }) => choice.label),
          tooltip: props.featureItems[0].tooltip,
        });
      }
      function GpuiAgentPane({ serverId: _s, agentId: _a }: { serverId: string; agentId: string }) {
        return jsx.jsxs("NativeView", {
          children: [
            jsx.jsx("NativeGpuiPaneSubtitle", {
              testID: "agent-pane-subtitle",
              children: "Custom Model · Low · Full access · 10k / 100k tokens (10%)",
            }),
            jsx.jsx(GpuiProviderlessControls, {
              modelSelectorProviders: [],
              thinkingItems: [{
                id: "thinking", testID: "agent-thinking-selector", type: "select", title: "Thinking",
                value: "max",
                choices: [
                  { value: "low", label: "Low" },
                  { value: "max", label: "Max" },
                  { value: "ultra", label: "Ultra code" },
                ],
              }],
              featureItems: [{
                id: "speed", testID: "agent-feature-service_tier", type: "select", title: "Speed",
                tooltip: "Speed: Fast", value: "priority", choices: [{ value: "priority", label: "Fast" }],
              }],
              glyphs: { label: { size: 20 }, icon: { size: 20 } },
              presentation: {
                showThinkingLabel: true, showModeLabel: true, foldControls: false, aggregateFeatures: false,
              },
            }),
          ],
        });
      }
      function QuestionCard() {
        const inputRef = useRef(null);
        return jsx.jsxs("NativeView", {
          testID: "question-form-card",
          children: [
            jsx.jsx("NativeQuestionTab", {
              testID: "question-form-question-nav-1",
              accessibilityLabel: "Question 1 of 2",
              children: jsx.jsx("NativeQuestionTabText", { children: "Question 1" }),
            }),
            jsx.jsx(QuestionOption, {
              qIndex: 0, optIndex: 0, option: { label: "(Recommended) #1 Dark theme" }, onToggle: () => {},
            }),
            jsx.jsx(QuestionInput, {
              qIndex: 0, inputRef, placeholder: "Optional free-form answer to: Choose a theme", onChange: () => {},
            }),
            jsx.jsx("NativeQuestionDismiss", {
              testID: "question-form-dismiss",
              accessibilityLabel: "Dismiss",
              children: jsx.jsx("NativeQuestionDismissText", { children: "Dismiss" }),
            }),
          ],
        });
      }
      await act(async () => {
        app = create(jsx.jsxs("NativeView", { children: [...["claude", "codex"].map((provider) =>
          jsx.jsx(Controls, {
            provider, modelSelectorProviders: [],
            ...(usesItems ? {
              thinkingItems: [{
                id: "thinking", testID: "agent-thinking-selector", type: "select", title: "Thinking",
                value: "ultra",
                choices: [
                  { value: "ultra", label: "Ultra code" },
                  { value: "persistent", label: "Persistent" },
                ],
                iconOnly: true,
              }],
              featureItems: [{ id: "plan", testID: "agent-feature-plan_mode", type: "toggle", title: "Plan mode", value: true }],
              glyphs: { label: { size: 20 }, icon: { size: 20 } },
            } : {
              thinkingOptions: [{ id: "ultra", label: "Ultra code" }],
              comboboxThinkingOptions: [{ id: "ultra", label: "Ultra code" }],
              thinkingAnchorRef: rawReact.createRef(), canSelectThinking: true, glyphSize: 20,
            }),
            displayThinking: "Ultra code",
            presentation: {
              showThinkingLabel: false, showModeLabel: true, showCarets: false, aggregateFeatures: true,
            },
            modeControl: { modeOptions: [{ id: "full", label: "Full access" }], selectedModeId: "full" },
            features: [{ id: "speed", type: "toggle" }, { id: "plan", type: "toggle" }],
          }, provider),
        ), usesSettingsDrawer ? jsx.jsx(CompactModelSheetShell, {
          targetKey: "agent", selectedProvider: "codex", thinkingLabel: "Persistent",
          renderSheet: (sheet: Record<string, unknown>) => jsx.jsx(AgentSettingsDrawer, {
            ...sheet, providers: [], selectedProvider: "codex", onSelect: () => {},
            controls: {
              thinkingItems: [{
                id: "thinking", testID: "agent-controls-thinking", type: "select", title: "思考",
                icon: ThinkingBrainIcon, value: "persistent",
                choices: [{ value: "low", label: "Low" }, { value: "persistent", label: "Persistent" }],
              }],
              featureItems: [{
                id: "feature-service_tier", testID: "agent-feature-service_tier", type: "select", title: "Speed",
                icon: BoltIcon, value: "ultrafast",
                choices: [{ value: "default", label: "Normal" }, { value: "ultrafast", label: "Ultrafast" }],
              }],
              modeControl: {
                provider: "codex", selectedModeId: "auto", onSelectMode: () => {},
                modeOptions: [{ id: "auto", label: "Default Permissions" }, { id: "full-access" }],
              },
            },
          }),
        }) : usesItems ? jsx.jsx(FoldedModel, {
          providers: [], selectedProvider: "codex", thinkingLabel: "Extra high", onSelect: () => {},
        }) : null, usesModern ? jsx.jsx(AntigravityControls, {
          provider: "antigravity", modelSelectorProviders: [],
          thinkingItems: [{
            id: "thinking", testID: "agent-thinking-selector", type: "select", title: "Thinking",
            value: "xhigh",
            choices: [
              { value: "low", label: "Low" }, { value: "medium", label: "Medium" },
              { value: "high", label: "High" }, { value: "xhigh", label: "Extra" },
            ],
            iconOnly: false,
          }],
          featureItems: [],
          glyphs: { label: { size: 20 }, icon: { size: 20 } },
          modeControl: {
            provider: "antigravity",
            modeOptions: [
              { id: "default", label: "Default" },
              { id: "accept-edits", label: "Accept edits" },
              { id: "auto", label: "Auto" },
              { id: "plan", label: "Plan" },
              { id: "full-access", label: "Full access" },
            ],
            selectedModeId: "full-access",
            onSelectMode: () => {},
          },
        }) : null, usesModern
          ? jsx.jsx(I18nContext.Provider, { value: { i18n: mockI18n }, children: jsx.jsx(SubagentPill, {}) })
          : null, usesModern
          ? jsx.jsx("NativeFactsRow", {
            testID: "subagents-track-row-facts-ag-1",
            children: "Gemini 4 Neon · High · Full access · 258k / 1m tokens (25%)",
          })
          : null, usesToolTimeline
          ? jsx.jsx("NativePaneSubtitle", {
            testID: "agent-pane-subtitle",
            children: "Claude Opus 4.5 · Low · Accept edits · 50k / 200k tokens (25%)",
          })
          : null, usesToolTimeline
          ? jsx.jsx("NativeToolBadge", {
            testID: "tool-call-badge",
            label: "Read",
            secondaryLabel: "src/pages/Example.tsx",
          })
          : null, usesToolTimeline
          ? jsx.jsx("NativeTurnSummary", {
            testID: "turn-summary",
            label: "运行了 1 个命令, 读取了 1 个文件, 并 checked agent",
          })
          : null, usesToolTimeline
          ? jsx.jsx(QuestionCard, {})
          : null, usesPersistent
          ? jsx.jsx("NativePersistentFacts", {
            testID: "subagents-track-row-facts-codex-2",
            children: "GPT-6.3-Astra · Persistent · Full access · 12k / 200k tokens (6%)",
          })
          : null, usesPersistent
          ? jsx.jsx(PersistentControls, {
            provider: "codex",
            modelSelectorProviders: [],
            thinkingItems: [{
              id: "thinking",
              testID: "agent-thinking-selector",
              type: "select",
              title: "Thinking",
              icon: ThinkingBrainIcon,
              value: "persistent",
              choices: [
                { value: "max", label: "Max" },
                { value: "persistent", label: "Persistent" },
              ],
              renderOption: ({ option }: { option: { id: string; label: string } }) =>
                jsx.jsx("NativeBundleOptContent", {
                  label: option.label,
                  children: jsx.jsx(ThinkingBrainIcon, { size: 16, color: "#111" }),
                }),
            }],
            featureItems: [],
            glyphs: { label: { size: 20 }, icon: { size: 20 } },
          })
          : null, isDesktopGpui
          ? jsx.jsx(GpuiAgentPane, { serverId: "srv_gpui", agentId: "gpui-main" })
          : null, isDesktopGpui
          ? jsx.jsx("NativeGpuiSubagentFacts", {
            testID: "subagents-track-row-facts-gpui-sub",
            children: "Custom Subagent · Max · Accept edits · 5k / 100k tokens (5%)",
          })
          : null] }));
      });
      if (isDesktopGpui) {
        await act(async () => { await Promise.resolve(); });
        expect(agentHandlers).toBeDefined();
        expect(subscriptionSignal?.aborted).toBe(false);
        // Desktop GPUI toolbar (showThinkingLabel: true) must not add a third tablet probe.
        expect(app!.root.findAllByProps({ testID: "agent-controls-zh-toolbar-measure" })).toHaveLength(2);
        expect(app!.root.findByType("NativeGpuiPaneSubtitle").props.children)
          .toBe("Custom Model · 轻度 · 完全访问 · 10k / 100k tokens (10%)");
        expect(app!.root.findByType("NativeGpuiSubagentFacts").props.children)
          .toBe("Custom Subagent · 最大 · 自动接受编辑 · 5k / 100k tokens (5%)");
        expect(app!.root.findByType("NativeGpuiControls").props).toEqual({
          labels: ["轻度", "最大", "极致"],
          tooltip: "速度：快速",
        });

        await act(() => {
          agentHandlers!.snapshot!({
            entries: [
              { agent: { id: "gpui-main", provider: "claude" } },
              { agent: { id: "gpui-sub", provider: "claude" } },
            ],
          });
        });
        expect(app!.root.findByType("NativeGpuiPaneSubtitle").props.children)
          .toBe("Custom Model · 低 · 完全访问 · 10k / 100k tokens (10%)");
        expect(app!.root.findByType("NativeGpuiSubagentFacts").props.children)
          .toBe("Custom Subagent · 最高 · 自动接受编辑 · 5k / 100k tokens (5%)");
        expect(app!.root.findByType("NativeGpuiControls").props.labels).toEqual(["低", "最高", "Ultracode"]);

        await act(() => {
          agentHandlers!.update!({
            type: "agent_update",
            payload: { kind: "upsert", agent: { id: "gpui-main", provider: "codex" } },
          });
        });
        expect(app!.root.findByType("NativeGpuiPaneSubtitle").props.children)
          .toBe("Custom Model · 轻度 · 完全访问 · 10k / 100k tokens (10%)");
        expect(app!.root.findByType("NativeGpuiControls").props.labels).toEqual(["轻度", "最大", "极致"]);
        expect(app!.root.findByType("NativeGpuiSubagentFacts").props.children)
          .toBe("Custom Subagent · 最高 · 自动接受编辑 · 5k / 100k tokens (5%)");
      }
      if (usesAsyncLocale) {
        expect(app!.root.findByType("NativeSubagentPill").props.children).toBe("2 subagents");
        await act(async () => {
          mockI18n.addResourceBundle("zh-CN", "translation", {
            subagents: { title: "Subagents", pillLabelOne: "1 个 subagent", pillLabelMany: "{{count}}个subagent" },
          });
          await Promise.resolve();
          await Promise.resolve();
        });
      }
      if (usesModern) {
        expect(rawReact.useContext).toBe(originalUseContext);
        expect(app!.root.findByType("NativeSubagentPill").props.children).toBe("2 个子智能体");
        expect(app!.root.findByType("NativeFactsRow").props.children)
          .toBe("Gemini 4 Neon · 高 · 完全访问 · 258k / 1m tokens (25%)");
      }
      if (usesToolTimeline) {
        expect(app!.root.findByType("NativePaneSubtitle").props.children)
          .toBe("Claude Opus 4.5 · 低 · 自动接受编辑 · 50k / 200k tokens (25%)");
        expect(app!.root.findByType("NativeToolBadge").props).toMatchObject({
          label: "读取",
          secondaryLabel: "src/pages/Example.tsx",
        });
        expect(app!.root.findByType("NativeTurnSummary").props.label)
          .toBe("运行了 1 个命令, 读取了 1 个文件, 并 已查看智能体");
        expect(app!.root.findByType("NativeQuestionTab").props.accessibilityLabel).toBe("第 1 / 2 题");
        expect(app!.root.findByType("NativeQuestionTabText").props.children).toBe("问题 1");
        expect(app!.root.findByType("NativeQuestionOption").props.children).toBe("（推荐）#1 Dark theme");
        expect(app!.root.findByType("NativeQuestionInput").props.placeholder)
          .toBe("补充回答（可选）：Choose a theme");
        expect(app!.root.findByType("NativeQuestionDismissText").props.children).toBe("关闭");
      }
      if (usesItems) {
        expect(app!.root.findByType("NativeText").props).toMatchObject({
          children: "GPT-6.1 Sol · routing group", numberOfLines: 1, ellipsizeMode: "tail",
        });
      }
      expectSettingsDrawer(true);
      if (usesModern) {
        const agThinking = app!.root.findByType("NativeAntigravityThinking");
        expect(agThinking.props.value).toBe("极高");
        expect(agThinking.props.choices.map((choice: any) => choice.label))
          .toEqual(["轻度", "中", "高", "极高"]);
        const modeTrigger = app!.root.findByType("NativeModeTrigger");
        expect(modeTrigger.props).toMatchObject({
          label: "模式", value: "完全访问", accessibilityLabel: "选择权限模式（完全访问）",
        });
        const modeMenu = app!.root.findByType("NativeModeMenu");
        expect(modeMenu.props.header.title).toBe("模式");
        expect(modeMenu.props.header.search.placeholder).toBe("搜索模式…");
        expect(modeMenu.props.options.map((option: any) => option.label))
          .toEqual(["默认", "自动接受编辑", "自动", "计划", "完全访问"]);
      }
      expect(app!.root.findAllByType("NativeControl").map((node) => node.props.value))
        .toEqual(["Ultracode", "极致"]);
      if (usesPersistent) {
        expect(app!.root.findAllByType("NativeControl").map((node) =>
          (node.props.choices as { label: string }[]).map((choice) => choice.label)))
          .toEqual([["Ultracode", "持久"], ["极致", "持久"]]);
        expect(app!.root.findByType("NativePersistentFacts").props.children)
          .toBe("GPT-6.3-Astra · 持久 · 完全访问 · 12k / 200k tokens (6%)");
        expect(app!.root.findByType("NativePersistentTrigger").findByType("NativeBundleLucideSvg").props.icon)
          .toEqual(INFINITY_ICON_DATA);
        expect(app!.root.findByProps({ testID: "bundle-opt-max" }).findByType("NativeBundleLucideSvg").props.icon)
          .toBe(BRAIN_ICON);
        expect(app!.root.findByProps({ testID: "bundle-opt-persistent" }).findByType("NativeBundleLucideSvg").props.icon)
          .toEqual(INFINITY_ICON_DATA);
      }
      expect(app!.root.findAllByType("NativeControl").map((node) => node.props.label))
        .toEqual(["思考强度", "思考强度"]);
      await act(() => {
        for (const probe of app!.root.findAllByProps({ testID: "agent-controls-zh-toolbar-measure" })) {
          probe.props.onLayout({ nativeEvent: { layout: { width: 430 } } });
        }
      });
      expect(app!.root.findAllByType("NativeControl").map((node) => node.props.showToolbarLabel))
        .toEqual([true, true]);
      const nativeStyle = () => Object.assign({}, ...app!.root.findAllByType("NativeControl")[0]
        .props.style({ pressed: true }).flat(Infinity).filter(Boolean));
      expect(nativeStyle()).toMatchObject({ flexShrink: 0, opacity: 0.8 });
      await act(() => {
        settings = create(React.createElement(Settings!, {
          layout: { compact: !isDesktopGpui, platform: isDesktopGpui ? "web" : platform },
          theme: { colors: {
            surface0: "#fff", foreground: "#111", foregroundMuted: "#555", border: "#ddd",
          } },
        }));
      });
      const settingsCopy = settings!.root
        .findAllByType("NativeText")
        .map((node) => Array.isArray(node.props.children) ? node.props.children.join("") : String(node.props.children ?? ""))
        .join("\n");
      expect(settingsCopy).toContain("原生端开关在当前运行期间有效，重新启动后默认开启。");
      expect(settingsCopy).not.toContain("开关保存在当前客户端。");
      if (isDesktopGpui) {
        expect(settingsCopy).toContain("切换会话或重新进入当前会话");
        expect(settingsCopy).not.toContain("平板工具栏");
      } else {
        expect(settingsCopy).toContain("平板工具栏");
      }
      expect(settings!.root.findByType("NativePressable").props.disabled).toBe(false);
      await act(() => settings!.root.findByType("NativePressable").props.onPress());
      if (isDesktopGpui) {
        expect(app!.root.findByType("NativeGpuiPaneSubtitle").props.children)
          .toBe("Custom Model · Low · Full access · 10k / 100k tokens (10%)");
        expect(app!.root.findByType("NativeGpuiSubagentFacts").props.children)
          .toBe("Custom Subagent · Max · Accept edits · 5k / 100k tokens (5%)");
        expect(app!.root.findByType("NativeGpuiControls").props).toEqual({
          labels: ["Low", "Max", "Ultra code"],
          tooltip: "Speed: Fast",
        });
      }
      if (usesItems) {
        expect(app!.root.findByType("WordBoundaryLabel").props.text).toBe("GPT-6.1 Sol · routing group");
      }
      expectSettingsDrawer(false);
      if (usesModern) {
        expect(app!.root.findByType("NativeAntigravityThinking").props.value).toBe("Extra");
        expect(app!.root.findByType("NativeModeTrigger").props.value).toBe("Full access");
        expect(app!.root.findByType("NativeModeMenu").props.header.search.placeholder).toBe("搜索 modes...");
        expect(app!.root.findByType("NativeSubagentPill").props.children).toBe("2个subagent");
        expect(app!.root.findByType("NativeFactsRow").props.children)
          .toBe("Gemini 4 Neon · High · Full access · 258k / 1m tokens (25%)");
      }
      if (usesToolTimeline) {
        expect(app!.root.findByType("NativePaneSubtitle").props.children)
          .toBe("Claude Opus 4.5 · Low · Accept edits · 50k / 200k tokens (25%)");
        expect(app!.root.findByType("NativeToolBadge").props).toMatchObject({
          label: "Read",
          secondaryLabel: "src/pages/Example.tsx",
        });
        expect(app!.root.findByType("NativeTurnSummary").props.label)
          .toBe("运行了 1 个命令, 读取了 1 个文件, 并 checked agent");
        expect(app!.root.findByType("NativeQuestionTabText").props.children).toBe("Question 1");
        expect(app!.root.findByType("NativeQuestionOption").props.children).toBe("(Recommended) #1 Dark theme");
        expect(app!.root.findByType("NativeQuestionInput").props.placeholder)
          .toBe("Optional free-form answer to: Choose a theme");
        expect(app!.root.findByType("NativeQuestionDismissText").props.children).toBe("Dismiss");
      }
      expect(app!.root.findAllByType("NativeControl").map((node) => node.props.value))
        .toEqual(["Ultra code", "Ultra code"]);
      if (usesPersistent) {
        expect(app!.root.findAllByType("NativeControl").map((node) =>
          (node.props.choices as { label: string }[]).map((choice) => choice.label)))
          .toEqual([["Ultra code", "Persistent"], ["Ultra code", "Persistent"]]);
        expect(app!.root.findByType("NativePersistentFacts").props.children)
          .toBe("GPT-6.3-Astra · Persistent · Full access · 12k / 200k tokens (6%)");
        expect(app!.root.findByType("NativePersistentTrigger").findByType("NativeBundleLucideSvg").props.icon)
          .toBe(BRAIN_ICON);
        expect(app!.root.findByProps({ testID: "bundle-opt-persistent" }).findByType("NativeBundleLucideSvg").props.icon)
          .toBe(BRAIN_ICON);
      }
      expect(app!.root.findAllByType("NativeControl").map((node) => node.props.showToolbarLabel))
        .toEqual([false, false]);
      for (const control of app!.root.findAllByType("NativeControl")) {
        expect(control.props.style({ pressed: false })).toEqual([{ flexShrink: 1 }, false]);
      }
      await act(() => settings!.root.findByType("NativePressable").props.onPress());
      if (isDesktopGpui) {
        expect(app!.root.findByType("NativeGpuiPaneSubtitle").props.children)
          .toBe("Custom Model · 轻度 · 完全访问 · 10k / 100k tokens (10%)");
        expect(app!.root.findByType("NativeGpuiSubagentFacts").props.children)
          .toBe("Custom Subagent · 最高 · 自动接受编辑 · 5k / 100k tokens (5%)");
        expect(app!.root.findByType("NativeGpuiControls").props.labels).toEqual(["轻度", "最大", "极致"]);
      }
      expect(app!.root.findAllByType("NativeControl").map((node) => node.props.value))
        .toEqual(["Ultracode", "极致"]);
      expectSettingsDrawer(true);
      if (usesPersistent) {
        expect(app!.root.findAllByType("NativeControl").map((node) =>
          (node.props.choices as { label: string }[]).map((choice) => choice.label)))
          .toEqual([["Ultracode", "持久"], ["极致", "持久"]]);
        expect(app!.root.findByType("NativePersistentFacts").props.children)
          .toBe("GPT-6.3-Astra · 持久 · 完全访问 · 12k / 200k tokens (6%)");
        expect(app!.root.findByType("NativePersistentTrigger").findByType("NativeBundleLucideSvg").props.icon)
          .toEqual(INFINITY_ICON_DATA);
        expect(app!.root.findByProps({ testID: "bundle-opt-persistent" }).findByType("NativeBundleLucideSvg").props.icon)
          .toEqual(INFINITY_ICON_DATA);
      }
      if (usesModern) {
        expect(app!.root.findByType("NativeAntigravityThinking").props.value).toBe("极高");
        expect(app!.root.findByType("NativeModeMenu").props.header.search.placeholder).toBe("搜索模式…");
        expect(app!.root.findByType("NativeSubagentPill").props.children).toBe("2 个子智能体");
        expect(app!.root.findByType("NativeFactsRow").props.children)
          .toBe("Gemini 4 Neon · 高 · 完全访问 · 258k / 1m tokens (25%)");
      }
      if (usesToolTimeline) {
        expect(app!.root.findByType("NativePaneSubtitle").props.children)
          .toBe("Claude Opus 4.5 · 低 · 自动接受编辑 · 50k / 200k tokens (25%)");
        expect(app!.root.findByType("NativeToolBadge").props).toMatchObject({
          label: "读取",
          secondaryLabel: "src/pages/Example.tsx",
        });
        expect(app!.root.findByType("NativeTurnSummary").props.label)
          .toBe("运行了 1 个命令, 读取了 1 个文件, 并 已查看智能体");
        expect(app!.root.findByType("NativeQuestionTabText").props.children).toBe("问题 1");
        expect(app!.root.findByType("NativeQuestionOption").props.children).toBe("（推荐）#1 Dark theme");
      }
      await act(() => release!());
      if (isDesktopGpui) {
        expect(subscriptionSignal?.aborted).toBe(true);
        expect(app!.root.findByType("NativeGpuiPaneSubtitle").props.children)
          .toBe("Custom Model · Low · Full access · 10k / 100k tokens (10%)");
        expect(app!.root.findByType("NativeGpuiSubagentFacts").props.children)
          .toBe("Custom Subagent · Max · Accept edits · 5k / 100k tokens (5%)");
        expect(app!.root.findByType("NativeGpuiControls").props.labels).toEqual(["Low", "Max", "Ultra code"]);
      }
      expect(app!.root.findAllByType("NativeControl").map((node) => node.props.value))
        .toEqual(["Ultra code", "Ultra code"]);
      expectSettingsDrawer(false);
      if (usesPersistent) {
        expect(app!.root.findAllByType("NativeControl").map((node) =>
          (node.props.choices as { label: string }[]).map((choice) => choice.label)))
          .toEqual([["Ultra code", "Persistent"], ["Ultra code", "Persistent"]]);
        expect(app!.root.findByType("NativePersistentFacts").props.children)
          .toBe("GPT-6.3-Astra · Persistent · Full access · 12k / 200k tokens (6%)");
        expect(app!.root.findByType("NativePersistentTrigger").findByType("NativeBundleLucideSvg").props.icon)
          .toBe(BRAIN_ICON);
        expect(app!.root.findByProps({ testID: "bundle-opt-persistent" }).findByType("NativeBundleLucideSvg").props.icon)
          .toBe(BRAIN_ICON);
      }
      if (usesModern) {
        expect(app!.root.findByType("NativeAntigravityThinking").props.value).toBe("Extra");
        expect(app!.root.findByType("NativeModeMenu").props.header.search.placeholder).toBe("搜索 modes...");
        expect(app!.root.findByType("NativeSubagentPill").props.children).toBe("2个subagent");
        expect(app!.root.findByType("NativeFactsRow").props.children)
          .toBe("Gemini 4 Neon · High · Full access · 258k / 1m tokens (25%)");
      }
      if (usesToolTimeline) {
        expect(app!.root.findByType("NativePaneSubtitle").props.children)
          .toBe("Claude Opus 4.5 · Low · Accept edits · 50k / 200k tokens (25%)");
        expect(app!.root.findByType("NativeToolBadge").props).toMatchObject({
          label: "Read",
          secondaryLabel: "src/pages/Example.tsx",
        });
        expect(app!.root.findByType("NativeTurnSummary").props.label)
          .toBe("运行了 1 个命令, 读取了 1 个文件, 并 checked agent");
        expect(app!.root.findByType("NativeQuestionTabText").props.children).toBe("Question 1");
        expect(app!.root.findByType("NativeQuestionOption").props.children).toBe("(Recommended) #1 Dark theme");
        expect(app!.root.findByType("NativeQuestionInput").props.placeholder)
          .toBe("Optional free-form answer to: Choose a theme");
      }
    } finally {
      if (app) await act(() => app!.unmount());
      if (settings) await act(() => settings!.unmount());
      release?.();
      error.mockRestore();
    }
    expect(jsx.jsx).toBe(originalJsx);
    expect(rawReact.createElement).toBe(originalCreate);
    expect(rawReact.useContext).toBe(originalUseContext);
  },
);

it.skipIf(!bundlePath)(
  "takes the native + i18n path in the compiled bundle when Platform.OS is web without document or localStorage",
  async () => {
    const originalJsx = jsx.jsx;
    const originalCreate = rawReact.createElement;
    const originalUseContext = rawReact.useContext;
    let release: (() => void) | undefined;
    let app: ReactTestRenderer | undefined;
    let settings: ReactTestRenderer | undefined;
    let Settings: React.ComponentType<any> | undefined;
    let agentHandlers: {
      snapshot?: (payload: { entries: { agent: { id: string; provider: string } }[] }) => void;
    } | undefined;
    const error = vi.spyOn(console, "error").mockImplementation((message, ...args) => {
      if (!String(message).includes("react-test-renderer is deprecated")) {
        throw new Error([message, ...args].join(" "));
      }
    });
    Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
    try {
      expect(typeof (globalThis as Record<string, unknown>).document).toBe("undefined");
      expect(typeof (globalThis as Record<string, unknown>).localStorage).toBe("undefined");
      const factory = (0, eval)(readFileSync(bundlePath!, "utf8"));
      const exported = factory((name: string) => {
        if (name === "react") return hostNamespace(rawReact);
        if (name === "react/jsx-runtime") return hostNamespace(jsx);
        if (name === "react-native") return {
          Platform: { OS: "web" }, Pressable: "NativePressable",
          ScrollView: "NativeScrollView", Text: "NativeText", View: "NativeView",
          useWindowDimensions: () => ({ fontScale: 1 }),
        };
        throw new Error(`Unexpected native runtime dependency: ${name}`);
      });
      release = exported.default({
        paseo: {
          agents: {
            list: async () => ({
              subscription: {
                subscribe: (callbacks: typeof agentHandlers) => {
                  agentHandlers = callbacks;
                },
              },
            }),
          },
        },
        addSettingsScreen: ({ Component }: { Component: React.ComponentType }) => {
          Settings = Component;
          return () => {};
        },
        addCommandCenterItem: () => () => {},
      });
      expect(jsx.jsx).not.toBe(originalJsx);
      expect(rawReact.useContext).not.toBe(originalUseContext);
      await act(async () => { await Promise.resolve(); });
      expect(agentHandlers).toBeDefined();

      function PaneHost({ serverId: _s, agentId: _a }: { serverId: string; agentId: string }) {
        return jsx.jsx("NativeWeblessSubtitle", {
          testID: "agent-pane-subtitle",
          children: "Custom Model · Low · Full access",
        });
      }
      await act(() => {
        app = create(jsx.jsx(PaneHost, { serverId: "srv_1", agentId: "ag_web_gpui" }));
      });
      expect(app!.root.findByType("NativeWeblessSubtitle").props.children)
        .toBe("Custom Model · 轻度 · 完全访问");

      await act(() => {
        agentHandlers!.snapshot!({
          entries: [{ agent: { id: "ag_web_gpui", provider: "claude" } }],
        });
      });
      expect(app!.root.findByType("NativeWeblessSubtitle").props.children)
        .toBe("Custom Model · 低 · 完全访问");

      await act(() => {
        settings = create(React.createElement(Settings!, {
          layout: { compact: false, platform: "web" },
          theme: { colors: {
            surface0: "#fff", foreground: "#111", foregroundMuted: "#555", border: "#ddd",
          } },
        }));
      });
      const copy = settings!.root
        .findAllByType("NativeText")
        .map((node) => Array.isArray(node.props.children) ? node.props.children.join("") : String(node.props.children ?? ""))
        .join("\n");
      expect(copy).toContain("原生端开关在当前运行期间有效，重新启动后默认开启。");
      expect(copy).not.toContain("开关保存在当前客户端。");
      expect(copy).toContain("切换会话或重新进入当前会话");
      expect(copy).not.toContain("平板工具栏");

      await act(() => release!());
      expect(app!.root.findByType("NativeWeblessSubtitle").props.children)
        .toBe("Custom Model · Low · Full access");
    } finally {
      if (app) await act(() => app!.unmount());
      if (settings) await act(() => settings!.unmount());
      release?.();
      error.mockRestore();
    }
    expect(jsx.jsx).toBe(originalJsx);
    expect(rawReact.createElement).toBe(originalCreate);
    expect(rawReact.useContext).toBe(originalUseContext);
  },
);
