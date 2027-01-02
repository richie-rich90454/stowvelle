import { blocking, catalog, count, findSpace, MAX, volumeLiters } from "../packing.ts";
import { renderIcon } from "../icons.ts";
import {
    escapeHtml,
    formatDimensions,
    formatNumber,
    formatWeight,
    pluralize,
    createButton,
    createIconButton,
    queryElement,
    queryElements,
} from "./dom.ts";
import { context, currentPlan, save } from "./state.ts";
import type {
    CatalogItem,
    ClearGap,
    PackItem,
    PlacedPiece,
    Plan,
    Solution,
    StudioViewOptions,
} from "../types.ts";

export function thumbnailHtml(item: { kind: string; color: string }): string {
    const key = item.kind + item.color;
    if (!context.thumbs.has(key) && context.studio) {
        const source = context.studio.thumbnail(item.kind, item.color);
        context.thumbs.set(key, source);
        if (context.thumbs.size > 85)
            context.thumbs.delete(context.thumbs.keys().next().value as string);
    }
    const existing = context.thumbs.get(key);
    if (existing) {
        return `<span class="preview"><img alt="" draggable="false" src="${existing}"></span>`;
    }
    return `<span class="preview"><span style="color:${item.color}">${renderIcon("box", 28)}</span></span>`;
}

interface FallbackOptions {
    lift: string[];
    step: number;
    gap: ClearGap | null;
    selected?: string;
}

interface FallbackPiece {
    x: number;
    z: number;
    w: number;
    d: number;
    y: number;
    color: string;
    name: string;
    id: string;
    key?: string;
}

export function renderTopFallback(options: FallbackOptions): void {
    const bag = currentPlan().bag;
    const scale = Math.min(
        5,
        (queryElement("#viewport").clientWidth * 0.74) / bag.w,
        (queryElement("#viewport").clientHeight * 0.65) / bag.d,
    );
    const pieces: FallbackPiece[] = [];
    for (const [index, piece] of context.result.placed.entries()) {
        if (options.lift.includes(piece.key)) continue;
        if (options.step >= 0 && index > options.step) continue;
        pieces.push(piece);
    }
    if (options.gap) {
        pieces.push({ ...options.gap, id: "room", color: "#30cdae", name: "Free space" });
    }
    const heights = new Set<number>();
    for (const piece of pieces) heights.add(piece.y);
    const levels = Array.from(heights);
    if (!levels.length) levels.push(0);
    let html = "";
    for (const level of levels) {
        let layerHtml = "";
        for (const piece of pieces) {
            if (piece.y !== level) continue;
            const chosen = piece.key === options.selected ? "found" : "";
            layerHtml += `<button title="${escapeHtml(piece.name)}" class="${chosen}" data-id="${piece.id}" data-action="select" style="--t:${piece.color};top:${piece.z * scale}px;left:${piece.x * scale}px;width:${piece.w * scale}px;height:${piece.d * scale}px"><span>${escapeHtml(piece.name)}</span></button>`;
        }
        html += `<section><div class="small">${formatNumber(level)} cm from base</div><div class="grid-layer" style="width:${bag.w * scale + 10}px;height:${bag.d * scale + 10}px">${layerHtml}</div></section>`;
    }
    queryElement(".grid-view").innerHTML = html;
}

export function updateView(reset = false, animate = true): void {
    queryElement(".find").hidden = context.guideActive || context.roomActive;
    const plan = currentPlan();
    const card = queryElement("#focusCard");
    const note = queryElement("#viewerNote");
    const found = context.result.placed.find((piece) => piece.key === context.focusKey);
    const lift = found ? blocking(found, context.result.placed) : [];
    for (const button of queryElements<HTMLButtonElement>(".modes button")) {
        button.setAttribute("aria-pressed", String(button.dataset.id === context.viewMode));
    }
    card.hidden = true;
    note.hidden = true;
    if (!context.studio) {
        note.textContent = "WebGL is unavailable. Showing the layout by height.";
        note.hidden = false;
    } else if (context.viewMode === "apart") {
        note.textContent = "Layers spread apart for inspection";
        note.hidden = false;
    }
    if (!context.guideActive && !context.roomActive) {
        for (const rowElement of queryElements(".row")) {
            rowElement.classList.toggle(
                "chosen",
                rowElement.getAttribute("data-row") === found?.id,
            );
        }
        if (found) {
            card.hidden = false;
            let message = "Reachable from the top";
            if (lift.length) {
                const blockerText =
                    lift.length === 1 ? escapeHtml(lift[0].name) : pluralize(lift.length);
                message = `Lift ${blockerText} to reach this`;
            }
            const detail = lift.length
                ? createButton("access", message, "access", found.key)
                : `<small>${message}</small>`;
            card.innerHTML =
                thumbnailHtml(found) +
                `<div class="desc"><strong><span>${escapeHtml(found.name)}${found.qty > 1 ? " · " + (found.copy + 1) : ""}</span></strong>${detail}</div>` +
                createButton(
                    "pin",
                    renderIcon("pin", 16) + "First reach",
                    "secondary",
                    found.id,
                    "Keep this within reach from the top",
                ) +
                createIconButton("edit", "pen", "Edit item", found.id) +
                createIconButton("deselect", "x", "Clear selection");
            const pinButton = card.querySelector('[data-action="pin"]');
            if (pinButton) pinButton.setAttribute("aria-pressed", String(found.first));
        }
    }
    const options: StudioViewOptions = {
        mode: context.viewMode,
        reset,
        gap: context.roomActive ? context.ghost : null,
        selected: context.guideActive ? context.result.placed[plan.done]?.key : context.focusKey,
        lift: lift.map((piece) => piece.key),
        step: context.guideActive ? plan.done : -1,
    };
    if (context.studio) context.studio.view(options, animate);
    else renderTopFallback(options as FallbackOptions);
}

function renderMetric(
    label: string,
    iconName: string,
    numerator: number,
    denominator: number,
    unit: string,
    className = "",
): string {
    const decimals = unit === "kg" ? 2 : 1;
    const percentage = Math.min(100, (numerator / denominator) * 100);
    return `<div class="metric ${className}"><div class="metric-title">${renderIcon(iconName, 16)}${label}</div><div class="amount"><b>${formatNumber(numerator, decimals)}</b><span>/ ${formatNumber(denominator, 2)} ${unit}</span></div><div class="track"><div style="width:${percentage}%"></div></div></div>`;
}

function renderRow(item: PackItem): string {
    const outsideCount = context.result.left.filter((piece) => piece.id === item.id).length;
    const detail = outsideCount
        ? outsideCount + " outside · " + formatDimensions(item)
        : formatDimensions(item) + " · " + formatWeight(item.kg);
    const main = createButton(
        "select",
        thumbnailHtml(item) +
            `<span class="desc"><strong><span>${escapeHtml(item.name)}</span>${item.first ? renderIcon("pin", 15) : ""}</strong><small class="${outsideCount ? "bad" : ""}">${detail}</small></span>`,
        "row-main",
        item.id,
        `Locate ${item.name}${item.qty > 1 ? " (click again to cycle)" : ""}`,
    );
    const decrease = createButton(
        "dec",
        renderIcon("minus", 15),
        "",
        item.id,
        "Decrease " + item.name,
    );
    const increase = createButton(
        "inc",
        renderIcon("plus", 15),
        "",
        item.id,
        "Increase " + item.name,
        count(currentPlan().items) >= MAX,
    );
    return `<div class="row" data-row="${item.id}">
    ${main}
    <div class="qty">${decrease}<span>${item.qty}</span>${increase}</div>
    ${createIconButton("edit", "more", "Edit " + item.name, item.id, "row-more")}
  </div>`;
}

export function describeIssues(result: Solution, bag: Plan["bag"]): string {
    const problems: string[] = [];
    if (result.left.length) problems.push(pluralize(result.left.length) + " outside");
    if (result.over) problems.push(formatNumber(result.total - bag.limit, 3) + " kg over limit");
    if (result.blocked) problems.push(result.blocked + " pinned but covered");
    return problems.join(" · ");
}

export function renderList(noScroll = false): void {
    const plan = currentPlan();
    const totalItems = count(plan.items);
    const issueText = describeIssues(context.result, plan.bag);
    const existingRows = queryElement(".rows");
    const scrollOffset = noScroll && existingRows ? existingRows.scrollTop : 0;
    const addDisabled = totalItems >= MAX;
    let listHtml: string;
    if (totalItems) {
        let rows = "";
        for (const item of plan.items) rows += renderRow(item);
        listHtml = `<div class="rows">${rows}</div>`;
    } else {
        listHtml = `<div class="empty">${renderIcon("bag", 44)}<h3>Your bag is empty</h3><p>Add a piece from the catalog or enter the dimensions of your own item.</p></div>`;
    }
    let footAction: string;
    if (issueText) {
        footAction = createButton("issues", renderIcon("warn", 19) + "Review fit", "primary");
    } else if (!totalItems) {
        footAction = createButton("add", renderIcon("plus", 19) + "Add your first item", "primary");
    } else if (plan.done >= context.result.placed.length) {
        footAction = createButton("guide", renderIcon("play", 19) + "Review packing", "primary");
    } else {
        footAction = createButton(
            "guide",
            renderIcon("play", 19) + (plan.done ? "Resume packing" : "Start packing"),
            "primary",
        );
    }
    queryElement("#panel").innerHTML =
        `<div class="panel-head"><h2>Packing list <span class="counter">${totalItems}</span></h2>${createButton("add", renderIcon("plus", 17) + "Add item", "primary add", "", "", addDisabled)}</div>
  <div class="metrics">${renderMetric("Volume", "box", context.result.used, context.result.capacity, "L")}${renderMetric("Weight", "weight", context.result.total, plan.bag.limit, "kg", "mass" + (context.result.over ? " warn" : ""))}</div>
  ${issueText ? createButton("issues", renderIcon("warn", 17) + issueText, "issue") : ""}
  ${listHtml}
  <div class="panel-foot">${footAction}</div>`;
    if (scrollOffset) {
        const rowsElement = queryElement(".rows");
        if (rowsElement) rowsElement.scrollTop = scrollOffset;
    }
}

export function locationDescription(
    piece: { x: number; z: number; w: number; d: number },
    bag: Plan["bag"],
): string {
    let frontBack: string;
    if (piece.z + piece.d * 0.5 < bag.d * 0.35) frontBack = "back";
    else if (piece.z + piece.d * 0.5 > bag.d * 0.65) frontBack = "front";
    else frontBack = "middle";
    let leftRight: string;
    if (piece.x + piece.w * 0.5 < bag.w * 0.35) leftRight = "left";
    else if (piece.x + piece.w * 0.5 > bag.w * 0.65) leftRight = "right";
    else leftRight = "center";
    return frontBack + " " + leftRight;
}

export function showStep(): void {
    queryElement("#toast").hidden = true;
    context.focusKey = "";
    context.guideActive = true;
    const plan = currentPlan();
    const total = context.result.placed.length;
    const currentIndex = plan.done;
    const currentPiece = context.result.placed[currentIndex];
    const underneath: PlacedPiece[] = [];
    if (currentPiece) {
        for (const piece of context.result.placed) {
            if (
                Math.abs(piece.y + piece.h - currentPiece.y) < 0.0001 &&
                piece.x < currentPiece.x + currentPiece.w &&
                piece.x + piece.w > currentPiece.x &&
                piece.z < currentPiece.z + currentPiece.d &&
                piece.z + piece.d > currentPiece.z
            ) {
                underneath.push(piece);
            }
        }
    }
    let placementText = "";
    if (currentPiece) {
        const supports = new Set<string>();
        for (const piece of underneath) supports.add(escapeHtml(piece.name));
        const supportText = supports.size
            ? "on " + Array.from(supports).join(" and ")
            : "on the base";
        let details = `Place it in the ${locationDescription(currentPiece, plan.bag)}, ${supportText}. `;
        if (currentPiece.turned) details += "Turn it 90° in the bag. ";
        if (currentPiece.first) details += "Keep the space above it clear.";
        placementText = details;
    }
    const headline = currentPiece
        ? `Step ${currentIndex + 1} of ${total}`
        : renderIcon("checked", 18) + " " + total + " of " + total + " packed";
    const description = currentPiece
        ? placementText
        : `${formatNumber(context.result.total, 2)} kg including your bag. You have ${formatNumber(Math.max(0, plan.bag.limit - context.result.total), 2)} kg left under your limit.`;
    let checklist = "";
    for (const [index, piece] of context.result.placed.entries()) {
        const status = index === currentIndex ? "chosen" : index < currentIndex ? "done" : "";
        const marker = index < currentIndex ? renderIcon("check", 16) : String(index + 1);
        checklist += `<div class="row ${status}">${createButton(
            "jump",
            `<span class="number">${marker}</span>` +
                thumbnailHtml(piece) +
                `<span class="desc"><strong><span>${escapeHtml(piece.name)}${piece.qty > 1 ? " · " + (piece.copy + 1) : ""}</span></strong><small>${locationDescription(piece, plan.bag)} · ${formatDimensions(piece)}</small></span>`,
            "row-main",
            String(index),
            "Go to step " + (index + 1),
        )}</div>`;
    }
    const foot =
        createButton(currentIndex ? "back" : "exit", currentIndex ? "Back" : "Exit", "secondary") +
        createButton(
            currentPiece ? "next" : "restart",
            currentPiece ? renderIcon("check", 19) + "Mark packed" : "Pack again",
            "primary",
        );
    queryElement("#panel").innerHTML =
        `<div class="panel-head"><h2>${currentPiece ? "Packing guide" : "All packed"}</h2>${createIconButton("exit", "x", "Close guide")}</div>
  <div class="step"><div class="step-index">${headline}</div><div class="track"><div style="width:${(currentIndex / total) * 100}%"></div></div>
  <h3>${escapeHtml(currentPiece ? currentPiece.name : plan.name)}</h3><p>${description}</p></div>
  <div class="rows checklist">${checklist}</div>
  <div class="panel-foot">${foot}</div>`;
    updateView();
    const chosen = queryElement(".checklist .chosen");
    if (chosen) chosen.scrollIntoView({ block: "nearest" });
}

export function jumpToStep(target: number): void {
    currentPlan().done = Math.min(context.result.placed.length, Math.max(0, target));
    save();
    showStep();
}

export function exitGuide(): void {
    context.guideActive = false;
    context.roomActive = false;
    renderList(true);
    updateView();
}

export function renderRoom(): void {
    const bag = currentPlan().bag;
    const remainingKg = bag.limit - context.result.total;
    const fitting: CatalogItem[] = [];
    for (const item of catalog) {
        if (item.kind === "custom") continue;
        if (item.kg > remainingKg + 0.000001) continue;
        if (!findSpace(context.gaps, item)) continue;
        fitting.push(item);
    }
    fitting.sort((first, second) => volumeLiters(second) - volumeLiters(first));
    let optionsHtml = "";
    for (const item of fitting) {
        const chosen = context.extra && context.extra.kind === item.kind ? "chosen" : "";
        const tailIcon =
            context.extra && context.extra.kind === item.kind
                ? renderIcon("checked", 19)
                : renderIcon("room", 17);
        optionsHtml += `<div class="row ${chosen}">${createButton(
            "try",
            thumbnailHtml(item) +
                `<span class="desc"><strong>${item.name}</strong><small>${formatDimensions(item)} · ${formatWeight(item.kg)}</small></span>` +
                tailIcon,
            "row-main",
            item.kind,
        )}</div>`;
    }
    if (!optionsHtml) {
        optionsHtml =
            '<div class="empty">No catalog items fit the available gaps and weight limit.</div>';
    }
    const index = context.extra ? 0 : context.gaps.indexOf(context.ghost as ClearGap);
    const listElement = queryElement(".room-list");
    const scrollOffset = listElement ? listElement.scrollTop : 0;
    let status: string;
    if (context.extra) status = "Preview · " + escapeHtml(context.extra.name);
    else if (index === 0) status = "Largest clear space";
    else if (context.ghost) status = "Clear space " + (index + 1);
    else status = "No clear space";
    let footer: string;
    if (context.extra) {
        footer =
            createButton("room", "Cancel", "secondary") +
            createButton("place", renderIcon("plus", 18) + "Add here", "primary");
    } else if (context.ghost) {
        footer = createButton("measure", renderIcon("room", 19) + "Test a custom item", "primary");
    } else {
        footer = createButton("exit", "Back to list", "primary");
    }
    const gapText = context.ghost
        ? `${formatNumber(volumeLiters(context.ghost), 2)} L · ${locationDescription(context.ghost, bag)} · ${formatNumber(remainingKg - (context.extra ? context.extra.kg : 0), 3)} kg left${context.extra && context.ghost.turned ? " · Turn 90°" : ""}`
        : "Try a bigger bag or remove a pin.";
    const nextSpace =
        !context.extra && context.gaps.length > 1
            ? createButton(
                  "gap",
                  "Next space (" + (index + 1) + "/" + context.gaps.length + ")",
                  "next-gap",
              )
            : "";
    queryElement("#panel").innerHTML =
        `<div class="panel-head"><h2>Find room</h2>${createIconButton("exit", "x", "Close room finder")}</div>
  <div class="step room-info"><div class="step-index">${status}</div>
  <h3>${context.ghost ? formatDimensions(context.ghost) : "Every surface is covered"}</h3>
  <p>${gapText}</p>
  ${nextSpace}</div>
  <div class="room-title">Fits without moving anything</div>
  <div class="rows room-list">${optionsHtml}</div>
  <div class="panel-foot">${footer}</div>`;
    queryElement(".room-list").scrollTop = scrollOffset;
}
