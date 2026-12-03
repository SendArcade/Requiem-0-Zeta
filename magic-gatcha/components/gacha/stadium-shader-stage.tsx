'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'

import type { MachinePhase } from '@/components/gacha/gacha-machine'

interface Props {
  tintColor?: string // hex e.g. '#E6007E', '#FFC919', '#0080FF'
  intensity?: number
  phase?: MachinePhase
  className?: string
  priority?: boolean
}

/** Parses a hex color string into [r, g, b] in the 0..1 range. */
function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim()
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255
    const g = parseInt(clean[1] + clean[1], 16) / 255
    const b = parseInt(clean[2] + clean[2], 16) / 255
    return [r, g, b]
  }
  if (clean.length === 6) {
    const r = parseInt(clean.substring(0, 2), 16) / 255
    const g = parseInt(clean.substring(2, 4), 16) / 255
    const b = parseInt(clean.substring(4, 6), 16) / 255
    return [r, g, b]
  }
  // Default fallback: #E6007E (electric magenta)
  return [0.902, 0.0, 0.494]
}

const VERTEX_SHADER_SRC = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`

const FRAGMENT_SHADER_SRC = `
  precision highp float;
  varying vec2 v_uv;

  uniform sampler2D u_base;
  uniform sampler2D u_light;
  uniform vec3 u_tint;
  uniform float u_intensity;
  uniform float u_time;
  uniform float u_pulseSpeed;

  void main() {
    vec3 base = texture2D(u_base, v_uv).rgb;
    vec3 light = texture2D(u_light, v_uv).rgb;

    // 1. Calculate lighting power
    float maxL = max(light.r, max(light.g, light.b));
    float minL = min(light.r, min(light.g, light.b));
    float colored = max(0.0, maxL - minL);

    // 2. Dynamic breathing pulse driven by phase
    float pulse = 1.0 + 0.08 * sin(u_time * u_pulseSpeed);

    // 3. Keep incandescent center bulbs hot-white, tint atmospheric beams & neon
    vec3 tinted = (u_tint * colored * pulse + vec3(minL)) * u_intensity;

    // 4. Screen blend mode onto the metallic stadium base:
    // final = 1.0 - (1.0 - base) * (1.0 - tinted)
    vec3 result = 1.0 - (1.0 - base) * (1.0 - clamp(tinted, 0.0, 1.0));

    gl_FragColor = vec4(result, 1.0);
  }
`

/**
 * WebGL-powered dynamic Beyblade Stadium lighting stage.
 *
 * Uses two passes (metallic base + lighting mask) to tint floodlights, beams,
 * and arena floor rings smoothly without altering the metallic stadium or sky.
 */
export function StadiumShaderStage({
  tintColor = '#E6007E',
  intensity = 1.0,
  phase = 'idle',
  className = 'absolute inset-0 size-full object-cover',
  priority = true,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [glReady, setGlReady] = useState(false)
  const [glFailed, setGlFailed] = useState(false)

  // Keep latest props in refs for the RAF render loop
  const tintRef = useRef(tintColor)
  const intensityRef = useRef(intensity)
  const phaseRef = useRef(phase)

  useEffect(() => {
    tintRef.current = tintColor
  }, [tintColor])

  useEffect(() => {
    intensityRef.current = intensity
  }, [intensity])

  useEffect(() => {
    phaseRef.current = phase
  }, [phase])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let isCancelled = false
    let animId: number | null = null

    const gl = (canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    }) ||
      canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null

    if (!gl) {
      setGlFailed(true)
      return
    }

    const compileShader = (type: number, src: string): WebGLShader | null => {
      const shader = gl.createShader(type)
      if (!shader) return null
      gl.shaderSource(shader, src)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.warn('[StadiumShader] Shader compile failed:', gl.getShaderInfoLog(shader))
        gl.deleteShader(shader)
        return null
      }
      return shader
    }

    const vertShader = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_SRC)
    const fragShader = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC)

    if (!vertShader || !fragShader) {
      setGlFailed(true)
      return
    }

    const program = gl.createProgram()
    if (!program) {
      setGlFailed(true)
      return
    }

    gl.attachShader(program, vertShader)
    gl.attachShader(program, fragShader)
    gl.linkProgram(program)

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('[StadiumShader] Program link failed:', gl.getProgramInfoLog(program))
      setGlFailed(true)
      return
    }

    gl.useProgram(program)

    // Full screen quad buffer
    const quadBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    )

    const posLoc = gl.getAttribLocation(program, 'a_pos')
    gl.enableVertexAttribArray(posLoc)
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)

    const baseLoc = gl.getUniformLocation(program, 'u_base')
    const lightLoc = gl.getUniformLocation(program, 'u_light')
    const tintLoc = gl.getUniformLocation(program, 'u_tint')
    const intensityLoc = gl.getUniformLocation(program, 'u_intensity')
    const timeLoc = gl.getUniformLocation(program, 'u_time')
    const pulseSpeedLoc = gl.getUniformLocation(program, 'u_pulseSpeed')

    gl.uniform1i(baseLoc, 0)
    gl.uniform1i(lightLoc, 1)

    let baseLoaded = false
    let lightLoaded = false

    const createTextureFromImage = (
      url: string,
      unit: number,
      onLoad: () => void,
    ): WebGLTexture | null => {
      const tex = gl.createTexture()
      if (!tex) return null

      const img = new window.Image()
      img.crossOrigin = 'anonymous'
      img.src = url
      img.onload = () => {
        if (isCancelled) return
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, tex)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img)
        onLoad()
      }
      img.onerror = () => {
        if (!isCancelled) setGlFailed(true)
      }
      return tex
    }

    const checkBothLoaded = () => {
      if (baseLoaded && lightLoaded && !isCancelled) {
        setGlReady(true)
      }
    }

    const baseTex = createTextureFromImage('/brand/stadium/stadium-base.webp', 0, () => {
      baseLoaded = true
      checkBothLoaded()
    })
    const lightTex = createTextureFromImage('/brand/stadium/stadium-light.webp', 1, () => {
      lightLoaded = true
      checkBothLoaded()
    })

    // Animation state
    const startTime = performance.now()
    const initialTarget = parseHexColor(tintRef.current)
    let currentR = initialTarget[0]
    let currentG = initialTarget[1]
    let currentB = initialTarget[2]
    let currentIntensity = intensityRef.current

    const render = () => {
      if (isCancelled) return

      if (baseLoaded && lightLoaded) {
        const targetColor = parseHexColor(tintRef.current)
        const p = phaseRef.current

        // Smooth color interpolation (glides smoothly across hues)
        currentR += (targetColor[0] - currentR) * 0.08
        currentG += (targetColor[1] - currentG) * 0.08
        currentB += (targetColor[2] - currentB) * 0.08

        // Phase-driven pulse frequency & energy intensity
        let targetPulseSpeed = 2.0
        let targetIntensityVal = intensityRef.current

        if (p === 'cranking') {
          targetPulseSpeed = 6.0
          targetIntensityVal *= 1.3
        } else if (p === 'dropping') {
          targetPulseSpeed = 4.0
          targetIntensityVal *= 1.15
        } else if (p === 'wobble') {
          targetPulseSpeed = 8.5
          targetIntensityVal *= 1.25
        } else if (p === 'bursting') {
          targetPulseSpeed = 12.0
          targetIntensityVal *= 1.7
        } else if (p === 'awaiting') {
          targetPulseSpeed = 3.5
          targetIntensityVal *= 1.2
        }

        currentIntensity += (targetIntensityVal - currentIntensity) * 0.1

        const elapsedSeconds = (performance.now() - startTime) / 1000

        gl.uniform3f(tintLoc, currentR, currentG, currentB)
        gl.uniform1f(intensityLoc, currentIntensity)
        gl.uniform1f(pulseSpeedLoc, targetPulseSpeed)
        gl.uniform1f(timeLoc, elapsedSeconds)

        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.drawArrays(gl.TRIANGLES, 0, 6)
      }

      animId = requestAnimationFrame(render)
    }

    animId = requestAnimationFrame(render)

    return () => {
      isCancelled = true
      if (animId) cancelAnimationFrame(animId)
      if (baseTex) gl.deleteTexture(baseTex)
      if (lightTex) gl.deleteTexture(lightTex)
      if (quadBuffer) gl.deleteBuffer(quadBuffer)
      if (vertShader) gl.deleteShader(vertShader)
      if (fragShader) gl.deleteShader(fragShader)
      if (program) gl.deleteProgram(program)
    }
  }, [])

  return (
    <div className="relative size-full select-none overflow-hidden">
      {/* Fallback image shown during SSR, initial texture load, or if WebGL is unavailable */}
      {(!glReady || glFailed) && (
        <Image
          src="/brand/stadium/stadium-composite.webp"
          alt="Beyblade Stadium Arena"
          fill
          priority={priority}
          sizes="(max-width: 1024px) 100vw, 680px"
          className="z-0 object-cover"
        />
      )}

      <canvas
        ref={canvasRef}
        width={1024}
        height={576}
        className={`${className} ${glReady && !glFailed ? 'opacity-100' : 'opacity-0'} transition-opacity duration-500`}
        aria-hidden="true"
      />
    </div>
  )
}
