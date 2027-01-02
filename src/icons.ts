export type IconName = keyof typeof iconPaths;

const iconPaths = {
    room: '<path d="M3 9V5q0-2 2-2h4m6 0h4q2 0 2 2v4m0 6v4q0 2-2 2h-4m-6 0H5q-2 0-2-2v-4M8 12h8m-4-4v8"/>',
    folder: '<path d="M3 7V5a1.7 1.7 0 0 1 1.7-1.7h4.4l2.6 2.8h7.6A1.7 1.7 0 0 1 21 7.8v10.4a1.7 1.7 0 0 1-1.7 1.7H4.7A1.7 1.7 0 0 1 3 18.2z"/><path d="M3 9.5h18"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    checked: '<path d="m5 12 4 4 10-10"/><circle cx="12" cy="12" r="9.5"/>',
    undo: '<path d="M9 5 3 11l6 6M3 11h10q7 0 7 7"/>',
    redo: '<path d="m15 5 6 6-6 6m6-6H11q-7 0-7 7"/>',
    export: '<path d="M12 15V3m-5 5 5-5 5 5M4 14v4q0 3 3 3h10q3 0 3-3v-4"/>',
    help: '<circle cx="12" cy="12" r="9.4"/><path d="M9.3 9a2.8 2.8 0 1 1 4.1 2.5q-1.4.8-1.4 2m0 3.4v.1"/>',
    pen: '<path d="m15.4 4.6 4 4M4 20l4.7-.9L21 6.7c1.45-1.45-2.35-5.25-3.8-3.8L4.8 15.3z"/>',
    box: '<path d="m12 2 9 5v10l-9 5-9-5V7zm-9 5 9 5 9-5m-9 5v10"/>',
    top: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M11 3v18m0-10h10"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7zm-10 10 10 5 10-5M2 17l10 5 10-5"/>',
    orbit: '<path d="M4.6 8.5C-1 11 1 16 12 16c11 0 13-5 7.4-7.5M9 13l3 3-3 3"/><path d="M8 10c.5-4.1 2-7 4-7s3.5 2.9 4 7m-.5 7.5C15 19 13.6 21 12 21"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    x: '<path d="m6 6 12 12M6 18 18 6"/>',
    rotate: '<path d="M3 11a9 9 0 1 1 2 7m-2-7V5m0 6h6"/>',
    expand: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
    shrink: '<path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"/>',
    more: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></g>',
    weight: '<path d="M7 8h10q1.5 0 2 2l2 9q.4 2-2 2H5q-2.4 0-2-2l2-9q.5-2 2-2Z"/><circle cx="12" cy="5.4" r="2.65"/>',
    pin: '<path d="m16 3 5 5-3 1-5 6-.5 4.2L5 11.5l4-.5 6-5zM4 21l5-5"/>',
    bag: '<rect x="3.5" y="6" width="17" height="14" rx="3"/><path d="M9 6V4q0-2 2-2h2q2 0 2 2v2M8 10v6m4-6v6m4-6v6M7 20v1.5M17 20v1.5"/>',
    play: '<path d="M6.25 4.7q0-2.5 2.3-1.2l11.1 7.1q2.1 1.4 0 2.8l-11.1 7.1q-2.3 1.3-2.3-1.2z" fill="currentColor" stroke="none"/>',
    list: '<path d="m2 6 1.5 1.5 3-3M10 6h11M2 12l1.5 1.5 3-3M10 12h11M2 18l1.5 1.5 3-3M10 18h11"/>',
    trash: '<path d="M3 6h18m-12 0V3h6v3M5 6l1.3 14Q6.5 21 8 21h8q1.5 0 1.7-1L19 6M10 10v7m4-7v7"/>',
    warn: '<path d="M10.5 4q1.5-2.5 3 0L22 19q1 2-1.5 2h-17Q1 21 2 19zM12 9v4m0 4v.05"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    search: '<circle cx="10.6" cy="10.6" r="7"/><path d="m16 16 5 5"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M5 16q-2 0-2-3V6q0-3 3-3h7q3 0 3 2"/>',
    file: '<path d="M5 5q0-2 2-2h7l5 5v11q0 2-2 2H7q-2 0-2-2zM14 3v5h5M9 13h6m-6 4h4"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="1.7"/><path d="M5 20 15 11l6 6"/>',
    print: '<path d="M7 8V3h10v5M7 17H3V8h18v9h-4m-10-3h10v7H7zM17 11h.5"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5m-13 6v4h16v-4"/>',
} as const;

export function renderIcon(name: string, size = 20): string {
    const drawing = Object.prototype.hasOwnProperty.call(iconPaths, name)
        ? iconPaths[name as IconName]
        : "";
    return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${drawing}</svg>`;
}
