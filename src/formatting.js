const parserConfigurations = {
  JavaScript: { parser: "babel", plugins: ["babel", "estree"] },
  TypeScript: { parser: "typescript", plugins: ["typescript", "estree"] },
  HTML: { parser: "html", plugins: ["html"] },
  CSS: { parser: "css", plugins: ["postcss"] },
  JSON: { parser: "json", plugins: ["babel", "estree"] },
  Markdown: { parser: "markdown", plugins: ["markdown"] },
  YAML: { parser: "yaml", plugins: ["yaml"] },
  GraphQL: { parser: "graphql", plugins: ["graphql"] }
};

const pluginLoaders = {
  babel: () => import("prettier/plugins/babel"),
  estree: () => import("prettier/plugins/estree"),
  html: () => import("prettier/plugins/html"),
  postcss: () => import("prettier/plugins/postcss"),
  markdown: () => import("prettier/plugins/markdown"),
  yaml: () => import("prettier/plugins/yaml"),
  typescript: () => import("prettier/plugins/typescript"),
  graphql: () => import("prettier/plugins/graphql")
};

export async function formatCode(content, language, filepath) {
  const configuration = parserConfigurations[language];
  if (!configuration) throw new Error(`Prettier ${language} dilini desteklemiyor.`);

  const [prettier, ...plugins] = await Promise.all([
    import("prettier/standalone"),
    ...configuration.plugins.map(plugin => pluginLoaders[plugin]())
  ]);
  return prettier.format(content, {
    parser: configuration.parser,
    plugins: plugins.map(plugin => plugin.default || plugin),
    filepath,
    tabWidth: 2
  });
}
