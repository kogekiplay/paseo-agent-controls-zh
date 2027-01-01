import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Platform } from "react-native";
import { installI18n } from "./client/i18n";
import { createSettingsScreen } from "./client/settings";
import { install, type TranslationController } from "./client/web";
import { installNative } from "./client/native";
import { paseoZhOverrides } from "./shared/paseo-i18n-zh";

declare const document: unknown;

function combineControllers(
  controls: TranslationController,
  i18n: TranslationController,
): TranslationController {
  const supported = controls.supported || i18n.supported;
  return {
    supported,
    getEnabled: () => (controls.supported ? controls.getEnabled()
      : i18n.supported ? i18n.getEnabled() : false),
    subscribe(listener) {
      const unsubControls = controls.subscribe(listener);
      const unsubI18n = i18n.subscribe(listener);
      return () => {
        unsubControls();
        unsubI18n();
      };
    },
    setEnabled(value) {
      controls.setEnabled(value);
      i18n.setEnabled(value);
    },
    refresh() {
      controls.refresh();
      i18n.refresh();
    },
    dispose() {
      i18n.dispose();
      controls.dispose();
    },
  };
}

export default function contribute(client: PluginClientContext) {
  const isWeb = Platform.OS === "web" && typeof document !== "undefined";
  const providers = new Map<string, string>();
  const providerForAgent = (agentId: string) => providers.get(agentId);
  const lifetime = new AbortController();
  const controls = isWeb
    ? install(true, providerForAgent)
    : installNative(providerForAgent);
  const initialEnabled = isWeb && controls.supported ? controls.getEnabled() : true;
  const i18n = installI18n(paseoZhOverrides, initialEnabled);
  const controller = combineControllers(controls, i18n);
  void client.paseo?.agents?.list?.({ subscribe: {}, signal: lifetime.signal })
    ?.then(({ subscription }) => {
      if (lifetime.signal.aborted || typeof subscription?.subscribe !== "function") return;
      subscription.subscribe({
        snapshot: ({ entries }) => {
          if (lifetime.signal.aborted) return;
          const next = new Map<string, string>();
          for (const { agent } of entries) next.set(agent.id, agent.provider);
          let changed = next.size !== providers.size;
          if (!changed) {
            for (const [id, provider] of next) {
              if (providers.get(id) !== provider) {
                changed = true;
                break;
              }
            }
          }
          if (!changed) return;
          providers.clear();
          for (const [id, provider] of next) providers.set(id, provider);
          controller.refresh();
        },
        update: (message) => {
          if (lifetime.signal.aborted || message.type !== "agent_update") return;
          const update = message.payload;
          if (update.kind === "upsert") {
            if (providers.get(update.agent.id) === update.agent.provider) return;
            providers.set(update.agent.id, update.agent.provider);
          } else {
            if (!providers.delete(update.agentId)) return;
          }
          controller.refresh();
        },
      });
    })
    .catch((error: unknown) => {
      if (!lifetime.signal.aborted) console.warn("[agent-controls-zh] Provider observation unavailable", error);
    });
  const removeSettings = client.addSettingsScreen({
    id: "translation",
    title: "Paseo 整体汉化",
    icon: "Languages",
    Component: createSettingsScreen(controller, { persisted: isWeb }),
  });
  const removeCommand = client.addCommandCenterItem({
    id: "settings",
    title: "Paseo 整体汉化：翻译设置",
    icon: "Languages",
    context: "global",
    onSelect: ({ openSettings }) => openSettings("translation"),
  });
  return () => {
    lifetime.abort();
    providers.clear();
    removeCommand();
    removeSettings();
    controller.dispose();
  };
}
