"use client"

import { Preload } from "@react-three/drei"
import { Canvas, type CanvasProps } from "@react-three/fiber"
import dynamic from "next/dynamic"

import type { SceneProps } from "@/components/webgl/types"
import { FORCE_WEBGL } from "@/lib/renderer"
import { cn } from "@/lib/styles/cn"

const ImageScene = dynamic(
  () =>
    import("@/components/webgl/components/scene").then((mod) => mod.default),
  {
    ssr: false,
  }
)

const ModelScene = dynamic(
  () =>
    import("@/components/webgl/components/model-scene").then(
      (mod) => mod.default
    ),
  {
    ssr: false,
  }
)

type AppCanvasProps = CanvasProps & SceneProps

export default function AppCanvas({
  sceneMode,
  imageSrc,
  settings,
  effectsEnabled,
  compositionOffsetX,
  ...props
}: AppCanvasProps) {
  const rendererProps = FORCE_WEBGL
    ? {
        gl: {
          alpha: true,
          antialias: true,
          powerPreference: "high-performance" as const,
        },
      }
    : {
        renderer: true as const,
      }

  return (
    <Canvas
      className={cn("h-full! w-full")}
      dpr={[1, 2]}
      eventPrefix="client"
      frameloop="always"
      camera={{
        far: 1000,
        near: 0.01,
        fov: 16,
        position: [0, 17, 350],
      }}
      {...rendererProps}
      {...props}
    >
      {sceneMode === "image" ? (
        <ImageScene
          sceneMode={sceneMode}
          imageSrc={imageSrc}
          settings={settings}
          effectsEnabled={effectsEnabled}
          compositionOffsetX={compositionOffsetX}
        />
      ) : (
        <ModelScene
          sceneMode={sceneMode}
          imageSrc={imageSrc}
          settings={settings}
          effectsEnabled={effectsEnabled}
          compositionOffsetX={compositionOffsetX}
        />
      )}
      <Preload all />
    </Canvas>
  )
}
