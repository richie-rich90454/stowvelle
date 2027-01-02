export interface Bag {
    name: string;
    w: number;
    d: number;
    h: number;
    kg: number;
    limit: number;
    type: string;
}

export interface CatalogItem {
    kind: string;
    name: string;
    category: string;
    w: number;
    d: number;
    h: number;
    kg: number;
    color: string;
    qty: number;
    first: boolean;
    turn: boolean;
}

export interface PackItem extends CatalogItem {
    id: string;
    anchor?: [number, number, number];
}

export interface ExpandedItem extends PackItem {
    copy: number;
    key: string;
}

export interface PlacedPiece extends ExpandedItem {
    x: number;
    y: number;
    z: number;
    w: number;
    d: number;
    turned?: boolean;
    drift?: number;
    layer?: number;
}

export interface PlacedSlot {
    key: string;
    x: number;
    z: number;
    turned?: boolean;
}

export interface Plan {
    id: string;
    name: string;
    bag: Bag;
    items: PackItem[];
    done: number;
    slots?: PlacedSlot[];
}

export interface PlacementResult {
    placed: PlacedPiece[];
    left: ExpandedItem[];
    blocked: number;
    extent?: number;
    drift?: number;
}

export interface Solution extends PlacementResult {
    capacity: number;
    used: number;
    total: number;
    over: boolean;
    all: ExpandedItem[];
}

export interface ClearGap {
    x: number;
    z: number;
    y: number;
    w: number;
    d: number;
    h: number;
    turned?: boolean;
}

export interface StudioViewOptions {
    mode?: "packed" | "top" | "apart";
    reset?: boolean;
    gap?: ClearGap | null;
    selected?: string;
    lift?: string[];
    step?: number;
}
