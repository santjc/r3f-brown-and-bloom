import { useTexture } from "@react-three/drei"
import { useEffect, useMemo } from "react"
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  LinearFilter,
  SRGBColorSpace,
  Vector2,
} from "three"
import type { Texture } from "three"

const HEIGHTMAP_PATH = "/terrain/heightmap@0.5.png"
const NORMALMAP_PATH = "/terrain/normalmap@0.5.png"
const SPLATMAP_PATH = "/terrain/splatmap_00@0.5.png"

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const lerp = (from: number, to: number, alpha: number) =>
  from + (to - from) * alpha

const smoothstep = (edge0: number, edge1: number, value: number) => {
  const scaled = clamp01((value - edge0) / Math.max(edge1 - edge0, 0.0001))
  return scaled * scaled * (3 - 2 * scaled)
}

type Color = [number, number, number]

const VALLEY_COLOR: Color = [112, 97, 73]
const OLIVE_COLOR: Color = [118, 122, 86]
const ROCK_COLOR: Color = [136, 129, 115]
const RIDGE_COLOR: Color = [173, 165, 150]

const createWorkingCanvas = (width: number, height: number) => {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height

  const context = canvas.getContext("2d", {
    willReadFrequently: true,
  })

  if (!context) {
    throw new Error("Unable to create terrain texture context")
  }

  return { canvas, context }
}

const createTerrainColorMap = (
  heightImage: CanvasImageSource & { width: number; height: number },
  splatImage: CanvasImageSource
) => {
  const width = heightImage.width
  const height = heightImage.height
  const { canvas: heightCanvas, context: heightContext } = createWorkingCanvas(
    width,
    height
  )
  const { canvas: splatCanvas, context: splatContext } = createWorkingCanvas(
    width,
    height
  )
  const { canvas: outputCanvas, context: outputContext } = createWorkingCanvas(
    width,
    height
  )

  heightContext.drawImage(heightImage, 0, 0, width, height)
  splatContext.drawImage(splatImage, 0, 0, width, height)

  const heightPixels = heightContext.getImageData(0, 0, width, height)
  const splatPixels = splatContext.getImageData(0, 0, width, height)
  const outputPixels = outputContext.createImageData(width, height)

  const sampleHeight = (x: number, y: number) => {
    const clampedX = Math.min(width - 1, Math.max(0, x))
    const clampedY = Math.min(height - 1, Math.max(0, y))
    const index = (clampedY * width + clampedX) * 4

    return (heightPixels.data[index] ?? 0) / 255
  }

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4
      const heightValue = (heightPixels.data[index] ?? 0) / 255
      const splatRed = (splatPixels.data[index] ?? 0) / 255
      const splatGreen = (splatPixels.data[index + 1] ?? 0) / 255
      const splatBlue = (splatPixels.data[index + 2] ?? 0) / 255

      const valleyWeight = clamp01(
        smoothstep(0.55, 0.1, heightValue) + (1 - splatGreen) * 0.18
      )
      const oliveWeight = clamp01(
        0.28 + splatGreen * 0.92 + smoothstep(0.15, 0.68, heightValue) * 0.2
      )
      const rockWeight = clamp01(
        splatRed * 0.78 + smoothstep(0.38, 0.82, heightValue) * 0.7
      )
      const ridgeWeight = clamp01(
        splatBlue * 0.48 + smoothstep(0.72, 1, heightValue) * 0.82
      )

      const weightTotal =
        valleyWeight + oliveWeight + rockWeight + ridgeWeight || 1

      const baseRed =
        (VALLEY_COLOR[0] * valleyWeight +
          OLIVE_COLOR[0] * oliveWeight +
          ROCK_COLOR[0] * rockWeight +
          RIDGE_COLOR[0] * ridgeWeight) /
        weightTotal
      const baseGreen =
        (VALLEY_COLOR[1] * valleyWeight +
          OLIVE_COLOR[1] * oliveWeight +
          ROCK_COLOR[1] * rockWeight +
          RIDGE_COLOR[1] * ridgeWeight) /
        weightTotal
      const baseBlue =
        (VALLEY_COLOR[2] * valleyWeight +
          OLIVE_COLOR[2] * oliveWeight +
          ROCK_COLOR[2] * rockWeight +
          RIDGE_COLOR[2] * ridgeWeight) /
        weightTotal

      const slopeX = sampleHeight(x + 1, y) - sampleHeight(x - 1, y)
      const slopeY = sampleHeight(x, y + 1) - sampleHeight(x, y - 1)
      const slope = clamp01(Math.hypot(slopeX, slopeY) * 6.5)
      const elevationGlow = 1 + smoothstep(0.45, 1, heightValue) * 0.18
      const slopeShade = 1 - slope * 0.24
      const warmth = lerp(0.96, 1.05, smoothstep(0.18, 0.72, heightValue))

      outputPixels.data[index] = Math.round(
        clamp01((baseRed / 255) * slopeShade * elevationGlow * warmth) * 255
      )
      outputPixels.data[index + 1] = Math.round(
        clamp01((baseGreen / 255) * slopeShade * elevationGlow) * 255
      )
      outputPixels.data[index + 2] = Math.round(
        clamp01((baseBlue / 255) * slopeShade * lerp(1, 0.92, slope)) * 255
      )
      outputPixels.data[index + 3] = 255
    }
  }

  outputContext.putImageData(outputPixels, 0, 0)

  const texture = new CanvasTexture(outputCanvas)
  texture.colorSpace = SRGBColorSpace
  texture.minFilter = LinearFilter
  texture.magFilter = LinearFilter
  texture.wrapS = ClampToEdgeWrapping
  texture.wrapT = ClampToEdgeWrapping
  texture.needsUpdate = true

  heightCanvas.width = 0
  splatCanvas.width = 0

  return texture
}

interface TerrainProps {
  offsetX: number
}

export default function Terrain({ offsetX }: TerrainProps) {
  const [heightMap, normalMap, splatMap] = useTexture([
    HEIGHTMAP_PATH,
    NORMALMAP_PATH,
    SPLATMAP_PATH,
  ]) as [Texture, Texture, Texture]

  const normalScale = useMemo(() => new Vector2(2.1, 2.1), [])

  const diffuseMap = useMemo(
    () =>
      createTerrainColorMap(
        heightMap.image as CanvasImageSource & {
          width: number
          height: number
        },
        splatMap.image as CanvasImageSource
      ),
    [heightMap.image, splatMap.image]
  )

  useEffect(() => {
    for (const texture of [heightMap, normalMap, splatMap]) {
      texture.minFilter = LinearFilter
      texture.magFilter = LinearFilter
      texture.wrapS = ClampToEdgeWrapping
      texture.wrapT = ClampToEdgeWrapping
      texture.needsUpdate = true
    }
  }, [heightMap, normalMap, splatMap])

  useEffect(() => {
    return () => {
      diffuseMap.dispose()
    }
  }, [diffuseMap])

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[offsetX, -88, -40]}
      receiveShadow
    >
      <planeGeometry args={[1400, 1400, 384, 384]} />
      <meshStandardMaterial
        color="#cfc3ad"
        map={diffuseMap}
        displacementMap={heightMap}
        displacementScale={110}
        displacementBias={-12}
        normalMap={normalMap}
        normalScale={normalScale}
        roughness={1}
        metalness={0}
      />
    </mesh>
  )
}
