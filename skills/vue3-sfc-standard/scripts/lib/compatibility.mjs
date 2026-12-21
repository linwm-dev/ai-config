// 按目标项目的 Vue 能力选择内部自检规则，不改变项目自身的工具配置。
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

export const supports = (version, minor) => {
  const m = version?.match(/^(\d+)\.(\d+)/);
  return Boolean(m && Number(m[1]) === 3 && Number(m[2]) >= minor);
};

export function findVueVersion(file) {
  let dir = path.dirname(path.resolve(file));
  while (true) {
    const manifest = path.join(dir, "package.json");
    if (fs.existsSync(manifest)) {
      let pkg;
      try {
        pkg = JSON.parse(fs.readFileSync(manifest, "utf8"));
      } catch {
        pkg = undefined;
      }
      const declared =
        pkg?.dependencies?.vue ??
        pkg?.devDependencies?.vue ??
        pkg?.peerDependencies?.vue;
      if (declared) {
        try {
          const actual = createRequire(manifest).resolve("vue/package.json");
          const resolved = fs.realpathSync(actual);
          const owner = fs.realpathSync(dir) + path.sep;
          const injectedRoots = (process.env.NODE_PATH ?? "")
            .split(path.delimiter)
            .filter(Boolean);
          const fromTool = injectedRoots.some((root) => {
            const base = fs.existsSync(root)
              ? fs.realpathSync(root) + path.sep
              : path.resolve(root) + path.sep;
            return resolved.startsWith(base);
          });
          if (!fromTool || resolved.startsWith(owner))
            return JSON.parse(fs.readFileSync(actual, "utf8")).version;
          // NODE_PATH 指向检查器的依赖，不能把其中的 Vue 版本误当作目标项目版本。
          const m = String(declared).match(/(\d+)\.(\d+)(?:\.(\d+))?/);
          return m ? `${m[1]}.${m[2]}.${m[3] ?? "0"}` : undefined;
        } catch {
          const m = String(declared).match(/(\d+)\.(\d+)(?:\.(\d+))?/);
          return m ? `${m[1]}.${m[2]}.${m[3] ?? "0"}` : undefined;
        }
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

export function compatibilityConfigs(files, cwd) {
  return files.map((file) => {
    const version = findVueVersion(file);
    const source = fs.readFileSync(file, "utf8");
    const setup = /<script\b[^>]*\bsetup(?:\s|>)/.test(source);
    const unavailable = [];
    if (version && !supports(version, 3))
      unavailable.push("toValue", "MaybeRefOrGetter");
    if (version && !supports(version, 5))
      unavailable.push("useTemplateRef", "useId", "onWatcherCleanup");
    const rules = {
      // 仅在支持该能力的 script setup 中执行 MUST；既有代码的合理例外用局部 disable 说明原因。
      "vue/prefer-define-options":
        setup && supports(version, 3) ? "error" : "off",
      "vue/prefer-use-template-ref":
        setup && supports(version, 5) ? "error" : "off",
    };
    if (version?.startsWith("3."))
      rules["vue/no-unsupported-features"] = ["error", { version }];
    if (unavailable.length)
      rules["no-restricted-imports"] = [
        "error",
        {
          paths: [
            {
              name: "vue",
              importNames: unavailable,
              message: `Vue ${version}: use the supported equivalent APIs.`,
            },
          ],
        },
      ];
    return {
      name: "vue3-sfc/capabilities",
      files: [path.relative(cwd, file).replaceAll("\\", "/")],
      rules,
    };
  });
}

export function configuredTargets() {
  const file = process.env.VUE_SFC_CHECK_TARGETS;
  if (!file) return [];
  const targets = JSON.parse(fs.readFileSync(file, "utf8"));
  if (
    !Array.isArray(targets) ||
    targets.some((target) => typeof target !== "string")
  )
    throw new Error("Invalid check targets");
  return compatibilityConfigs(targets, process.cwd());
}
