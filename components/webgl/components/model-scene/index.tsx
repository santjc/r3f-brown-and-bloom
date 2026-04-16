import {
  Float,
  OrbitControls,
  PerspectiveCamera,
  useGLTF,
} from "@react-three/drei"
import {
  Bloom,
  BrightnessContrast,
  EffectComposer,
  HueSaturation,
  Vignette,
} from "@react-three/postprocessing"
import { useFrame, useThree } from "@react-three/fiber"
import { useEffect, useMemo, useRef } from "react"
import {
  ACESFilmicToneMapping,
  Box3,
  Color,
  Euler,
  MathUtils,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  Vector3,
} from "three"
import type { Group, Material, Mesh } from "three"
import type { WorkbenchSettings, SceneProps } from "@/components/webgl/types"
import SceneGrade from "./effects/scene-grade"
import SunPreBloom from "./effects/sun-pre-bloom"
import Terrain from "./terrain"

const MODEL_PATH = "/models/av-8b_harrier_ii.glb"
const MODEL_TARGET_SIZE = 68
const SUN_GLOW_COLOR = new Color("#fff4dd")
const SUN_LIGHT_POSITION = new Vector3(220, 260, 100)
const SUN_DIRECTION = SUN_LIGHT_POSITION.clone().normalize()
const GRADED_BACKGROUND = "#cdc1ab"
const RAW_BACKGROUND = "#0f1114"
const HARRIER_ROTATION = new Euler(
  MathUtils.degToRad(-4),
  MathUtils.degToRad(148),
  MathUtils.degToRad(-7)
)

interface SunReactiveShaderUniforms {
  sunDirection: { value: Vector3 }
  sunFacingBoost: { value: number }
  sunSpecularBoost: { value: number }
  sunRimBoost: { value: number }
  sunFalloff: { value: number }
}

interface SunReactiveMaterialUserData {
  sunReactiveUniforms?: SunReactiveShaderUniforms
}

interface ModelPipelineSettings {
  exposure: number
  shoulder: number
  clip: number
  bloomThreshold: number
  bloomStrength: number
  bloomRadius: number
  oliveGrade: number
  dustGrade: number
  blackLift: number
  bloomLuminanceThreshold: number
  bloomLuminanceSmoothing: number
  bloomIntensity: number
  bloomEffectRadius: number
  brightnessOffset: number
  contrastOffset: number
  saturationOffset: number
  vignetteDarkness: number
  sunBaseEmissive: number
  sunFacingBoost: number
  sunSpecularBoost: number
  sunRimBoost: number
  sunFalloff: number
  preBloomThreshold: number
  preBloomSoftness: number
  preBloomStrength: number
}

const isSunReactiveMaterial = (
  material: Material
): material is MeshStandardMaterial | MeshPhysicalMaterial =>
  material instanceof MeshStandardMaterial ||
  material instanceof MeshPhysicalMaterial

const getSunReactiveUniforms = (
  material: MeshStandardMaterial | MeshPhysicalMaterial
) => (material.userData as SunReactiveMaterialUserData).sunReactiveUniforms

const attachSunReactiveShader = (
  material: MeshStandardMaterial | MeshPhysicalMaterial,
  pipeline: Pick<
    ModelPipelineSettings,
    "sunFacingBoost" | "sunSpecularBoost" | "sunRimBoost" | "sunFalloff"
  >
) => {
  if (getSunReactiveUniforms(material)) {
    return
  }

  const uniforms: SunReactiveShaderUniforms = {
    sunDirection: { value: SUN_DIRECTION.clone() },
    sunFacingBoost: { value: pipeline.sunFacingBoost },
    sunSpecularBoost: { value: pipeline.sunSpecularBoost },
    sunRimBoost: { value: pipeline.sunRimBoost },
    sunFalloff: { value: pipeline.sunFalloff },
  }

  material.onBeforeCompile = (shader) => {
    shader.uniforms.sunDirection = uniforms.sunDirection
    shader.uniforms.sunFacingBoost = uniforms.sunFacingBoost
    shader.uniforms.sunSpecularBoost = uniforms.sunSpecularBoost
    shader.uniforms.sunRimBoost = uniforms.sunRimBoost
    shader.uniforms.sunFalloff = uniforms.sunFalloff

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vSunReactiveWorldPosition;
varying vec3 vSunReactiveWorldNormal;`
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
vec4 sunReactiveWorldPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	sunReactiveWorldPosition = batchingMatrix * sunReactiveWorldPosition;
#endif
#ifdef USE_INSTANCING
	sunReactiveWorldPosition = instanceMatrix * sunReactiveWorldPosition;
#endif
sunReactiveWorldPosition = modelMatrix * sunReactiveWorldPosition;
vSunReactiveWorldPosition = sunReactiveWorldPosition.xyz;
vSunReactiveWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );`
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec3 sunDirection;
uniform float sunFacingBoost;
uniform float sunSpecularBoost;
uniform float sunRimBoost;
uniform float sunFalloff;
varying vec3 vSunReactiveWorldPosition;
varying vec3 vSunReactiveWorldNormal;`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
vec3 sunReactiveNormal = normalize(vSunReactiveWorldNormal);
vec3 sunReactiveView = normalize(cameraPosition - vSunReactiveWorldPosition);
vec3 sunReactiveDirection = normalize(sunDirection);
float sunFacing = pow(max(dot(sunReactiveNormal, sunReactiveDirection), 0.0), max(sunFalloff, 0.0001));
float sunSpecular = pow(max(dot(reflect(-sunReactiveDirection, sunReactiveNormal), sunReactiveView), 0.0), 18.0) * sunSpecularBoost;
float sunRim = pow(1.0 - max(dot(sunReactiveNormal, sunReactiveView), 0.0), 3.0) * sunFacing * sunRimBoost;
vec3 sunReactiveTint = mix(vec3(1.0, 0.88, 0.66), vec3(1.0), 0.2);
totalEmissiveRadiance += sunReactiveTint * (sunFacing * sunFacingBoost + sunSpecular + sunRim);`
      )
  }

  ;(material.userData as SunReactiveMaterialUserData).sunReactiveUniforms =
    uniforms
  material.customProgramCacheKey = () => "sun-reactive-material-v1"
  material.needsUpdate = true
}

const enhanceAircraftMaterial = (
  material: MeshStandardMaterial | MeshPhysicalMaterial,
  pipeline: Pick<
    ModelPipelineSettings,
    | "sunBaseEmissive"
    | "sunFacingBoost"
    | "sunSpecularBoost"
    | "sunRimBoost"
    | "sunFalloff"
  >
) => {
  if (
    material.transparent ||
    material.opacity < 1 ||
    material.name === "Material.001"
  ) {
    return material
  }

  const enhancedMaterial = material.clone()
  attachSunReactiveShader(enhancedMaterial, pipeline)
  enhancedMaterial.emissive = enhancedMaterial.emissive
    .clone()
    .lerp(SUN_GLOW_COLOR, 0.18)
  enhancedMaterial.emissiveIntensity = pipeline.sunBaseEmissive

  return enhancedMaterial
}

const enhanceAircraftMeshMaterials = (
  mesh: Mesh,
  pipeline: Pick<
    ModelPipelineSettings,
    | "sunBaseEmissive"
    | "sunFacingBoost"
    | "sunSpecularBoost"
    | "sunRimBoost"
    | "sunFalloff"
  >
) => {
  if (Array.isArray(mesh.material)) {
    mesh.material = mesh.material.map((material) =>
      isSunReactiveMaterial(material)
        ? enhanceAircraftMaterial(material, pipeline)
        : material
    )
    return
  }

  if (isSunReactiveMaterial(mesh.material)) {
    mesh.material = enhanceAircraftMaterial(mesh.material, pipeline)
  }
}

const updateSunReactiveMaterial = (
  material: MeshStandardMaterial | MeshPhysicalMaterial,
  pipeline: Pick<
    ModelPipelineSettings,
    | "sunBaseEmissive"
    | "sunFacingBoost"
    | "sunSpecularBoost"
    | "sunRimBoost"
    | "sunFalloff"
  >
) => {
  material.emissiveIntensity = pipeline.sunBaseEmissive

  const uniforms = getSunReactiveUniforms(material)

  if (!uniforms) {
    return
  }

  uniforms.sunFacingBoost.value = pipeline.sunFacingBoost
  uniforms.sunSpecularBoost.value = pipeline.sunSpecularBoost
  uniforms.sunRimBoost.value = pipeline.sunRimBoost
  uniforms.sunFalloff.value = pipeline.sunFalloff
}

const updateSunReactiveMeshMaterials = (
  mesh: Mesh,
  pipeline: Pick<
    ModelPipelineSettings,
    | "sunBaseEmissive"
    | "sunFacingBoost"
    | "sunSpecularBoost"
    | "sunRimBoost"
    | "sunFalloff"
  >
) => {
  if (Array.isArray(mesh.material)) {
    for (const material of mesh.material) {
      if (isSunReactiveMaterial(material)) {
        updateSunReactiveMaterial(material, pipeline)
      }
    }
    return
  }

  if (isSunReactiveMaterial(mesh.material)) {
    updateSunReactiveMaterial(mesh.material, pipeline)
  }
}

interface CinematicWorldProps {
  focusX: number
}

interface HarrierModelProps extends CinematicWorldProps {
  pipeline: ModelPipelineSettings
}

function HarrierModel({ focusX, pipeline }: HarrierModelProps) {
  const groupRef = useRef<Group>(null)
  const driftRef = useRef(0)
  const { scene } = useGLTF(MODEL_PATH)

  const model = useMemo(() => {
    const nextModel = scene.clone(true)

    nextModel.traverse((child) => {
      if (!(child as Mesh).isMesh) return

      child.castShadow = true
      child.receiveShadow = true
      enhanceAircraftMeshMaterials(child as Mesh, pipeline)
    })

    return nextModel
  }, [pipeline, scene])

  useEffect(() => {
    model.traverse((child) => {
      if (!(child as Mesh).isMesh) return
      updateSunReactiveMeshMaterials(child as Mesh, pipeline)
    })
  }, [model, pipeline])

  const { center, scale } = useMemo(() => {
    const box = new Box3().setFromObject(model)
    const size = box.getSize(new Vector3())
    const nextCenter = box.getCenter(new Vector3())
    const maxDimension = Math.max(size.x, size.y, size.z, 1)

    return {
      center: nextCenter,
      scale: MODEL_TARGET_SIZE / maxDimension,
    }
  }, [model])

  useFrame((_, delta) => {
    const group = groupRef.current

    if (!group) return

    driftRef.current += delta
    const drift = driftRef.current

    group.position.y = 16 + Math.sin(drift * 0.45) * 1.5
    group.rotation.x = HARRIER_ROTATION.x + Math.sin(drift * 0.25) * 0.015
    group.rotation.y = HARRIER_ROTATION.y
    group.rotation.z = HARRIER_ROTATION.z + Math.sin(drift * 0.35) * 0.025
  })

  return (
    <Float speed={0.6} rotationIntensity={0.08} floatIntensity={0.2}>
      <group ref={groupRef} position={[focusX, 16, 12]}>
        <primitive
          object={model}
          scale={scale}
          position={[-center.x * scale, -center.y * scale, -center.z * scale]}
        />
      </group>
    </Float>
  )
}

export default function ModelScene({
  compositionOffsetX,
  effectsEnabled,
  settings,
}: SceneProps) {
  const { gl } = useThree()
  const focusX = compositionOffsetX * 92
  const pipeline = useMemo(
    () => getModelPostSettings(settings, effectsEnabled),
    [effectsEnabled, settings]
  )
  const sceneLook = useMemo(
    () =>
      effectsEnabled
        ? {
            background: GRADED_BACKGROUND,
            fogColor: "#cdb99c",
            fogNear: 170,
            fogFar: 700,
            hemiSky: "#efe4c9",
            hemiGround: "#6c5743",
            hemiIntensity: 1.3,
            keyColor: "#ffe1b3",
            keyIntensity: 3.75,
            fillColor: "#c0c7d6",
            fillIntensity: 0.34,
          }
        : {
            background: RAW_BACKGROUND,
            fogColor: null,
            fogNear: 0,
            fogFar: 0,
            hemiSky: "#ffffff",
            hemiGround: "#4a4a4a",
            hemiIntensity: 0.7,
            keyColor: "#ffffff",
            keyIntensity: 2.35,
            fillColor: "#d8dee8",
            fillIntensity: 0.18,
          },
    [effectsEnabled]
  )

  useEffect(() => {
    gl.toneMapping = effectsEnabled ? NoToneMapping : ACESFilmicToneMapping
    gl.toneMappingExposure = 1

    return () => {
      gl.toneMapping = ACESFilmicToneMapping
      gl.toneMappingExposure = 1
    }
  }, [effectsEnabled, gl])

  return (
    <>
      <color attach="background" args={[sceneLook.background]} />
      {sceneLook.fogColor ? (
        <fog
          attach="fog"
          args={[sceneLook.fogColor, sceneLook.fogNear, sceneLook.fogFar]}
        />
      ) : null}

      <PerspectiveCamera
        makeDefault
        position={[focusX + 130, 44, 238]}
        fov={17}
        near={1.5}
        far={1200}
      />

      <hemisphereLight
        args={[
          sceneLook.hemiSky,
          sceneLook.hemiGround,
          sceneLook.hemiIntensity,
        ]}
        position={[0, 220, 0]}
      />
      <directionalLight
        color={sceneLook.keyColor}
        intensity={sceneLook.keyIntensity}
        position={SUN_LIGHT_POSITION.toArray()}
        castShadow
      />
      <directionalLight
        color={sceneLook.fillColor}
        intensity={sceneLook.fillIntensity}
        position={[-240, 140, -220]}
      />

      <Terrain offsetX={focusX} />
      <HarrierModel focusX={focusX} pipeline={pipeline} />

      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.06}
        autoRotate
        autoRotateSpeed={0.55}
        enablePan={false}
        minDistance={175}
        maxDistance={360}
        minPolarAngle={0.82}
        maxPolarAngle={1.5}
        target={[focusX, 16, 6]}
      />

      <ModelPostProcessing
        effectsEnabled={effectsEnabled}
        pipeline={pipeline}
      />
    </>
  )
}

interface ModelPostProcessingProps {
  effectsEnabled: boolean
  pipeline: ModelPipelineSettings
}

function ModelPostProcessing({
  effectsEnabled,
  pipeline,
}: ModelPostProcessingProps) {
  const {
    blackLift,
    bloomEffectRadius,
    bloomIntensity,
    bloomLuminanceSmoothing,
    bloomLuminanceThreshold,
    clip,
    contrastOffset,
    dustGrade,
    exposure,
    oliveGrade,
    preBloomSoftness,
    preBloomStrength,
    preBloomThreshold,
    saturationOffset,
    shoulder,
    brightnessOffset,
    vignetteDarkness,
  } = pipeline

  if (!effectsEnabled) return null

  return (
    <EffectComposer enableNormalPass={false} multisampling={4}>
      <SunPreBloom
        threshold={preBloomThreshold}
        softness={preBloomSoftness}
        strength={preBloomStrength}
      />
      <Bloom
        mipmapBlur
        luminanceThreshold={bloomLuminanceThreshold}
        luminanceSmoothing={bloomLuminanceSmoothing}
        intensity={bloomIntensity}
        radius={bloomEffectRadius}
      />
      <BrightnessContrast
        brightness={brightnessOffset}
        contrast={contrastOffset}
      />
      <HueSaturation saturation={saturationOffset} />
      <SceneGrade
        exposure={exposure}
        shoulder={shoulder}
        clip={clip}
        oliveGrade={oliveGrade}
        dustGrade={dustGrade}
        blackLift={blackLift}
      />
      <Vignette eskil={false} offset={0.18} darkness={vignetteDarkness} />
    </EffectComposer>
  )
}

function getModelPostSettings(
  settings: WorkbenchSettings,
  effectsEnabled: boolean
): ModelPipelineSettings {
  const exposure = MathUtils.clamp(settings.exposure, 0.5, 4)
  const shoulder = MathUtils.clamp(settings.shoulder, 0.3, 1.5)
  const clip = MathUtils.clamp(settings.clip, 0, 1.25)
  const bloomThreshold = MathUtils.clamp(settings.bloomThreshold, 0.45, 1.5)
  const bloomStrength = MathUtils.clamp(settings.bloomStrength, 0, 2)
  const bloomRadius = MathUtils.clamp(settings.bloomRadius, 0.5, 4)
  const oliveGrade = MathUtils.clamp(settings.oliveGrade, 0, 2)
  const dustGrade = MathUtils.clamp(settings.dustGrade, 0, 2)
  const blackLift = MathUtils.clamp(settings.blackLift, 0, 0.45)
  const sunFacingBoost = MathUtils.clamp(settings.sunFacingBoost, 0, 1.2)
  const sunSpecularBoost = MathUtils.clamp(settings.sunSpecularBoost, 0, 1.2)
  const sunRimBoost = MathUtils.clamp(settings.sunRimBoost, 0, 0.5)
  const sunFalloff = MathUtils.clamp(settings.sunFalloff, 0.75, 6)

  const exposureMix = MathUtils.clamp((exposure - 0.5) / 2.5, 0, 1)
  const thresholdMix = MathUtils.clamp((1.2 - bloomThreshold) / 0.75, 0, 1)
  const bloomMix = MathUtils.clamp(bloomStrength / 1.25, 0, 1)
  const sunFacingMix = MathUtils.clamp(sunFacingBoost / 1.2, 0, 1)
  const sunSpecularMix = MathUtils.clamp(sunSpecularBoost / 1.2, 0, 1)

  if (!effectsEnabled) {
    return {
      exposure,
      shoulder,
      clip,
      bloomThreshold,
      bloomStrength,
      bloomRadius,
      oliveGrade,
      dustGrade,
      blackLift,
      bloomLuminanceThreshold: 1,
      bloomLuminanceSmoothing: 0,
      bloomIntensity: 0,
      bloomEffectRadius: 0,
      brightnessOffset: 0,
      contrastOffset: 0,
      saturationOffset: 0,
      vignetteDarkness: 0,
      sunBaseEmissive: 0,
      sunFacingBoost: 0,
      sunSpecularBoost: 0,
      sunRimBoost: 0,
      sunFalloff,
      preBloomThreshold: 1,
      preBloomSoftness: 0,
      preBloomStrength: 0,
    }
  }

  return {
    exposure,
    shoulder,
    clip,
    bloomThreshold,
    bloomStrength,
    bloomRadius,
    oliveGrade,
    dustGrade,
    blackLift,
    bloomLuminanceThreshold: MathUtils.clamp(
      bloomThreshold - exposureMix * 0.16 + thresholdMix * -0.04,
      0.64,
      1.08
    ),
    bloomLuminanceSmoothing: MathUtils.lerp(0.08, 0.18, bloomRadius / 3),
    bloomIntensity:
      bloomStrength *
      MathUtils.lerp(0.7, 1.95, exposureMix) *
      (0.96 + thresholdMix * 0.5),
    bloomEffectRadius: MathUtils.clamp(
      0.2 + (bloomRadius / 3) * 0.78,
      0.2,
      0.92
    ),
    brightnessOffset: MathUtils.clamp(blackLift * 0.16, 0, 0.06),
    contrastOffset: MathUtils.clamp(-(blackLift * 0.22), -0.1, 0),
    saturationOffset: MathUtils.clamp(
      oliveGrade * 0.04 - dustGrade * 0.025,
      -0.08,
      0.06
    ),
    vignetteDarkness: MathUtils.clamp(
      0.33 + bloomMix * 0.08 + exposureMix * 0.04,
      0.33,
      0.48
    ),
    sunBaseEmissive: MathUtils.lerp(0.018, 0.065, exposureMix),
    sunFacingBoost,
    sunSpecularBoost,
    sunRimBoost,
    sunFalloff,
    preBloomThreshold: MathUtils.clamp(
      shoulder - 0.08 - thresholdMix * 0.08 - sunFacingMix * 0.04,
      0.48,
      0.82
    ),
    preBloomSoftness: MathUtils.lerp(0.09, 0.18, bloomRadius / 3),
    preBloomStrength: MathUtils.clamp(
      0.14 + bloomMix * 0.12 + sunFacingMix * 0.1 + sunSpecularMix * 0.08,
      0.14,
      0.42
    ),
  }
}

useGLTF.preload(MODEL_PATH)
