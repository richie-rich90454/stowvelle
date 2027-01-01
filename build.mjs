import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const read = (f) => readFileSync(f, "utf8");
const js = await build({
    entryPoints: ["src/main.js"],
    bundle: true,
    write: false,
    platform: "browser",
    minify: true,
    target: "es2020",
    legalComments: "none",
    format: "iife",
});
const font = readFileSync(
    "node_modules/@fontsource-variable/noto-sans/files/noto-sans-latin-wght-normal.woff2",
).toString("base64");
const html = read("src/document.html")
    .replace("/*STYLE*/", () => read("src/theme.css").replace("FONTSRC", font))
    .replace("/*CODE*/", () => js.outputFiles[0].text.replace(/<\/script/gi, "<\\/script"))
    .replace(
        "<!--LICENSE-->",
        () =>
            "<!--\n" +
            ["three", "@fontsource-variable/noto-sans"]
                .map((name) => read("node_modules/" + name + "/LICENSE"))
                .join("\n")
                .replaceAll("--", "—") +
            "\n-->",
    );
mkdirSync("dist", { recursive: true });
writeFileSync("dist/index.html", html);
console.log("Stowvelle • " + Math.round(Buffer.byteLength(html) / 1024) + " KiB");
