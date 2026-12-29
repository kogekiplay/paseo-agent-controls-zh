import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";
import { buildI18nPatch } from "../client/i18n";
import {
  englishWords,
  hasMatchingInterpolations,
  interpolations,
  shouldApplyI18nOverride,
} from "../shared/i18n-guard";
import { paseoZhOverrides } from "../shared/paseo-i18n-zh";

function* entries(node: object, prefix = ""): Generator<[string, string]> {
  const items = Object.entries(node);
  expect(Object.getPrototypeOf(node), prefix).toBe(Object.prototype);
  expect(items.length, prefix).toBeGreaterThan(0);
  for (const [key, value] of items) {
    const path = prefix ? `${prefix}.${key}` : key;
    expect(key, path).toMatch(/^[\w-]+$/);
    expect(["constructor", "__proto__", "prototype"], path).not.toContain(key);
    if (typeof value === "object" && value !== null) {
      yield* entries(value, path);
    } else {
      expect(typeof value, path).toBe("string");
      expect(value.trim(), path).not.toBe("");
      yield [path, value];
    }
  }
}

it("contains only valid nested keys and non-empty translations", () => {
  expect(Array.from(entries(paseoZhOverrides))).not.toHaveLength(0);
});

it("translates English labels on key Paseo surfaces", () => {
  expect(paseoZhOverrides).toMatchObject({
    shell: { commandCenter: { agent: "智能体" } },
    message: { waitingOnAgents: "正在等待智能体" },
    subagents: {
      title: "子智能体",
      pillLabelOne: "1 个子智能体",
      pillLabelMany: "{{count}} 个子智能体",
      detachTooltip: "分离子智能体",
      archiveTooltip: "归档子智能体",
      archiveFinishedAction: "归档已完成的子智能体",
    },
    sidebar: {
      noProject: { createWorkspace: "新建无项目的工作区" },
      project: { actions: { openFolder: "在文件管理器中打开" } },
    },
    composer: {
      attachments: { addFile: "上传文件" },
    },
    agentControls: {
      thinking: { title: "思考强度", extraHigh: "极高" },
      mode: { title: "权限模式", searchPlaceholder: "搜索模式…" },
      features: { title: "功能", open: "打开智能体功能" },
      hints: { thinking: "思考模式", model: "切换模型" },
    },
    workspace: {
      tabs: {
        toasts: {
          reloadedAgentHistoryDiverged: "已重新加载智能体，但提供方的历史记录与此对话不一致，因此未同步",
        },
      },
      git: {
        actions: {
          commit: { label: "提交" },
          pull: { label: "拉取" },
          push: { label: "推送" },
          mergePr: { squash: "压缩合并 PR", rebase: "变基合并 PR" },
          unavailable: { pushUpstreamGone: "此分支跟踪的远程分支已不存在，无法推送" },
        },
      },
    },
    workspaceSwitcher: {
      title: "最近的工作区",
      empty: "暂无最近使用的工作区",
    },
    settings: {
      project: { removeHint: "从 Paseo 移除此项目，不会删除磁盘上的文件" },
      host: {
        agentProfiles: { systemPromptLabel: "系统提示词" },
        workspaces: {
          archiveAfterMerge: { label: "自动归档已合并 PR 的工作区" },
        },
        terminalAgents: { title: "终端智能体" },
        tools: {
          updateHostForGroups: "更新此主机后，可单独配置各工具组",
          groups: { changeRequests: { hint: "监控 PR 和 MR 的更新" } },
        },
      },
      providers: { models: { resetShownLabel: "在选择器中显示全部模型" } },
      shortcuts: {
        help: {
          switchRecentWorkspace: "切换到最近使用的工作区",
          switchRecentWorkspaceReverse: "反向切换最近使用的工作区",
        },
      },
    },
  });
});

const appContents = "/Applications/Paseo.app/Contents";
const appInfo = join(appContents, "Info.plist");
const bundleDirectory = join(appContents, "Resources/app-dist/_expo/static/js/web");
const hostVersionMatch = existsSync(appInfo)
  ? readFileSync(appInfo, "utf8").match(/<key>CFBundleShortVersionString<\/key>\s*<string>0\.(17|18|19|20|21|22|23)\.(\d+)<\/string>/)
  : undefined;
const hostSeries = Number(hostVersionMatch?.[1]);
const is0182OrLater = hostSeries > 18 || (hostSeries === 18 && Number(hostVersionMatch?.[2]) >= 2);
const bundleFiles = hostVersionMatch && existsSync(bundleDirectory)
  ? readdirSync(bundleDirectory).filter((file) => /^(?:__common|index|zh-CN)-.*\.js$/.test(file))
  : [];

// Only allow missing keys when they were added or removed in a known release.
const addedIn018 = [
  "workspace.git.actions.unavailable.pushUpstreamGone",
  "desktop.updates.status.downloadingProgress",
  "desktop.updates.status.downloadAvailable",
  "desktop.updates.status.downloadAvailableWithLastChecked",
  "settings.host.agentProfiles.sectionDescription",
  "settings.host.agentProfiles.systemPromptLabel",
  "settings.host.agentProfiles.systemPromptHint",
];
const removedIn018 = [
  "onboarding.setup.steps.phone.tailscale.hint",
  "settings.host.pairDevices.rowHint",
];
const addedIn0182 = [
  "settings.providers.models.shownInfo",
  "settings.providers.models.allShown",
  "settings.providers.models.resetShownLabel",
  "settings.providers.models.shownReset",
  "settings.providers.models.failedToSaveShown",
];
const addedIn019 = [
  "workspace.tabs.toasts.reloadedAgentHistoryDiverged",
  "settings.host.tools.updateHostForGroups",
  "settings.host.tools.groups.changeRequests.hint",
];
const removedIn019 = [
  "workspace.scripts.routes.paseo",
  "pairing.direct.helper",
];
const addedIn020 = [
  "shell.commandCenter.agent",
  "settings.shortcuts.help.switchRecentWorkspace",
  "settings.shortcuts.help.switchRecentWorkspaceReverse",
  "workspaceSwitcher.title",
  "workspaceSwitcher.empty",
];
const addedIn021 = [
  "message.waitingOnAgents",
  "settings.project.removeHint",
];
const removedIn021 = [
  "agentList.archiveSheet.hostOffline",
  "agentList.archiveSheet.runningAgent",
  "workspace.route.recovery.archivedTitle",
  "workspace.route.recovery.restoreDescription",
  "workspace.route.recovery.restoringTitle",
  "sidebar.project.empty.description",
  "openProject.tiles.addProject.title",
  "openProject.tiles.setupProviders.title",
  "openProject.tiles.pairDevice.description",
];
const addedIn022 = [
  "settings.host.workspaces.archiveAfterMerge.label",
  "settings.host.workspaces.archiveAfterMerge.description",
  "settings.host.terminalAgents.title",
  "settings.host.terminalAgents.hooks.label",
  "settings.host.terminalAgents.hooks.description",
  "workspace.tabs.toasts.agentArchived",
  "workspace.tabs.toasts.agentsArchivedCount",
  "workspace.git.actions.archiveWarning.runningAgent",
  "workspace.git.actions.archiveWarning.runningAgents",
  "sidebar.noProject.createWorkspace",
  "sidebar.project.confirmations.removeMessage",
  "sidebar.project.confirmations.removeMessageDisposingWorktrees",
  "sidebar.project.confirmations.removeMessageDisposingWorktreesWithAgents",
  "sidebar.project.confirmations.agentCount_one",
  "sidebar.project.confirmations.agentCount_other",
  "sidebar.project.confirmations.runningAgentCount_one",
  "sidebar.project.confirmations.runningAgentCount_other",
  "newWorkspace.errors.noProjectUnsupported",
];
const removedIn022 = [
  "settings.about.releaseChannel.beta",
];
const removedIn023 = [
  "agentPanel.states.archivingSubtitle",
  "workspace.tabs.confirmations.bulk.all",
  "workspace.tabs.confirmations.bulk.agentsAndTerminals",
  "workspace.tabs.confirmations.bulk.terminalsAndTabs",
  "workspace.tabs.confirmations.bulk.agentsAndTabs",
  "workspace.tabs.confirmations.bulk.terminals",
  "workspace.tabs.confirmations.bulk.agents",
  "workspace.header.toasts.terminalQueued",
  "workspace.git.actions.pullAndPush.label",
  "workspace.git.actions.pullAndPush.pending",
  "workspace.git.actions.pullAndPush.success",
  "workspace.git.actions.unavailable.pushUpstreamGone",
  "workspace.git.actions.unavailable.pullAndPushNoRemote",
  "workspace.git.actions.unavailable.pullAndPushDirty",
  "workspace.git.actions.unavailable.pullAndPushNoIncoming",
  "workspace.git.actions.unavailable.pullAndPushInSync",
  "workspace.git.actions.unavailable.pullAndPushNothingToPush",
  "workspace.git.actions.unavailable.mergePrNoGithub",
  "workspace.git.actions.unavailable.mergePrNoForge",
  "workspace.git.actions.unavailable.mergePrMissing",
  "workspace.git.actions.unavailable.mergePrDraft",
  "workspace.git.actions.unavailable.mergePrMerged",
  "workspace.git.actions.unavailable.mergePrClosed",
  "workspace.git.actions.unavailable.mergePrConflicts",
  "workspace.git.actions.unavailable.mergePrQueue",
  "workspace.git.actions.unavailable.mergePrNotReady",
  "workspace.git.actions.toasts.failedPullAndPush",
  "settings.providers.list.add",
  "settings.providers.detail.status",
  "settings.providers.detail.removeHint",
  "settings.providers.actions.remove",
];
const changedPlaceholdersIn023 = new Set([
  "agentPanel.unavailable.showWhenOnline",
  "agentPanel.unavailable.showAgainWhenReachable",
]);

type MetroExports = Record<string, unknown>;
type LocaleFactory = (
  global: undefined,
  requireModule: (id: number) => MetroExports,
  importDefault: undefined,
  importAll: undefined,
  module: { exports: MetroExports },
  exports: MetroExports,
  dependencies: number[],
) => void;

function loadHostDictionary(): MetroExports {
  const definitions = new Map<number, { factory: LocaleFactory; dependencies: number[] }>();
  const hasLocaleChunk = bundleFiles.some((file) => file.startsWith("zh-CN-"));
  let localeId: number | undefined;
  // The split bundle also has a barrel that re-exports `en` and `zhCN`.
  // Start from the actual zh-CN chunk when present, then follow Metro IDs
  // so only the locale factories and their dependencies run.
  for (const file of bundleFiles) {
    const canDefineLocale = file.startsWith(hasLocaleChunk ? "zh-CN-" : "index-");
    for (const line of readFileSync(join(bundleDirectory, file), "utf8").split("\n")) {
      if (!line.startsWith("__d(function") || !/,"(?:en|zhCN|pluginGallery|pluginSettings|mcpServer|importSession)",\{enumerable:!0,get:function/.test(line)) continue;
      runInNewContext(line, {
        __d(factory: LocaleFactory, id: number, dependencies: number[]) {
          definitions.set(id, { factory, dependencies });
          if (canDefineLocale && line.includes(',"zhCN",{enumerable:!0,get:function')) {
            if (localeId !== undefined && localeId !== id) {
              throw new Error("Multiple Paseo zhCN locale modules found");
            }
            localeId = id;
          }
        },
      }, { timeout: 1_000 });
    }
  }
  if (localeId === undefined) throw new Error("Paseo locale module not found: zhCN");

  const modules = new Map<number, { exports: MetroExports }>();
  function loadModule(id: number): MetroExports {
    const cached = modules.get(id);
    if (cached) return cached.exports;
    const definition = definitions.get(id);
    if (!definition) throw new Error(`Missing Paseo locale module ${id}`);
    const module = { exports: {} };
    modules.set(id, module);
    const { factory, dependencies } = definition;
    factory(undefined, loadModule, undefined, undefined, module, module.exports, dependencies);
    return module.exports;
  }
  const locale = runInNewContext("loadModule(localeId).zhCN", { loadModule, localeId }, { timeout: 1_000 });
  if (!locale || typeof locale !== "object") throw new Error("Paseo did not export its zhCN dictionary");
  return locale as MetroExports;
}

function lookup(root: unknown, path: string): unknown {
  let node = root;
  for (const key of path.split(".")) {
    if (!node || typeof node !== "object" || !Object.hasOwn(node, key)) return undefined;
    node = (node as Record<string, unknown>)[key];
  }
  return node;
}

it.skipIf(bundleFiles.length === 0)("matches built-in Paseo 0.17.x through 0.23.x keys and interpolation tokens", () => {
  const host = loadHostDictionary();
  const allowedMissing = new Set([
    ...(hostSeries < 18 ? addedIn018 : removedIn018),
    ...(is0182OrLater ? ["workspace.tabs.toasts.filePathCopiedLabel"] : addedIn0182),
    ...(hostSeries < 19 ? addedIn019 : removedIn019),
    ...(hostSeries < 20 ? addedIn020 : []),
    ...(hostSeries < 21 ? addedIn021 : removedIn021),
    ...(hostSeries < 22 ? addedIn022 : removedIn022),
    ...(hostSeries >= 23 ? removedIn023 : []),
  ]);
  let skippedPureZh = 0;
  let skippedPlaceholderMismatch = 0;
  let appliedCount = 0;
  for (const [path, translation] of entries(paseoZhOverrides)) {
    const original = lookup(host, path);
    if (original === undefined && allowedMissing.has(path)) continue;
    expect(typeof original, path).toBe("string");
    const hostText = original as string;
    if (hostSeries >= 23) {
      if (!hasMatchingInterpolations(hostText, translation)) {
        expect(changedPlaceholdersIn023.has(path), `${path}: unexpected placeholder mismatch with "${hostText}"`).toBe(true);
        expect(shouldApplyI18nOverride(hostText, translation), path).toBe(false);
        skippedPlaceholderMismatch += 1;
        continue;
      }
      if (!shouldApplyI18nOverride(hostText, translation)) {
        skippedPureZh += 1;
        continue;
      }
      appliedCount += 1;
      expect(interpolations(translation), path).toEqual(interpolations(hostText));
      const remainingWords = new Set(englishWords(translation));
      expect(
        englishWords(hostText).some((word) => !remainingWords.has(word)),
        `${path}: override must translate English words still present in "${hostText}"`,
      ).toBe(true);
      continue;
    }
    expect(interpolations(translation), path).toEqual(interpolations(hostText));
    if (hostSeries >= 18) {
      const remainingWords = new Set(englishWords(translation));
      expect(
        englishWords(hostText).some((word) => !remainingWords.has(word)),
        `${path}: override must translate English words still present in "${hostText}"`,
      ).toBe(true);
    }
  }
  if (hostSeries >= 23) {
    expect(skippedPureZh).toBeGreaterThanOrEqual(600);
    expect(skippedPlaceholderMismatch).toBe(changedPlaceholdersIn023.size);
    expect(appliedCount).toBeGreaterThan(0);

    const originals: Record<string, unknown> = {};
    const patch = buildI18nPatch(paseoZhOverrides, host, originals);
    expect(patch).not.toBeNull();
    const patchedEntries = Array.from(entries(patch!));
    expect(patchedEntries).toHaveLength(appliedCount);
    expect(Array.from(entries(originals))).toHaveLength(appliedCount);
    for (const [path, translation] of patchedEntries) {
      const hostText = lookup(host, path) as string;
      expect(shouldApplyI18nOverride(hostText, translation), path).toBe(true);
      expect(lookup(originals, path), path).toBe(hostText);
    }
    expect(lookup(patch, "sidebar.worktreeSetup.title")).toBe("设置工作树脚本");
    expect(lookup(patch, "agentAutocomplete.loadingCommands")).toBe("正在加载命令…");
    expect(lookup(patch, "settings.appearance.theme.options.zinc")).toBe("锌灰");
    expect(lookup(patch, "agentControls.thinking.selectWithValue")).toBeUndefined();
    expect(lookup(patch, "agentControls.mode.selectWithValue")).toBeUndefined();
    expect(lookup(patch, "agentPanel.unavailable.showWhenOnline")).toBeUndefined();
    expect(lookup(patch, "agentPanel.unavailable.showAgainWhenReachable")).toBeUndefined();
    expect(lookup(patch, "subagents.title")).toBeUndefined();
  }
});
