"use client"

import { useState, useCallback, useRef, useEffect } from "react"

export type SimulationMode = "normal" | "running" | "stampede"

export interface SimulationState {
  grid: Float32Array
  regionGrid: Float32Array
  totalEnergy: number
  maxPressure: number
  avgDensity: number
  criticalRegions: number
  alertCount: number
  timestamp: number
}

import { generateBuildingLayout, type BuildingLayout } from "@/lib/building-layout"

const GRID_SIZE = 40
const REGION_SIZE = 10
const CELLS_PER_REGION = GRID_SIZE / REGION_SIZE // 4x4 cells per region

let cachedLayout: BuildingLayout | null = null

function getLayout(): BuildingLayout {
  if (!cachedLayout) {
    cachedLayout = generateBuildingLayout()
  }
  return cachedLayout
}

function createInitialGrid(): Float32Array {
  const grid = new Float32Array(GRID_SIZE * GRID_SIZE)
  const layout = getLayout()

  for (let i = 0; i < grid.length; i++) {
    if (layout.walls[i]) {
      grid[i] = 0
    } else {
      grid[i] = Math.random() * 0.15
    }
  }
  return grid
}

function computeRegionGrid(grid: Float32Array): Float32Array {
  const regions = new Float32Array(REGION_SIZE * REGION_SIZE)
  for (let ry = 0; ry < REGION_SIZE; ry++) {
    for (let rx = 0; rx < REGION_SIZE; rx++) {
      let sum = 0
      let count = 0
      for (let dy = 0; dy < CELLS_PER_REGION; dy++) {
        for (let dx = 0; dx < CELLS_PER_REGION; dx++) {
          const gx = rx * CELLS_PER_REGION + dx
          const gy = ry * CELLS_PER_REGION + dy
          if (gx < GRID_SIZE && gy < GRID_SIZE) {
            sum += grid[gy * GRID_SIZE + gx]
            count++
          }
        }
      }
      regions[ry * REGION_SIZE + rx] = count > 0 ? sum / count : 0
    }
  }
  return regions
}

function addGaussianHotspot(
  grid: Float32Array,
  cx: number,
  cy: number,
  radius: number,
  intensity: number
) {
  const layout = getLayout()
  for (let y = Math.max(0, cy - radius); y < Math.min(GRID_SIZE, cy + radius); y++) {
    for (let x = Math.max(0, cx - radius); x < Math.min(GRID_SIZE, cx + radius); x++) {
      const idx = y * GRID_SIZE + x
      // Don't add pressure to walls
      if (layout.walls[idx]) continue

      const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2)
      if (dist < radius) {
        const falloff = 1 - dist / radius
        const gaussian = Math.exp(-0.5 * (dist / (radius * 0.4)) ** 2)
        grid[idx] = Math.min(
          1,
          grid[idx] + intensity * gaussian * falloff
        )
      }
    }
  }
}

function simulateNormal(grid: Float32Array): Float32Array {
  const next = new Float32Array(grid.length)
  const layout = getLayout()

  for (let i = 0; i < grid.length; i++) {
    if (layout.walls[i]) {
      next[i] = 0
      continue
    }
    const drift = (Math.random() - 0.5) * 0.04
    next[i] = Math.max(0, Math.min(1, grid[i] * 0.97 + drift + Math.random() * 0.02))
  }
  // Add small random hotspots
  if (Math.random() < 0.3) {
    const cx = Math.floor(Math.random() * GRID_SIZE)
    const cy = Math.floor(Math.random() * GRID_SIZE)
    // Only add if not a wall
    if (!layout.walls[cy * GRID_SIZE + cx]) {
      addGaussianHotspot(next, cx, cy, 4, 0.2)
    }
  }
  return next
}

function simulateRunning(grid: Float32Array, tick: number): Float32Array {
  const next = new Float32Array(grid.length)
  const layout = getLayout()

  for (let i = 0; i < grid.length; i++) {
    if (layout.walls[i]) {
      next[i] = 0
      continue
    }

    // Zone-based dynamics
    const zone = layout.zones[i]
    let decay = 0.96 // Faster decay generally
    let noiseBase = 0.04 // More grain everywhere
    let baseLevel = 0.15 // Base Green level to prevent disappearing pixels

    // Critical Zones: Slower decay (pressure holds) and higher noise
    if (zone === 'corridor' || zone === 'stair' || zone === 'lift' || zone === 'exit') {
      decay = 0.98
      noiseBase = 0.12 // Heavy grain in corridors
      baseLevel = 0.35 // higher base for corridors (Yellow/Orange baseline)
    }

    const drift = (Math.random() - 0.5) * 0.04
    next[i] = Math.max(baseLevel, Math.min(1, grid[i] * decay + drift + (Math.random() - 0.5) * noiseBase * 2))
  }

  // Add small random hotspots (General Chatter)
  if (Math.random() < 0.3) {
    const cx = Math.floor(Math.random() * GRID_SIZE)
    const cy = Math.floor(Math.random() * GRID_SIZE)
    if (!layout.walls[cy * GRID_SIZE + cx]) {
      addGaussianHotspot(next, cx, cy, 4, 0.2)
    }
  }

  // CRITICAL ZONES: Add specific moderate-pressure hotspots in corridors/stairs
  // running mode specific logic
  const criticalCount = 4 // More spots, less intense
  for (let k = 0; k < criticalCount; k++) {
    // Pick random corridor or stair
    let targetIdx = -1
    // 50% chance for corridor, 50% for stair/lift
    if (Math.random() < 0.5 && layout.corridors.length > 0) {
      targetIdx = layout.corridors[Math.floor(Math.random() * layout.corridors.length)]
    } else {
      const others = [...layout.stairs, ...layout.lifts]
      if (others.length > 0) {
        targetIdx = others[Math.floor(Math.random() * others.length)]
      }
    }

    if (targetIdx !== -1) {
      const tx = targetIdx % GRID_SIZE
      const ty = Math.floor(targetIdx / GRID_SIZE)
      // Moderate intensity (0.4 - 0.6) -> Yellow/Orange
      // Less critical than before (was 0.6-0.8)
      const intensity = 0.4 + Math.random() * 0.2
      addGaussianHotspot(next, tx, ty, 4, intensity)
    }
  }

  return next
}

function simulateStampede(grid: Float32Array, tick: number): Float32Array {
  const next = new Float32Array(grid.length)
  const layout = getLayout()

  for (let i = 0; i < grid.length; i++) {
    if (layout.walls[i]) {
      next[i] = 0
      continue
    }
    const drift = (Math.random() - 0.5) * 0.08
    next[i] = Math.max(0, Math.min(1, grid[i] * 0.92 + drift + Math.random() * 0.05))
  }

  // 1. MAJOR ATTRACTION: All Exits
  // People frantically trying to leave
  layout.exits.forEach((exitIdx) => {
    const ex = exitIdx % GRID_SIZE
    const ey = Math.floor(exitIdx / GRID_SIZE)
    // Intensity pulses with panic
    const panicLevel = 0.8 + Math.sin(tick * 0.5) * 0.2
    addGaussianHotspot(next, ex, ey, 8, panicLevel)
  })

  // 2. Rushing Crowds (Moving from Center to Exits)
  if (layout.exits.length > 0) {
    // Create 5 concurrent "runners"
    for (let i = 0; i < 5; i++) {
      // Progress 0-1 matches tick, phased by i
      const progress = ((tick * 0.05) + (i * 0.2)) % 1

      // Start: Center Area (approx 20, 20)
      // End: An exit
      const targetExit = layout.exits[i % layout.exits.length]
      const tx = targetExit % GRID_SIZE
      const ty = Math.floor(targetExit / GRID_SIZE)

      // Lerp
      const cx = 20 + (tx - 20) * progress
      const cy = 20 + (ty - 20) * progress

      // Add "Runner" blob
      if (!layout.walls[Math.floor(cy) * GRID_SIZE + Math.floor(cx)]) {
        addGaussianHotspot(next, cx, cy, 3, 0.6)
      }
    }
  }

  // 3. Choke Points: Narrow Corridors
  // High pressure builds up in random corridor segments
  if (layout.corridors.length > 0) {
    // Pick a few random spots to be "stuck"
    for (let k = 0; k < 3; k++) {
      const idx = layout.corridors[Math.floor(Math.random() * layout.corridors.length)]
      const cx = idx % GRID_SIZE
      const cy = Math.floor(idx / GRID_SIZE)
      addGaussianHotspot(next, cx, cy, 4, 0.5)
    }
  }

  return next
}

export function useSimulation() {
  const [mode, setMode] = useState<SimulationMode>("normal")
  const [isRunning, setIsRunning] = useState(true)
  const [state, setState] = useState<SimulationState>(() => {
    const grid = createInitialGrid()
    const regionGrid = computeRegionGrid(grid)
    return {
      grid,
      regionGrid,
      totalEnergy: 0,
      maxPressure: 0,
      avgDensity: 0,
      criticalRegions: 0,
      alertCount: 0,
      timestamp: Date.now(),
    }
  })

  const tickRef = useRef(0)
  const gridRef = useRef(state.grid)
  const modeRef = useRef(mode)
  const isRunningRef = useRef(isRunning)

  useEffect(() => {
    modeRef.current = mode
  }, [mode])

  useEffect(() => {
    isRunningRef.current = isRunning
  }, [isRunning])

  useEffect(() => {
    let animationId: number

    const step = () => {
      if (!isRunningRef.current) {
        animationId = requestAnimationFrame(step)
        return
      }

      tickRef.current++
      const currentMode = modeRef.current
      let nextGrid: Float32Array

      switch (currentMode) {
        case "running":
          nextGrid = simulateRunning(gridRef.current, tickRef.current)
          break
        case "stampede":
          nextGrid = simulateStampede(gridRef.current, tickRef.current)
          break
        default:
          nextGrid = simulateNormal(gridRef.current)
      }

      gridRef.current = nextGrid
      const regionGrid = computeRegionGrid(nextGrid)

      // Compute stats
      let totalEnergy = 0
      let maxPressure = 0
      for (let i = 0; i < nextGrid.length; i++) {
        totalEnergy += nextGrid[i]
        if (nextGrid[i] > maxPressure) maxPressure = nextGrid[i]
      }

      let criticalRegions = 0
      let avgDensity = 0
      for (let i = 0; i < regionGrid.length; i++) {
        avgDensity += regionGrid[i]
        if (regionGrid[i] > 0.6) criticalRegions++
      }
      avgDensity /= regionGrid.length

      const alertCount =
        currentMode === "stampede"
          ? criticalRegions + Math.floor(maxPressure * 5)
          : currentMode === "running"
            ? Math.floor(criticalRegions * 0.5)
            : 0

      setState({
        grid: nextGrid,
        regionGrid,
        totalEnergy: Math.round(totalEnergy * 10) / 10,
        maxPressure: Math.round(maxPressure * 100) / 100,
        avgDensity: Math.round(avgDensity * 100) / 100,
        criticalRegions,
        alertCount,
        timestamp: Date.now(),
      })

      animationId = requestAnimationFrame(step)
    }

    animationId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(animationId)
  }, [])

  const reset = useCallback(() => {
    const grid = createInitialGrid()
    gridRef.current = grid
    tickRef.current = 0
    setState({
      grid,
      regionGrid: computeRegionGrid(grid),
      totalEnergy: 0,
      maxPressure: 0,
      avgDensity: 0,
      criticalRegions: 0,
      alertCount: 0,
      timestamp: Date.now(),
    })
  }, [])

  return {
    state,
    mode,
    setMode,
    isRunning,
    setIsRunning,
    reset,
  }
}
