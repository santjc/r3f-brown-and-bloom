import { useThree } from "@react-three/fiber"
import { useEffect, useMemo, useState } from "react"
import { LinearFilter, SRGBColorSpace, TextureLoader } from "three"
import type { ShaderMaterial, Texture } from "three"
import type { SceneProps } from "@/components/webgl/types"
import {
  createImageGradeMaterial,
  getTextureDimensions,
} from "@/components/webgl/materials/image-grade-material"
import type { ImageGradeUniforms } from "@/components/webgl/materials/image-grade-material"

const Scene = ({
  imageSrc,
  settings,
  effectsEnabled,
  compositionOffsetX,
}: SceneProps) => {
  const { viewport } = useThree()
  const [map, setMap] = useState<Texture | null>(null)
  const [imageAspect, setImageAspect] = useState(16 / 9)

  useEffect(() => {
    const loader = new TextureLoader()
    let disposed = false

    loader.load(imageSrc, (nextTexture) => {
      if (disposed) {
        nextTexture.dispose()
        return
      }

      nextTexture.colorSpace = SRGBColorSpace
      nextTexture.minFilter = LinearFilter
      nextTexture.magFilter = LinearFilter
      nextTexture.needsUpdate = true

      const nextAspect = nextTexture.image.width / nextTexture.image.height

      setImageAspect(Number.isFinite(nextAspect) ? nextAspect : 16 / 9)
      setMap((current) => {
        current?.dispose()
        return nextTexture
      })
    })

    return () => {
      disposed = true
    }
  }, [imageSrc])

  useEffect(() => {
    return () => {
      map?.dispose()
    }
  }, [map])

  const material = useMemo<
    (ShaderMaterial & { uniforms: ImageGradeUniforms }) | null
  >(() => {
    if (!map) return null

    return createImageGradeMaterial(map, viewport.width, viewport.height)
  }, [map, viewport.height, viewport.width])

  useEffect(() => {
    if (!material) return

    const textureDimensions = map
      ? getTextureDimensions(map, viewport.width, viewport.height)
      : { width: viewport.width, height: viewport.height }

    material.uniforms.uTexture.value = map
    material.uniforms.uTextureSize.value.set(
      textureDimensions.width,
      textureDimensions.height
    )
    material.uniforms.uExposure.value = settings.exposure
    material.uniforms.uShoulder.value = settings.shoulder
    material.uniforms.uClip.value = settings.clip
    material.uniforms.uBloomThreshold.value = settings.bloomThreshold
    material.uniforms.uBloomStrength.value = settings.bloomStrength
    material.uniforms.uBloomRadius.value = settings.bloomRadius
    material.uniforms.uOliveGrade.value = settings.oliveGrade
    material.uniforms.uDustGrade.value = settings.dustGrade
    material.uniforms.uBlackLift.value = settings.blackLift
    material.uniforms.uEffectsMix.value = effectsEnabled ? 1 : 0
    material.uniforms.uViewport.value.set(viewport.width, viewport.height)
  }, [
    effectsEnabled,
    map,
    material,
    settings.blackLift,
    settings.bloomRadius,
    settings.bloomStrength,
    settings.bloomThreshold,
    settings.clip,
    settings.dustGrade,
    settings.exposure,
    settings.oliveGrade,
    settings.shoulder,
    viewport.height,
    viewport.width,
  ])

  useEffect(() => {
    return () => {
      material?.dispose()
    }
  }, [material])

  const reservedWidth = viewport.width * compositionOffsetX
  const availableWidth = Math.max(
    viewport.width * 0.45,
    viewport.width - reservedWidth - viewport.width * 0.1
  )
  const availableHeight = viewport.height * 0.88
  const availableAspect = availableWidth / availableHeight
  const fittedWidth =
    imageAspect > availableAspect
      ? availableWidth
      : availableHeight * imageAspect
  const fittedHeight =
    imageAspect > availableAspect
      ? availableWidth / imageAspect
      : availableHeight
  const imageOffsetX = reservedWidth * 0.5

  return (
    <>
      <orthographicCamera
        makeDefault
        position={[0, 0, 5]}
        zoom={100}
        near={0.1}
        far={10}
      />

      <mesh
        material={material ?? undefined}
        position={[imageOffsetX, 0, 0]}
        scale={[fittedWidth, fittedHeight, 1]}
      >
        <planeGeometry args={[1, 1]} />
      </mesh>
    </>
  )
}

export default Scene
