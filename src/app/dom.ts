import { renderIcon } from "../icons.ts";
import type { Bag, CatalogItem, PackItem } from "../types.ts";

export function queryElement<T extends Element = HTMLElement>(selector: string): T {
    return document.querySelector(selector) as T;
}

export function queryElements<T extends Element = HTMLElement>(selector: string): T[] {
    return Array.from(document.querySelectorAll(selector)) as T[];
}

export function escapeHtml(value: unknown): string {
    return String(value).replace(/[&<>"']/g, (character) => {
        if (character === "&") return "&amp;";
        if (character === "<") return "&lt;";
        if (character === ">") return "&gt;";
        if (character === '"') return "&quot;";
        return "&#39;";
    });
}

export function formatNumber(value: number, decimals = 1): string {
    return Number(value.toFixed(decimals)).toString();
}

export function formatDimensions(item: { w: number; d: number; h: number }): string {
    return [item.w, item.d, item.h].map((value) => formatNumber(value, 2)).join(" × ") + " cm";
}

export function formatWeight(kilograms: number): string {
    if (kilograms < 1) return formatNumber(kilograms * 1000) + " g";
    return formatNumber(kilograms, 2) + " kg";
}

export function pluralize(amount: number, noun = "item"): string {
    return amount + " " + noun + (amount === 1 ? "" : "s");
}

export function createButton(
    action: string,
    contents: string,
    className = "",
    dataId = "",
    label = "",
    disabled = false,
): string {
    const attributes = label
        ? `title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}"`
        : "";
    const disabledAttribute = disabled ? "disabled" : "";
    return `<button type="button" data-action="${action}" data-id="${escapeHtml(dataId)}" class="${className}" ${attributes} ${disabledAttribute}>${contents}</button>`;
}

export function createIconButton(
    action: string,
    iconName: string,
    title: string,
    dataId = "",
    className = "icon",
): string {
    return createButton(action, renderIcon(iconName, 18), className, dataId, title);
}

export function createGlyph(iconName: string, className = ""): string {
    return `<span class="glyph ${className}">${renderIcon(iconName)}</span>`;
}

export function createChoice(
    action: string,
    iconName: string,
    title: string,
    subtitle: string,
    dataId = "",
    className = "",
): string {
    const drawing = iconName ? createGlyph(iconName) : "";
    const description = `<span class="desc"><strong>${escapeHtml(title)}</strong><small>${escapeHtml(subtitle)}</small></span>`;
    return createButton(action, drawing + description, "choice " + className, dataId);
}

export function hydrateIcons(): void {
    for (const placeholder of queryElements("[data-i]")) {
        placeholder.outerHTML = renderIcon(placeholder.getAttribute("data-i") || "");
    }
}

export const SPACER = '<span class="spacer"></span>';
export const RULE = '<div class="rule"></div>';

export function createSubmitButton(text: string): string {
    return `<button class="primary" type="submit">${text}</button>`;
}

export function createField(
    key: string,
    label: string,
    value: unknown,
    minimum?: number,
    maximum?: number,
    step = 0.1,
): string {
    let inputAttributes: string;
    if (minimum === undefined) {
        inputAttributes = 'type="text" required maxlength="48" pattern=".*\\S.*"';
    } else {
        inputAttributes = `type="number" inputmode="decimal" required min="${minimum}" max="${maximum}" step="${step}"`;
    }
    return `<label class="field">${label}<input name="${key}" ${inputAttributes} value="${escapeHtml(value)}"></label>`;
}

const dimensionLabels = ["Length", "Width", "Height"];

export function createDimensionFields(item: Bag | PackItem | CatalogItem, isBag = false): string {
    let html = '<div class="fields">';
    for (let index = 0; index < 3; index++) {
        const key = ["w", "d", "h"][index];
        html += createField(
            key,
            dimensionLabels[index] + " (cm)",
            item[key as "w" | "d" | "h"],
            isBag ? 3 : 0.1,
            200,
            0.01,
        );
    }
    return html + "</div>";
}

const numericFieldNames = ["w", "d", "h", "kg", "limit", "qty"];

export function readFormFields<T extends object>(form: HTMLFormElement, target: T): T {
    const fields = target as Record<string, unknown>;
    const data = new FormData(form);
    for (const key of numericFieldNames) {
        if (data.has(key)) fields[key] = Number(data.get(key));
    }
    if (data.has("name")) fields.name = String(data.get("name")).trim();
    if (data.has("color")) {
        fields.color = data.get("color");
        fields.first = data.has("first");
        fields.turn = data.has("turn");
    }
    if (data.has("type")) fields.type = data.get("type");
    return target;
}
