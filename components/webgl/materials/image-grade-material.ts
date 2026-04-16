import { ShaderMaterial, Vector2 } from "three"
import type { Texture, Uniform } from "three"

export const getTextureDimensions = (
  map: Texture,
  fallbackWidth: number,
  fallbackHeight: number
) => {
  const image = map.image as { width?: number; height?: number } | undefined

  return {
    width: image?.width ?? fallbackWidth,
    height: image?.height ?? fallbackHeight,
  }
}

export interface ImageGradeUniforms {
  uTexture: Uniform<Texture | null>
  uTextureSize: Uniform<Vector2>
  uExposure: Uniform<number>
  uShoulder: Uniform<number>
  uClip: Uniform<number>
  uBloomThreshold: Uniform<number>
  uBloomStrength: Uniform<number>
  uBloomRadius: Uniform<number>
  uOliveGrade: Uniform<number>
  uDustGrade: Uniform<number>
  uBlackLift: Uniform<number>
  uEffectsMix: Uniform<number>
  uViewport: Uniform<Vector2>
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  varying vec2 vUv;

  uniform sampler2D uTexture;
  uniform vec2 uTextureSize;
  uniform float uExposure;
  uniform float uShoulder;
  uniform float uClip;
  uniform float uBloomThreshold;
  uniform float uBloomStrength;
  uniform float uBloomRadius;
  uniform float uOliveGrade;
  uniform float uDustGrade;
  uniform float uBlackLift;
  uniform float uEffectsMix;
  uniform vec2 uViewport;

  float bbLuma(vec3 color) {
    return dot(color, vec3(0.2126, 0.7152, 0.0722));
  }

  vec3 sampleBloom(vec2 sampleUv) {
    vec2 clampedUv = clamp(sampleUv, vec2(0.0), vec2(1.0));
    vec3 sampleColor = texture2D(uTexture, clampedUv).rgb * uExposure;
    float mask = smoothstep(uBloomThreshold, 1.35, bbLuma(sampleColor));
    return sampleColor * mask;
  }

  void main() {
    vec3 source = texture2D(uTexture, vUv).rgb;
    vec3 exposed = source * uExposure;
    float viewportAspect = uViewport.x / max(uViewport.y, 0.0001);
    float shoulderEnd = mix(1.1, 1.45, clamp(viewportAspect / 1.777, 0.0, 1.0));
    float highlightMask = smoothstep(uShoulder, shoulderEnd, bbLuma(exposed));
    vec3 clipped = mix(exposed, vec3(1.0), highlightMask * uClip);
    float highlightLuma = bbLuma(clipped);
    vec3 washed = mix(clipped, vec3(highlightLuma), highlightMask * 0.18);

    vec2 texel = vec2(1.0) / max(uTextureSize, vec2(1.0));
    vec2 bloomStep = texel * uBloomRadius * 3.5;
    vec3 bloom = sampleBloom(vUv) * 0.16;
    bloom += sampleBloom(vUv + vec2(bloomStep.x, 0.0)) * 0.12;
    bloom += sampleBloom(vUv - vec2(bloomStep.x, 0.0)) * 0.12;
    bloom += sampleBloom(vUv + vec2(0.0, bloomStep.y)) * 0.12;
    bloom += sampleBloom(vUv - vec2(0.0, bloomStep.y)) * 0.12;
    bloom += sampleBloom(vUv + bloomStep) * 0.08;
    bloom += sampleBloom(vUv - bloomStep) * 0.08;
    bloom += sampleBloom(vUv + vec2(bloomStep.x, -bloomStep.y)) * 0.08;
    bloom += sampleBloom(vUv + vec2(-bloomStep.x, bloomStep.y)) * 0.08;
    bloom += sampleBloom(vUv + vec2(bloomStep.x * 2.0, 0.0)) * 0.05;
    bloom += sampleBloom(vUv - vec2(bloomStep.x * 2.0, 0.0)) * 0.05;
    bloom += sampleBloom(vUv + vec2(0.0, bloomStep.y * 2.0)) * 0.05;
    bloom += sampleBloom(vUv - vec2(0.0, bloomStep.y * 2.0)) * 0.05;

    float bloomLuma = bbLuma(bloom);
    vec3 bloomSoft = mix(bloom, vec3(bloomLuma), 0.42) * uBloomStrength;
    vec3 finalColor = washed + bloomSoft;

    float gradeLuma = bbLuma(finalColor);
    float shadowMask = 1.0 - smoothstep(0.18, 0.72, gradeLuma);
    float warmMask = smoothstep(0.24, 0.92, gradeLuma);
    vec3 oliveTarget = mix(finalColor, vec3(gradeLuma * 0.78, gradeLuma * 0.82, gradeLuma * 0.58), 0.9);
    vec3 dustTarget = mix(finalColor, vec3(gradeLuma * 1.08, gradeLuma * 0.9, gradeLuma * 0.56), 0.88);

    finalColor = mix(finalColor, oliveTarget, uOliveGrade * shadowMask);
    finalColor = mix(finalColor, dustTarget, uDustGrade * warmMask);

    float liftedLumaMask = 1.0 - smoothstep(0.05, 0.42, bbLuma(finalColor));
    vec3 liftedFloor = vec3(uBlackLift * 0.85, uBlackLift * 0.9, uBlackLift * 0.78);
    finalColor = mix(finalColor, max(finalColor, liftedFloor), liftedLumaMask);

    finalColor = mix(source, finalColor, uEffectsMix);

    gl_FragColor = vec4(clamp(finalColor, 0.0, 1.0), 1.0);
  }
`

export const createImageGradeMaterial = (
  map: Texture,
  width: number,
  height: number
) =>
  new ShaderMaterial({
    uniforms: {
      uTexture: { value: map },
      uTextureSize: {
        value: new Vector2(
          getTextureDimensions(map, width, height).width,
          getTextureDimensions(map, width, height).height
        ),
      },
      uExposure: { value: 1 },
      uShoulder: { value: 0.75 },
      uClip: { value: 0.75 },
      uBloomThreshold: { value: 0.8 },
      uBloomStrength: { value: 0 },
      uBloomRadius: { value: 1 },
      uOliveGrade: { value: 0 },
      uDustGrade: { value: 0 },
      uBlackLift: { value: 0 },
      uEffectsMix: { value: 1 },
      uViewport: { value: new Vector2(width, height) },
    },
    vertexShader,
    fragmentShader,
  }) as ShaderMaterial & { uniforms: ImageGradeUniforms }
