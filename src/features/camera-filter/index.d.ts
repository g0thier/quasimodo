export type Point = [number, number]
export type RGB = [number, number, number]
export type RGBChannel = 'red' | 'green' | 'blue'
export type Channel = 'rgb' | RGBChannel
export type ToneRange = 'shadows' | 'midtones' | 'highlights'

export interface BezierNode {
  at: Point
  in: Point
  out: Point
}

export interface Mask {
  anchor: 'frame' | 'face'
  contours: BezierNode[][]
  openContours?: number[]
}

export interface GradientStop {
  position: number
  color: RGB
  opacity: number
}

export interface LevelSettings {
  inputBlack: number
  gamma: number
  inputWhite: number
  outputBlack: number
  outputWhite: number
}

export interface BalanceSettings {
  cyanRed: number
  magentaGreen: number
  yellowBlue: number
}

type Target = { target: 'frame' | 'person' | 'background'; mask?: never } | { target: 'mask'; mask: Mask }

type Effect =
  | { effect: 'solid'; rgb: RGB }
  | { effect: 'gradient'; gradientType: 'linear' | 'radial'; start: Point; end: Point; stops: GradientStop[] }
  | { effect: 'blur'; radius: number }
  | { effect: 'grain'; amount: number; size: number; roughness: number }
  | { effect: 'light'; exposure: number; contrast: number; highlights: number; shadows: number; whites: number; blacks: number }
  | { effect: 'color'; temperature: number; tint: number; vibrance: number; saturation: number; shadows: boolean }
  | { effect: 'clarity'; clarity: number; dehaze: number }
  | { effect: 'levels'; channels: Record<Channel, LevelSettings> }
  | { effect: 'curve'; points: Point[]; curves: Record<RGBChannel, Point[]> }
  | { effect: 'exposure'; exposure: number; offset: number; gamma: number }
  | { effect: 'hue'; hue: number; saturation: number; lightness: number; colorize: boolean }
  | { effect: 'balance'; ranges: Record<ToneRange, BalanceSettings> }
  | { effect: 'monochrome'; red: number; yellow: number; green: number; cyan: number; blue: number; magenta: number; tint: boolean }
  | { effect: 'invert' }
  | { effect: 'posterize'; levels: number }

export type Layer = {
  id: string
  enabled: boolean
  opacity: number
  edgeWidth?: number
  edgeMode?: 'outside' | 'centered' | 'inside'
} & Target & Effect

export interface Preset {
  version: 1
  name: string
  layers: Layer[]
}

export interface FaceFrame {
  x: number
  y: number
  u: Point
  v: Point
}

export interface FilterStatus {
  state: 'live' | 'ended' | 'error'
  face: 'off' | 'searching' | 'tracked' | 'unavailable'
  segmentation: 'off' | 'ready' | 'fallback'
  visionErrors: Partial<Record<'face' | 'person', string | null>>
}

export interface FilterOptions {
  assetBase?: string
  onStatus?: (status: FilterStatus) => void
  onHistogram?: (sample: { id: string; bins: Record<Channel, number[]> }) => void
  signal?: AbortSignal
  createWorker?: () => Worker
  trackFace?: boolean
}

export interface CameraFilter {
  track: MediaStreamTrack
  readonly face: FaceFrame | undefined
  setFaceTracking(enabled: boolean): void
  setConfig(config: unknown): void
  setHistogramLayer(id?: string): void
  dispose(): void
}

export const emptyPreset: Preset
export const lightPreset: Preset
export function parsePreset(input: unknown): Preset
export function createCameraFilter(inputTrack: MediaStreamTrack, config?: unknown, options?: FilterOptions): Promise<CameraFilter>
