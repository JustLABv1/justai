import { build } from "esbuild"
import { readFile, writeFile } from "node:fs/promises"
const kit = [
  "button",
  "badge",
  "card",
  "input",
  "textarea",
  "table",
  "tabs",
  "progress",
  "separator",
]
const modules = kit
  .map((name, i) => `import * as ui${i} from "./components/ui/${name}"`)
  .join("\n")
const registry = kit
  .map((name, i) => `"@/components/ui/${name}":ui${i}`)
  .join(",")
const entry =
  modules +
  "\nconst uiKit={" +
  registry +
  "};\n" +
  (await readFile("scripts/design-runtime.jsx", "utf8"))
// Designs often hang a badge over a card's edge, which the app's card clips.
const clip = "gap-(--card-spacing) overflow-hidden "
async function kitSource(name) {
  const source = await readFile(`components/ui/${name}.tsx`, "utf8")
  if (name !== "card") return source
  if (!source.includes(clip)) throw Error("The card no longer clips here")
  return source.replace(clip, "gap-(--card-spacing) ")
}
await build({
  plugins: [
    {
      name: "design-card",
      setup(build) {
        build.onLoad({ filter: /components\/ui\/card\.tsx$/ }, async () => ({
          contents: await kitSource("card"),
          loader: "tsx",
        }))
      },
    },
  ],
  stdin: { contents: entry, resolveDir: process.cwd(), loader: "jsx" },
  bundle: true,
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
  outfile: "public/design-runtime.js",
  platform: "browser",
  jsx: "automatic",
})
const files = {}
for (const name of kit)
  files[`components/ui/${name}.tsx`] = await kitSource(name)
files["lib/utils.ts"] = await readFile("lib/utils.ts", "utf8")
const pkg = JSON.parse(await readFile("package.json", "utf8"))
const deps = Object.fromEntries(
  [
    "react",
    "react-dom",
    "lucide-react",
    "recharts",
    "@base-ui/react",
    "class-variance-authority",
    "cn",
    "@tailwindcss/browser",
  ].map((name) => [name, pkg.dependencies[name]])
)
await writeFile("public/design-kit.json", JSON.stringify({ files, deps }))
