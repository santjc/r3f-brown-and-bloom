"use client"

import {
  startTransition,
  useEffect,
  useId,
  useState,
  type ReactNode,
} from "react"
import DynamicCanvas from "@/components/webgl/canvas/dynamic"
import type { PhaseOneSettings, SceneMode } from "@/components/webgl/types"
import { cn } from "@/lib/styles/cn"

const DEFAULT_SETTINGS: PhaseOneSettings = {
  exposure: 1.35,
  shoulder: 0.72,
  clip: 0.82,
  bloomThreshold: 0.76,
  bloomStrength: 0.34,
  bloomRadius: 1.4,
  oliveGrade: 0.32,
  dustGrade: 0.22,
  blackLift: 0.08,
  sunFacingBoost: 0.34,
  sunSpecularBoost: 0.28,
  sunRimBoost: 0.06,
  sunFalloff: 1.7,
}

const MODEL_PRESET_P1: PhaseOneSettings = {
  exposure: 1.93,
  shoulder: 0.3,
  clip: 0,
  bloomThreshold: 0.6,
  bloomStrength: 1.15,
  bloomRadius: 0.94,
  oliveGrade: 1,
  dustGrade: 0.6,
  blackLift: 0.04,
  sunFacingBoost: 0.56,
  sunSpecularBoost: 0.42,
  sunRimBoost: 0.12,
  sunFalloff: 1.18,
}

type SliderSection = "lighting" | "post" | "grade"

interface SliderDefinition {
  key: keyof PhaseOneSettings
  label: string
  description: string
  min: number
  max: number
  step: number
  section: SliderSection
  modes: readonly SceneMode[]
}

const SLIDER_SECTION_META: Record<
  SliderSection,
  {
    label: string
    description: string
  }
> = {
  lighting: {
    label: "Lighting",
    description:
      "Sun-facing highlight response and glint shaping for the 3D model.",
  },
  post: {
    label: "Post FX",
    description: "Exposure, highlight rolloff, and bloom behavior.",
  },
  grade: {
    label: "Color Grade",
    description: "Olive, dust, and shadow lift shaping.",
  },
}

const SLIDER_SECTIONS: readonly SliderSection[] = ["lighting", "post", "grade"]

const SLIDERS = [
  {
    key: "exposure",
    label: "Exposure",
    description:
      "Pushes the full image before clipping. Raise it to burn skies and bright highlights sooner.",
    min: 0.5,
    max: 3,
    step: 0.01,
    section: "post",
    modes: ["image", "model"],
  },
  {
    key: "shoulder",
    label: "Shoulder",
    description:
      "Sets where highlights start rolling into white. Lower values burn out earlier.",
    min: 0.3,
    max: 1.2,
    step: 0.01,
    section: "post",
    modes: ["image", "model"],
  },
  {
    key: "clip",
    label: "Clip",
    description:
      "Controls how much pure white is mixed into bright areas. Higher values create more blinding skies.",
    min: 0,
    max: 1,
    step: 0.01,
    section: "post",
    modes: ["image", "model"],
  },
  {
    key: "bloomThreshold",
    label: "Bloom Thresh",
    description:
      "Filters which highlights generate bloom. Lower values let more of the image glow.",
    min: 0.45,
    max: 1.2,
    step: 0.01,
    section: "post",
    modes: ["image", "model"],
  },
  {
    key: "bloomStrength",
    label: "Bloom Power",
    description:
      "Controls halo intensity around bright light sources. This is the main burned-out MW bloom control.",
    min: 0,
    max: 1.25,
    step: 0.01,
    section: "post",
    modes: ["image", "model"],
  },
  {
    key: "bloomRadius",
    label: "Bloom Radius",
    description:
      "Controls halo size around highlights. Higher values feel wider and milkier.",
    min: 0.5,
    max: 3,
    step: 0.01,
    section: "post",
    modes: ["image", "model"],
  },
  {
    key: "oliveGrade",
    label: "Olive Wash",
    description:
      "Pushes shadows and midtones toward cold olive-green. This is the MW1 direction.",
    min: 0,
    max: 1,
    step: 0.01,
    section: "grade",
    modes: ["image", "model"],
  },
  {
    key: "dustGrade",
    label: "Dust Wash",
    description:
      "Pushes mids and highlights toward dusty earth-yellow. This is the warmer MW2 direction.",
    min: 0,
    max: 1,
    step: 0.01,
    section: "grade",
    modes: ["image", "model"],
  },
  {
    key: "blackLift",
    label: "Black Lift",
    description:
      "Raises the darkest values so shadows never hit pure black. Higher values feel flatter, milkier, and more period-correct.",
    min: 0,
    max: 0.3,
    step: 0.01,
    section: "grade",
    modes: ["image", "model"],
  },
  {
    key: "sunFacingBoost",
    label: "Sun Facing",
    description:
      "Raises brightness on surfaces whose normals point into the key light. This is the main solar burn control for the model.",
    min: 0,
    max: 0.9,
    step: 0.01,
    section: "lighting",
    modes: ["model"],
  },
  {
    key: "sunSpecularBoost",
    label: "Sun Specular",
    description:
      "Pushes camera-facing glints from the key light. Higher values create hotter metallic flashes and tighter highlight peaks.",
    min: 0,
    max: 0.8,
    step: 0.01,
    section: "lighting",
    modes: ["model"],
  },
  {
    key: "sunRimBoost",
    label: "Sun Rim",
    description:
      "Adds a warm edge flare on surfaces that both face the sun and silhouette against camera.",
    min: 0,
    max: 0.3,
    step: 0.01,
    section: "lighting",
    modes: ["model"],
  },
  {
    key: "sunFalloff",
    label: "Sun Falloff",
    description:
      "Controls how narrowly the key light response is focused. Lower values spread the burn across more faces.",
    min: 0.75,
    max: 4,
    step: 0.01,
    section: "lighting",
    modes: ["model"],
  },
] satisfies SliderDefinition[]

const DEFAULT_IMAGE = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
    <rect width="1600" height="900" fill="#050505"/>
    <text x="120" y="160" fill="#ffffff" font-family="monospace" font-size="56" letter-spacing="6">404</text>
  </svg>`
)}`

const sliderClassName =
  "block h-3 w-full cursor-ew-resize appearance-none border border-white/55 bg-black outline-none transition-colors focus:border-orange [&::-webkit-slider-runnable-track]:h-full [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-thumb]:mt-[-1px] [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:bg-orange [&::-moz-range-track]:h-full [&::-moz-range-track]:bg-transparent [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:w-3 [&::-moz-range-thumb]:border-none [&::-moz-range-thumb]:bg-orange"

const tooltipClassName =
  "pointer-events-none absolute top-[calc(100%+0.4rem)] left-0 z-20 w-[13rem] border border-white/55 bg-black px-2 py-1.5 text-[9px] text-white/72 leading-[1.55] normal-case opacity-0 transition-opacity duration-150 group-hover:opacity-100"

const accordionTriggerClassName =
  "flex w-full items-start justify-between gap-3 border border-white/15 px-2.5 py-2 text-left text-[9px] tracking-[0.22em] transition-colors hover:border-orange/50"

function SliderField({
  slider,
  value,
  onChange,
}: {
  slider: SliderDefinition
  value: number
  onChange: (key: keyof PhaseOneSettings, value: number) => void
}) {
  const percentage = ((value - slider.min) / (slider.max - slider.min)) * 100

  return (
    <label key={slider.key} className="group relative grid gap-2">
      <div className="flex items-center justify-between gap-3 text-[9px] text-white/55 tracking-[0.22em]">
        <span className="flex items-center gap-1.5">
          <span>{slider.label}</span>
          <span className="border border-white/20 px-1 text-[8px] text-orange/90 transition-colors group-hover:border-orange/50 group-hover:text-orange">
            ?
          </span>
        </span>
        <span className="min-w-11 border border-white/20 px-1.5 py-1 text-right text-[9px] text-white">
          {value.toFixed(2)}
        </span>
      </div>

      <span className={cn(tooltipClassName)}>{slider.description}</span>

      <input
        type="range"
        min={slider.min}
        max={slider.max}
        step={slider.step}
        value={value}
        onChange={(event) => {
          onChange(slider.key, event.currentTarget.valueAsNumber)
        }}
        className={cn(sliderClassName)}
        style={{
          backgroundImage: `linear-gradient(to right, var(--color-orange) 0%, var(--color-orange) ${percentage}%, rgba(255,255,255,0.16) ${percentage}%, rgba(255,255,255,0.16) 100%)`,
        }}
      />
    </label>
  )
}

function AccordionSection({
  section,
  isOpen,
  onToggle,
  children,
}: {
  section: SliderSection
  isOpen: boolean
  onToggle: (section: SliderSection) => void
  children: ReactNode
}) {
  const meta = SLIDER_SECTION_META[section]

  return (
    <div className="grid gap-2 border-white/15 border-t pt-3 first:border-t-0 first:pt-0">
      <button
        type="button"
        className={cn(accordionTriggerClassName, isOpen && "border-orange/40")}
        onClick={() => {
          onToggle(section)
        }}
        aria-expanded={isOpen}
      >
        <span className="grid gap-1">
          <span className="text-orange">{meta.label}</span>
          <span className="text-[8px] text-white/45 normal-case leading-[1.55] tracking-[0.18em]">
            {meta.description}
          </span>
        </span>
        <span className="pt-0.5 text-[10px] text-white/55">
          {isOpen ? "-" : "+"}
        </span>
      </button>

      {isOpen ? <div className="grid gap-3 px-0.5">{children}</div> : null}
    </div>
  )
}

export function PhaseOneWorkbench() {
  const inputId = useId()
  const [sceneMode, setSceneMode] = useState<SceneMode>("image")
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  const [imageSrc, setImageSrc] = useState(DEFAULT_IMAGE)
  const [imageLabel, setImageLabel] = useState("default-preview.svg")
  const [effectsEnabled, setEffectsEnabled] = useState(true)
  const [compositionOffsetX, setCompositionOffsetX] = useState(0)
  const [exportState, setExportState] = useState<
    "idle" | "copied" | "fallback"
  >("idle")
  const [openSections, setOpenSections] = useState<
    Record<SliderSection, boolean>
  >({
    lighting: true,
    post: true,
    grade: true,
  })

  const applySettingsPreset = (preset: PhaseOneSettings) => {
    startTransition(() => {
      setSettings(preset)
    })
  }

  useEffect(() => {
    const updateOffset = () => {
      if (window.innerWidth >= 1280) {
        setCompositionOffsetX(0.22)
        return
      }

      if (window.innerWidth >= 1024) {
        setCompositionOffsetX(0.18)
        return
      }

      if (window.innerWidth >= 768) {
        setCompositionOffsetX(0.1)
        return
      }

      setCompositionOffsetX(0)
    }

    updateOffset()
    window.addEventListener("resize", updateOffset)

    return () => {
      window.removeEventListener("resize", updateOffset)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (imageSrc.startsWith("blob:")) {
        URL.revokeObjectURL(imageSrc)
      }
    }
  }, [imageSrc])

  const updateSetting = (key: keyof PhaseOneSettings, value: number) => {
    setSettings((current) => ({
      ...current,
      [key]: Number.isFinite(value) ? value : current[key],
    }))
  }

  const toggleSection = (section: SliderSection) => {
    setOpenSections((current) => ({
      ...current,
      [section]: !current[section],
    }))
  }

  const visibleSliderSections = SLIDER_SECTIONS.map((section) => ({
    section,
    sliders: SLIDERS.filter(
      (slider) =>
        slider.section === section &&
        slider.modes.some((mode) => mode === sceneMode)
    ),
  })).filter(({ sliders }) => sliders.length > 0)

  const resetAll = () => {
    setSettings(DEFAULT_SETTINGS)
    setEffectsEnabled(true)
    setExportState("idle")

    setImageSrc((current) => {
      if (current.startsWith("blob:")) {
        URL.revokeObjectURL(current)
      }

      return DEFAULT_IMAGE
    })

    setImageLabel("default-preview.svg")
  }

  const exportSettings = async () => {
    const payload = JSON.stringify(settings, null, 2)

    try {
      await navigator.clipboard.writeText(payload)
      setExportState("copied")
    } catch {
      const blob = new Blob([payload], { type: "application/json" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")

      link.href = url
      link.download = "brownbloom-settings.json"
      link.click()

      URL.revokeObjectURL(url)
      setExportState("fallback")
    }
  }

  return (
    <section className="relative isolate flex min-h-[calc(100lvh-var(--header-height))] flex-col bg-black text-white">
      <DynamicCanvas
        sceneMode={sceneMode}
        imageSrc={imageSrc}
        settings={settings}
        effectsEnabled={effectsEnabled}
        compositionOffsetX={compositionOffsetX}
      />

      <div className="pointer-events-none absolute inset-safe border border-white/50" />

      <div className="pointer-events-none relative z-10 min-h-[calc(100lvh-var(--header-height))] px-safe py-safe font-mono uppercase">
        <div className="pointer-events-auto flex w-full max-w-[18rem] flex-col gap-3 border border-white/55 bg-black/88 p-3 backdrop-blur-sm">
          <div className="flex flex-col gap-1 border-white/15 border-b pb-3">
            <p className="text-[10px] text-orange tracking-[0.3em]">
              Brown Bloom
            </p>
            <h2 className="text-[1rem] text-white tracking-[0.08em]">
              {sceneMode === "image" ? "Image View" : "3D View"}
            </h2>
            <p className="text-[9px] text-white/55 leading-[1.55] tracking-[0.18em]">
              {sceneMode === "image"
                ? "Highlight burn plus first-pass bloom on a local image."
                : "Raw Harrier model preview. Shader passes come next."}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 border-white/15 border-b pb-3">
            <button
              type="button"
              className={cn(
                "flex h-8 items-center justify-center border px-2 text-[10px] tracking-[0.22em] transition-colors",
                sceneMode === "image"
                  ? "border-white bg-white text-black"
                  : "border-white/55 text-white hover:border-orange hover:text-orange"
              )}
              onClick={() => {
                setSceneMode("image")
              }}
            >
              Image
            </button>

            <button
              type="button"
              className={cn(
                "flex h-8 items-center justify-center border px-2 text-[10px] tracking-[0.22em] transition-colors",
                sceneMode === "model"
                  ? "border-white bg-white text-black"
                  : "border-white/55 text-white hover:border-orange hover:text-orange"
              )}
              onClick={() => {
                setSceneMode("model")
              }}
            >
              3D
            </button>
          </div>

          {sceneMode === "image" ? (
            <>
              <div className="flex items-center justify-between gap-2 text-[9px] text-white/45 tracking-[0.22em]">
                <span>Input</span>
                <span className="max-w-[10rem] truncate text-right text-orange">
                  {imageLabel}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label
                  htmlFor={inputId}
                  className="flex h-8 cursor-pointer items-center justify-center border border-white bg-white px-2 text-[10px] text-black tracking-[0.22em] transition-colors hover:bg-orange hover:text-black"
                >
                  Import
                </label>

                <button
                  type="button"
                  className="flex h-8 items-center justify-center border border-white/55 px-2 text-[10px] text-white tracking-[0.22em] transition-colors hover:border-orange hover:text-orange"
                  onClick={resetAll}
                >
                  Reset
                </button>

                <button
                  type="button"
                  className="col-span-2 flex h-8 items-center justify-center border border-white/55 px-2 text-[10px] text-white tracking-[0.22em] transition-colors hover:border-orange hover:text-orange"
                  onClick={() => {
                    setEffectsEnabled((current) => !current)
                  }}
                >
                  {effectsEnabled ? "Disable Effects" : "Enable Effects"}
                </button>

                <button
                  type="button"
                  className="col-span-2 flex h-8 items-center justify-center border border-white/55 px-2 text-[10px] text-white tracking-[0.22em] transition-colors hover:border-orange hover:text-orange"
                  onClick={() => {
                    void exportSettings()
                  }}
                >
                  Export Settings
                </button>

                <input
                  id={inputId}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0]

                    if (!file) return

                    const nextImage = URL.createObjectURL(file)

                    startTransition(() => {
                      setImageSrc((current) => {
                        if (current.startsWith("blob:")) {
                          URL.revokeObjectURL(current)
                        }

                        return nextImage
                      })
                      setImageLabel(file.name)
                    })

                    event.target.value = ""
                  }}
                />
              </div>

              <div className="text-[8px] text-white/45 tracking-[0.2em]">
                {exportState === "copied" &&
                  "Settings copied as JSON. Paste them back here later and I can turn them into presets."}
                {exportState === "fallback" &&
                  "Clipboard access failed. A JSON file was downloaded instead."}
                {exportState === "idle" &&
                  "Export creates a shareable JSON file for building presets later."}
              </div>

              <div className="text-[8px] text-white/45 tracking-[0.2em]">
                {effectsEnabled
                  ? "Effects are on. Toggle them off for a clean before/after comparison."
                  : "Effects are off. You are viewing the untouched source image."}
              </div>

              <div className="grid gap-3 border-white/15 border-t pt-3">
                {visibleSliderSections.map(({ section, sliders }) => (
                  <AccordionSection
                    key={section}
                    section={section}
                    isOpen={openSections[section]}
                    onToggle={toggleSection}
                  >
                    {sliders.map((slider) => (
                      <SliderField
                        key={slider.key}
                        slider={slider}
                        value={settings[slider.key]}
                        onChange={updateSetting}
                      />
                    ))}
                  </AccordionSection>
                ))}
              </div>

              <div className="flex flex-col gap-1 border-white/15 border-t pt-3 text-[9px] text-white/45 tracking-[0.22em]">
                <span className="text-orange">Stack</span>
                <span>01 exposure bias</span>
                <span>02 highlight mask</span>
                <span>03 clipped white blend</span>
                <span>04 bloom spread</span>
                <span>05 olive / dust grade</span>
                <span>06 black lift</span>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 border-white/15 border-t pt-3">
                <button
                  type="button"
                  className="col-span-2 flex h-8 items-center justify-center border border-white/55 px-2 text-[10px] text-white tracking-[0.22em] transition-colors hover:border-orange hover:text-orange"
                  onClick={() => {
                    setEffectsEnabled((current) => !current)
                  }}
                >
                  {effectsEnabled ? "Disable Effects" : "Enable Effects"}
                </button>

                <button
                  type="button"
                  className="col-span-2 flex h-8 items-center justify-center border border-white/55 px-2 text-[10px] text-white tracking-[0.22em] transition-colors hover:border-orange hover:text-orange"
                  onClick={() => {
                    void exportSettings()
                  }}
                >
                  Export Settings
                </button>
              </div>

              <div className="text-[8px] text-white/45 tracking-[0.2em]">
                {effectsEnabled
                  ? "3D post processing is active. Toggle it off for a raw model comparison."
                  : "3D post processing is off. You are viewing the raw model render."}
              </div>

              <div className="grid gap-3 border-white/15 border-t pt-3">
                {visibleSliderSections.map(({ section, sliders }) => (
                  <AccordionSection
                    key={section}
                    section={section}
                    isOpen={openSections[section]}
                    onToggle={toggleSection}
                  >
                    {sliders.map((slider) => (
                      <SliderField
                        key={slider.key}
                        slider={slider}
                        value={settings[slider.key]}
                        onChange={updateSetting}
                      />
                    ))}
                  </AccordionSection>
                ))}
              </div>

              <div className="flex items-start gap-2 border-white/15 border-t pt-3">
                <button
                  type="button"
                  className="flex h-8 w-8 shrink-0 items-center justify-center border border-white/55 text-[9px] text-white uppercase tracking-[0.22em] transition-colors hover:border-orange hover:text-orange"
                  onClick={() => {
                    applySettingsPreset(MODEL_PRESET_P1)
                  }}
                >
                  P1
                </button>
                <div className="flex flex-col gap-1 pt-0.5 text-[8px] text-white/45 tracking-[0.2em]">
                  <span className="text-orange">Presets</span>
                  <span>P1 loads the current 3D brown-bloom target.</span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
