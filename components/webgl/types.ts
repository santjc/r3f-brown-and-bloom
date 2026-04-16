export type SceneMode = "image" | "model"

export interface WorkbenchSettings {
  exposure: number
  shoulder: number
  clip: number
  bloomThreshold: number
  bloomStrength: number
  bloomRadius: number
  oliveGrade: number
  dustGrade: number
  blackLift: number
  sunFacingBoost: number
  sunSpecularBoost: number
  sunRimBoost: number
  sunFalloff: number
}

export interface SceneProps {
  sceneMode: SceneMode
  imageSrc: string
  settings: WorkbenchSettings
  effectsEnabled: boolean
  compositionOffsetX: number
}
