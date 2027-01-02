import { escapeHtml, formatDimensions, formatNumber, formatWeight, queryElement } from "./dom.ts";
import { describeIssues, locationDescription } from "./render.ts";
import { closeDialog } from "./dialogs.ts";
import { context, currentPlan } from "./state.ts";
import type { ExpandedItem, PlacedPiece } from "../types.ts";
import type { PackItem } from "../types.ts";

function cleanFileName(): string {
    return (
        currentPlan()
            .name.replace(/[\\/:*?"<>|]/g, "-")
            .slice(0, 48) + " - Stowvelle"
    );
}

function downloadFile(blob: Blob, extension: string): void {
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = cleanFileName() + "." + extension;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    closeDialog();
}

function drawPlanImage(): string {
    if (context.studio) return context.studio.snapshot();
    const canvas = document.createElement("canvas");
    const graphics = canvas.getContext("2d");
    const bag = currentPlan().bag;
    canvas.width = 1152;
    canvas.height = 866;
    const scale = Math.min(1120 / bag.w, 840 / bag.d);
    if (graphics) {
        graphics.translate((1152 - bag.w * scale) / 2, (866 - bag.d * scale) / 2);
        graphics.fillStyle = "#d5deeb";
        graphics.fillRect(0, 0, scale * bag.w, scale * bag.d);
        for (const piece of context.result.placed) {
            graphics.fillStyle = piece.color;
            graphics.fillRect(piece.x * scale, piece.z * scale, piece.w * scale, piece.d * scale);
            graphics.font = "bold 21px Arial";
            graphics.fillStyle = "#111";
            graphics.fillText(
                piece.name,
                piece.x * scale + 6,
                piece.z * scale + 28,
                Math.max(1, piece.w * scale - 12),
            );
        }
    }
    return canvas.toDataURL();
}

function summaryLines(): string[] {
    const plan = currentPlan();
    const bag = plan.bag;
    return [
        plan.name + " · Stowvelle",
        bag.name +
            " · " +
            formatDimensions(bag) +
            " · " +
            formatNumber(context.result.used) +
            " / " +
            formatNumber(context.result.capacity) +
            " L placed · " +
            formatNumber(context.result.total, 2) +
            " / " +
            bag.limit +
            " kg listed",
        describeIssues(context.result, bag) || "All listed items placed",
        "Packing order (front is the handle side)",
    ];
}

export async function exportImage(): Promise<void> {
    const picture = new Image();
    picture.src = drawPlanImage();
    await picture.decode();
    const canvas = document.createElement("canvas");
    const graphics = canvas.getContext("2d");
    const width = (canvas.width = Math.max(1280, picture.width));
    canvas.height = (width * picture.height) / picture.width + 170;
    if (graphics) {
        graphics.fillStyle = "#f4f6fa";
        graphics.fillRect(0, 0, width, canvas.height);
        graphics.drawImage(picture, 0, 92, width, canvas.height - 170);
        graphics.fillStyle = "#1c2438";
        graphics.font = "bold 40px Stow, Arial";
        graphics.fillText(summaryLines()[0], 48, 68, width - 96);
        graphics.font = "24px Stow, Arial";
        graphics.fillText(summaryLines()[1], 48, canvas.height - 40, width - 96);
    }
    canvas.toBlob((blob) => {
        if (blob) downloadFile(blob, "png");
        else context.callbacks.toast("Unable to render image");
    });
}

export function exportChecklist(): void {
    const plan = currentPlan();
    const lines = summaryLines();
    for (const [index, piece] of context.result.placed.entries()) {
        const checkbox = index < plan.done ? "x" : " ";
        lines.push(
            `[${checkbox}] ${index + 1}. ${piece.name} · ${formatDimensions(piece)} · ${formatWeight(piece.kg)} · ${locationDescription(piece, plan.bag)} · ${formatNumber(piece.y, 2)} cm above base${piece.first ? " · First reach" : ""}`,
        );
    }
    for (const piece of context.result.left) lines.push("Outside: " + piece.name);
    downloadFile(new Blob([lines.join("\r\n")], { type: "text/plain;charset=utf-8" }), "txt");
}

export async function printPlan(): Promise<void> {
    closeDialog();
    const plan = currentPlan();
    const lines = summaryLines();
    let tableRows = "";
    function appendRow(
        piece: PackItem | PlacedPiece | ExpandedItem,
        stepText: string,
        positionText: string,
        heightText: string,
    ): void {
        tableRows += `<tr><td>${stepText}</td><td>${escapeHtml(piece.name)}${piece.first ? " *" : ""}</td><td>${formatDimensions(piece)}</td><td>${formatWeight(piece.kg)}</td><td>${positionText}</td><td>${heightText}</td></tr>`;
    }
    for (const [index, piece] of context.result.placed.entries()) {
        appendRow(
            piece,
            (index < plan.done ? "✓ " : "□ ") + (index + 1),
            locationDescription(piece, plan.bag),
            formatNumber(piece.y, 2) + " cm",
        );
    }
    for (const piece of context.result.left) appendRow(piece, "—", "Outside", "—");
    queryElement("#printing").innerHTML =
        `<h2>${escapeHtml(lines[0])}</h2><p>${escapeHtml(lines[1])} · ${escapeHtml(lines[2])}</p><img alt="Current view" src="${drawPlanImage()}"><p>${lines[3]}</p>
    <table><thead><tr><th>Step</th><th>Item</th><th>L × W × H</th><th>Weight</th><th>Position</th><th>Above base</th></tr></thead><tbody>${tableRows}</tbody></table><p>* First reach. Estimates use rectangular envelopes and include ${formatWeight(plan.bag.kg)} of empty container weight.</p>`;
    await queryElement<HTMLImageElement>("#printing img").decode();
    window.print();
}

export function exportJson(): void {
    const contents = JSON.stringify({ stowvelle: 1, plan: currentPlan() }, null, 2);
    downloadFile(new Blob([contents], { type: "application/json" }), "json");
}
