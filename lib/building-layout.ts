import { type SimulationState } from "@/hooks/use-simulation"

export const GRID_SIZE = 40

export type ZoneType = "void" | "room" | "corridor" | "exit" | "wall" | "lift" | "stair"

export interface BuildingLayout {
    walls: boolean[]      // true if wall
    zones: ZoneType[]    // Semantic meaning of the cell
    exits: number[]      // Indices of exit cells
    corridors: number[]  // Indices of corridor cells (for preferential flow)
    lifts: number[]
    stairs: number[]
}

export function generateBuildingLayout(): BuildingLayout {
    const walls = new Array(GRID_SIZE * GRID_SIZE).fill(true) // Start with everything as void/wall
    const zones: ZoneType[] = new Array(GRID_SIZE * GRID_SIZE).fill("void")
    const exits: number[] = []
    const corridors: number[] = []
    const lifts: number[] = []
    const stairs: number[] = []

    const setCell = (x: number, y: number, type: ZoneType) => {
        if (x < 0 || x >= GRID_SIZE || y < 0 || y >= GRID_SIZE) return
        const idx = y * GRID_SIZE + x
        walls[idx] = false // It's walkable
        zones[idx] = type

        // Push to specific arrays
        if (type === "exit") exits.push(idx)
        if (type === "corridor") corridors.push(idx)
        if (type === "lift") lifts.push(idx)
        if (type === "stair") stairs.push(idx)
    }

    const fillRect = (x: number, y: number, w: number, h: number, type: ZoneType) => {
        for (let dy = 0; dy < h; dy++) {
            for (let dx = 0; dx < w; dx++) {
                setCell(x + dx, y + dy, type)
            }
        }
    }

    // 1. Define Broad Walkable Zones (Regions) to define the specific building shape
    // This carves out the "Inside" from the "Outside void"

    // Top Block (roughly y=4 to 12) - Tightened
    fillRect(6, 4, 28, 9, "room")
    // EXTENSION: Top Center - Widened and Heightened
    fillRect(12, 1, 16, 3, "room")

    // Middle West Wing - Tightened
    fillRect(4, 13, 8, 12, "room")
    // Middle East Wing - Tightened
    fillRect(28, 13, 8, 12, "room")
    // Center Hub Area
    fillRect(12, 13, 16, 12, "corridor")

    // Bottom Tail - Tightened end
    fillRect(14, 26, 12, 10, "room")

    // 2. Define Corridors (Main Spines)
    // Vertical Spine
    fillRect(18, 5, 4, 30, "corridor")
    // Horizontal Spine (approximately at y=18-22)
    fillRect(5, 18, 30, 4, "corridor")
    // Outer Ring Corridor
    // fillRect(6, 6, 28, 2, "corridor")

    // 3. Define Lifts (From PDF Analysis: y~19, 21, 33)
    // Placing them centrally, flanking the corridor
    fillRect(15, 19, 2, 2, "lift")
    fillRect(23, 19, 2, 2, "lift")
    fillRect(15, 33, 2, 2, "lift")
    fillRect(23, 33, 2, 2, "lift")

    // 4. Define Stairs (From PDF Analysis: y~18, 22, 29)
    // Placing them in the wings
    fillRect(10, 18, 2, 3, "stair") // West Wing Stair
    fillRect(28, 18, 2, 3, "stair") // East Wing Stair
    fillRect(10, 28, 2, 3, "stair") // Lower West Stair
    fillRect(28, 28, 2, 3, "stair") // Lower East Stair
    // Corner Stairs (Near junctions of wings)
    fillRect(12, 12, 2, 2, "stair")
    fillRect(26, 12, 2, 2, "stair")
    fillRect(12, 26, 2, 2, "stair")
    fillRect(26, 26, 2, 2, "stair")

    // 5. Define Exits
    fillRect(18, 1, 4, 1, "exit")  // Top Main
    fillRect(18, 36, 4, 1, "exit") // Bottom Main
    fillRect(3, 18, 1, 4, "exit")  // Left Side
    fillRect(36, 18, 1, 4, "exit") // Right Side

    // 6. Apply Precise Wall Mask from Image Analysis
    // Using NEAREST neighbor mask to prevent wall smearing and blocked corridors.
    const layoutString = [
        "........................................",
        "....#############################.##....",
        "...#....................................",
        "...#........................#...........",
        "...#.........................#..........",
        "...#...........#......##.....#...#......",
        "...#.....#......#......#.....#..........",
        "...#..####.......##.....#....##.#....#..",
        "...#....................#........#...#..",
        "...#.....#.....................#.....#..",
        "...#.....#...................#.......#..",
        "...#...................#.....#.......#..",
        "...#.......#......#..#...........#...#..",
        "...#...................#.............#..",
        "...#..............#..#.#.............#..",
        "...#.................#.#.............#..",
        "...#...................#.....#.......#..",
        "...#...................#.............#..",
        "...##..................#.............#..",
        "...#...................#.............#..",
        "...#.#..........#.#.#......#...#.....#..",
        "...#..#.............##...............#..",
        "...#..#.#..#..#........#.............#..",
        "...#.#.......................#...##.##..",
        "...#..#....................#.#...#####..",
        "...#.................###.#...#....#..#..",
        "...#.................................#..",
        "...#.................................#..",
        "...#.............##.####.............#..",
        "................#...#...................",
        "........................................",
        "........................................",
        "........................................",
        "........................................",
        "..........#......#...........#..........",
        "..............................#.........",
        "..............................#...#.....",
        "..............................#.........",
        "..............................#.........",
        "........................................",
    ]

    for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
            const idx = y * GRID_SIZE + x
            if (layoutString[y][x] === '#') {
                walls[idx] = true
            }
        }
    }

    // 6. Safety Bulldozer: Force-clear main spines to ensure connectivity
    // Image artifacts might block critical paths. We trust these coordinates match the image's clear paths.

    // Vertical Spine (Center)
    for (let y = 10; y < 30; y++) {
        const xStart = 19;
        const xEnd = 21;
        for (let x = xStart; x <= xEnd; x++) {
            const idx = y * GRID_SIZE + x
            walls[idx] = false
            if (zones[idx] !== 'corridor') {
                zones[idx] = 'corridor'
                corridors.push(idx)
            }
        }
    }

    // Horizontal Spine (Center)
    for (let x = 10; x < 30; x++) {
        const yStart = 18;
        const yEnd = 20;
        for (let y = yStart; y <= yEnd; y++) {
            const idx = y * GRID_SIZE + x
            walls[idx] = false
            if (zones[idx] !== 'corridor') {
                zones[idx] = 'corridor'
                corridors.push(idx)
            }
        }
    }

    return { walls, zones, exits, corridors, lifts, stairs }
}
