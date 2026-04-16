import { Uniform } from "three"
import { BlendFunction, Effect } from "postprocessing"
import { wrapEffect } from "@react-three/postprocessing"

const fragmentShader = /* glsl */ `
  uniform float exposure;
  uniform float shoulder;
  uniform float clip;
  uniform float oliveGrade;
  uniform float dustGrade;
  uniform float blackLift;

  float bbLuma(vec3 color) {
    return dot(color, vec3(0.2126, 0.7152, 0.0722));
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec3 source = inputColor.rgb * exposure;
    float viewportAspect = resolution.x / max(resolution.y, 0.0001);
    float shoulderEnd = mix(1.1, 1.45, clamp(viewportAspect / 1.777, 0.0, 1.0));
    float highlightMask = smoothstep(shoulder, shoulderEnd, bbLuma(source));
    vec3 clipped = mix(source, vec3(1.0), highlightMask * clip);
    float highlightLuma = bbLuma(clipped);
    vec3 washed = mix(clipped, vec3(highlightLuma), highlightMask * 0.18);

    float gradeLuma = bbLuma(washed);
    float shadowMask = 1.0 - smoothstep(0.18, 0.72, gradeLuma);
    float warmMask = smoothstep(0.24, 0.92, gradeLuma);
    vec3 oliveTarget = mix(washed, vec3(gradeLuma * 0.78, gradeLuma * 0.82, gradeLuma * 0.58), 0.9);
    vec3 dustTarget = mix(washed, vec3(gradeLuma * 1.08, gradeLuma * 0.9, gradeLuma * 0.56), 0.88);

    vec3 finalColor = mix(washed, oliveTarget, oliveGrade * shadowMask);
    finalColor = mix(finalColor, dustTarget, dustGrade * warmMask);

    float liftedLumaMask = 1.0 - smoothstep(0.05, 0.42, bbLuma(finalColor));
    vec3 liftedFloor = vec3(blackLift * 0.85, blackLift * 0.9, blackLift * 0.78);
    finalColor = mix(finalColor, max(finalColor, liftedFloor), liftedLumaMask);

    outputColor = vec4(clamp(finalColor, 0.0, 1.0), inputColor.a);
  }
`

interface PhaseOneGradeEffectOptions {
  exposure?: number
  shoulder?: number
  clip?: number
  oliveGrade?: number
  dustGrade?: number
  blackLift?: number
}

class PhaseOneGradeEffectImpl extends Effect {
  constructor({
    exposure = 1,
    shoulder = 0.72,
    clip = 0.82,
    oliveGrade = 0.32,
    dustGrade = 0.22,
    blackLift = 0.08,
  }: PhaseOneGradeEffectOptions = {}) {
    super("PhaseOneGradeEffect", fragmentShader, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map([
        ["exposure", new Uniform(exposure)],
        ["shoulder", new Uniform(shoulder)],
        ["clip", new Uniform(clip)],
        ["oliveGrade", new Uniform(oliveGrade)],
        ["dustGrade", new Uniform(dustGrade)],
        ["blackLift", new Uniform(blackLift)],
      ]),
    })
  }
}

const PhaseOneGradeBase = wrapEffect(PhaseOneGradeEffectImpl)

export default function PhaseOneGrade(props: PhaseOneGradeEffectOptions) {
  return <PhaseOneGradeBase {...props} />
}
