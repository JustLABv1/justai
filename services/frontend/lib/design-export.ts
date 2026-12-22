import {
  theme,
  type Artifact,
  designFile,
  repairImports,
} from "./design-artifact.ts"

export function downloadFile(name: string, data: Blob) {
  const url = URL.createObjectURL(data)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

export async function exportProject(files: Artifact[], selected: number) {
  const { zipSync, strToU8 } = await import("fflate")
  const response = await fetch("/design-kit.json")
  if (!response.ok) throw Error(response.statusText)
  const kit = await response.json()
  const project: Record<string, string> = {
    ...kit.files,
    "package.json": JSON.stringify(
      {
        name: "justai-design",
        private: true,
        type: "module",
        scripts: { dev: "vite", build: "vite build" },
        dependencies: kit.deps,
        devDependencies: { vite: "^7.0.0" },
      },
      null,
      2
    ),
    "vite.config.js":
      'import {fileURLToPath} from "node:url";export default {esbuild:{jsx:"automatic"},resolve:{alias:{"@":fileURLToPath(new URL(".",import.meta.url))}}}',
    "index.html": `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style type="text/tailwindcss">${theme}</style></head><body><div id="root"></div><script type="module" src="/main.jsx"></script></body></html>`,
    "main.jsx": `import React from "react";import {createRoot} from "react-dom/client";import "@tailwindcss/browser";import App from "./Variant${selected + 1}.tsx";createRoot(document.getElementById("root")).render(<App/>);`,
    "README.md":
      "# JustAI Design\nReview generated source before running. Install with npm install and run npm run dev. Change the Variant import in main.jsx to switch designs.",
  }
  files.forEach((f, i) => {
    if (designFile(f))
      project["Variant" + (i + 1) + ".tsx"] = repairImports(f.code, kit.files)
  })
  const zip = zipSync(
    Object.fromEntries(
      Object.entries(project).map(([name, value]) => [name, strToU8(value)])
    )
  )
  downloadFile(
    "justai-design.zip",
    new Blob([new Uint8Array(zip)], { type: "application/zip" })
  )
}

export function fileName(file: Artifact, index: number) {
  const extension = designFile(file)
    ? "tsx"
    : ({
        slides: "md",
        mermaid: "mmd",
        python: "py",
        javascript: "js",
        typescript: "ts",
        bash: "sh",
        shell: "sh",
        markdown: "md",
        text: "txt",
      }[file.language] ?? file.language)
  const name = file.name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "")
  return `${name || "variant-" + (index + 1)}.${extension}`
}
