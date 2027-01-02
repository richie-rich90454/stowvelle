import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

function escapeHtmlCommentClose(text) {
    return text.replaceAll("-->", "-- >");
}

function embeddedLicenseNotices() {
    return {
        name: "stowvelle-embedded-license-notices",
        transformIndexHtml(html) {
            const thirdPartyLicenses = ["three", "@fontsource-variable/noto-sans"].map(
                (packageName) => readFileSync(`node_modules/${packageName}/LICENSE`, "utf8"),
            );
            const allNotices = [readFileSync("LICENSE", "utf8"), ...thirdPartyLicenses];
            const comment = `<!--\n${allNotices.map(escapeHtmlCommentClose).join("\n")}\n-->`;
            return html.replace("<!--LICENSE-->", () => comment);
        },
    };
}

export default defineConfig({
    plugins: [
        embeddedLicenseNotices(),
        viteSingleFile({ removeViteModuleLoader: true, outputFileName: "index.html" }),
    ],
    build: {
        target: "es2020",
        rolldownOptions: {
            input: "src/document.html",
        },
    },
});
