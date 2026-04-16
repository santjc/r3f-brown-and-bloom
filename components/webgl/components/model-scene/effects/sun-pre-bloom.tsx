import { Uniform } from "three"
import { BlendFunction, Effect } from "postprocessing"
import { wrapEffect } from "@react-three/postprocessing"

const fragmentShader = /* glsl */ `
  uniform float threshold;
  uniform float softness;
  uniform float strength;

  float bbLuma(vec3 color) {
    return dot(color, vec3(0.2126, 0.7152, 0.0722));
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    float highlight = smoothstep(
      threshold - softness,
      threshold + softness,
      bbLuma(inputColor.rgb)
    );
    vec3 warmTarget = mix(inputColor.rgb, vec3(1.0, 0.92, 0.72), 0.42);
    vec3 clippedTarget = mix(warmTarget, vec3(1.0), 0.18);
    vec3 preBloomColor = mix(inputColor.rgb, clippedTarget, highlight * strength);

    outputColor = vec4(preBloomColor, inputColor.a);
  }
`

interface SunPreBloomEffectOptions {
  threshold?: number
  softness?: number
  strength?: number
}

class SunPreBloomEffectImpl extends Effect {
  constructor({
    threshold = 0.7,
    softness = 0.1,
    strength = 0.14,
  }: SunPreBloomEffectOptions = {}) {
    super("SunPreBloomEffect", fragmentShader, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map([
        ["threshold", new Uniform(threshold)],
        ["softness", new Uniform(softness)],
        ["strength", new Uniform(strength)],
      ]),
    })
  }
}

const SunPreBloomBase = wrapEffect(SunPreBloomEffectImpl)

export default function SunPreBloom(props: SunPreBloomEffectOptions) {
  return <SunPreBloomBase {...props} />
}
