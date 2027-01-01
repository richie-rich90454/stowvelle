import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const notices = () => ({
    name: "stowvelle-notices",
    transformIndexHtml(html) {
        const text = ["three", "@fontsource-variable/noto-sans"]
            .map((name) => readFileSync(`node_modules/${name}/LICENSE`, "utf8"))
            .join("\n")
            .replaceAll("--", "—");
        return html.replace("<!--LICENSE-->", `<!--\n${text}\n-->`);
    },
});

export default defineConfig({
    plugins: [
        notices(),
        viteSingleFile({ removeViteModuleLoader: true, outputFileName: "index.html" }),
    ],
    build: {
        target: "es2020",
        rolldownOptions: {
            input: "src/document.html",
        },
    },
});
