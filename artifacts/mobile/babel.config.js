const fs = require("fs");
const path = require("path");

/**
 * Reads lucide-react-native's ESM entry index once per Babel worker to build an
 * exact symbol -> `./icons/<kebab>` lookup table (preserving all official aliases
 * such as CheckCircle2 -> circle-check, AlertCircle -> circle-alert, Sliders -> sliders-vertical).
 */
function loadLucideIconMap() {
  const map = Object.create(null);
  try {
    const entryResolved = require.resolve("lucide-react-native", { paths: [__dirname] });
    // entryResolved points to .../dist/cjs/lucide-react-native.js or .../dist/esm/lucide-react-native.mjs
    const distDir = path.resolve(path.dirname(entryResolved), "..");
    const esmEntry = path.join(distDir, "esm/lucide-react-native.mjs");
    const source = fs.readFileSync(esmEntry, "utf8");
    const exportRe = /export\s*\{([^}]+)\}\s*from\s*['"]\.\/icons\/([^'"]+)\.mjs['"]/g;
    let match;
    while ((match = exportRe.exec(source)) !== null) {
      const iconSlug = match[2];
      const specifiers = match[1].split(",");
      for (const raw of specifiers) {
        const asMatch = raw.trim().match(/^(?:default\s+as\s+)?([A-Za-z0-9_]+)$/);
        if (asMatch && asMatch[1]) {
          map[asMatch[1]] = `lucide-react-native/icons/${iconSlug}`;
        }
      }
    }
  } catch (err) {
    console.warn("[babel-lucide] Failed to build lucide-react-native icon map:", err);
  }
  return map;
}

const LUCIDE_ICON_MAP = loadLucideIconMap();

function lucideTreeShakePlugin({ types: t }) {
  return {
    name: "lumen-lucide-react-native-tree-shake",
    visitor: {
      ImportDeclaration(nodePath) {
        if (nodePath.node.source.value !== "lucide-react-native") return;
        if (nodePath.node.importKind === "type") return;
        if (!Object.keys(LUCIDE_ICON_MAP).length) return;

        const replacements = [];
        const leftovers = [];

        for (const spec of nodePath.node.specifiers) {
          if (
            t.isImportSpecifier(spec) &&
            spec.importKind !== "type" &&
            t.isIdentifier(spec.imported)
          ) {
            const targetPath = LUCIDE_ICON_MAP[spec.imported.name];
            if (targetPath) {
              replacements.push(
                t.importDeclaration(
                  [t.importDefaultSpecifier(t.identifier(spec.local.name))],
                  t.stringLiteral(targetPath)
                )
              );
              continue;
            }
          }
          leftovers.push(spec);
        }

        if (replacements.length === 0) return;
        if (leftovers.length > 0) {
          replacements.push(
            t.importDeclaration(leftovers, t.stringLiteral("lucide-react-native"))
          );
        }
        nodePath.replaceWithMultiple(replacements);
      },
    },
  };
}

module.exports = function (api) {
  const platform = api.caller((caller) => (caller ? caller.platform : undefined));
  const isWeb = platform === "web";
  api.cache.using(() => (isWeb ? "web" : "native"));

  const plugins = [lucideTreeShakePlugin];
  if (!isWeb) {
    plugins.push("react-native-reanimated/plugin");
  }

  return {
    presets: ["babel-preset-expo"],
    plugins,
  };
};
