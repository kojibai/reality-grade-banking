import { readFileSync } from "node:fs";

// Extract the frozen arithmetic without constructing an unused, epoch-based
// default clock on SDK import. Explicit KaiTimeSource parameters are unchanged.
export const sdkKaiImports = {
  name: "sdk-kai-imports",
  setup(builder) {
    builder.onLoad({ filter: /[\\/]app[\\/]utils[\\/]kai_pulse\.ts$/ }, ({ path }) => {
      const source = readFileSync(path, "utf8");
      const eager = "const kaiTimeSource = new KaiTimeSource();\nexport const getKaiTimeSource = () => kaiTimeSource;";
      if (!source.includes(eager)) throw Error("SDK_KAI_DEFAULT_CHANGED");
      return { loader: "ts", contents: source.replace(eager,
        "let kaiTimeSource: KaiTimeSource | undefined;\nexport const getKaiTimeSource = () => kaiTimeSource ??= new KaiTimeSource();") };
    });
  },
};
