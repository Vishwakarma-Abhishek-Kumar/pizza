import { Suspense, useCallback, useEffect, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { AdaptiveDpr, View } from '@react-three/drei'
import * as THREE from 'three'
import StoryScene from './scenes/StoryScene'
import MenuScene from './scenes/MenuScene'
import IngredientScene from './scenes/IngredientScene'
import CraftScene from './scenes/CraftScene'
import OfferScene from './scenes/OfferScene'
import FinalScene from './scenes/FinalScene'
import { preloadProps } from './Props'
import { onScroll } from '../lib/scroll'
import { ui } from '../lib/store'

const SCENES = {
  story: StoryScene,
  menu: MenuScene,
  ingredient: IngredientScene,
  craft: CraftScene,
  offer: OfferScene,
  final: FinalScene,
}

preloadProps()

// While the page scrolls, draw at lower resolution; AdaptiveDpr sharpens it again once scrolling stops.
function ScrollRegress() {
  const regress = useThree((s) => s.performance.regress)
  useEffect(() => onScroll(regress), [regress])
  return null
}

// drei's View draws a newly mounted scene once even while it is off screen, which builds every
// shader on the spot and freezes the page. So each scene stays hidden until its shaders are built
// in the background and its textures uploaded one at a time; only then is it shown.
function Prepare({ onReady }) {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    let stop = false
    const nextTask = () => new Promise((r) => setTimeout(r, 0))
    const nextFrame = () => new Promise((r) => requestAnimationFrame(r))
    ;(async () => {
      // two frames first, so the scene's environment map is drawn before its materials compile
      await nextFrame()
      await nextFrame()
      // one top-level object at a time (with the whole scene's lights), so no single step is long
      for (const part of [...scene.children]) {
        if (stop) return
        await gl.compileAsync(part, camera, scene)
      }
      const textures = new Set()
      const add = (v) => v?.isTexture && textures.add(v)
      scene.traverse((o) =>
        [o.material].flat().forEach((m) => {
          if (!m) return
          Object.values(m).forEach(add)
          Object.values(m.uniforms || {}).forEach((u) => add(u.value))
        }),
      )
      for (const tex of textures) {
        if (stop) return
        gl.initTexture(tex)
        await nextTask()
      }
      if (!stop) onReady()
    })()
    return () => {
      stop = true
    }
  }, [gl, scene, camera, onReady])
  return null
}

// One WebGL context for the whole page. Each section draws into it through a <View>,
// which only renders while its element is on screen.
export function Canvas3D() {
  return (
    <Canvas
      className="webgl"
      style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 1, pointerEvents: 'none' }}
      dpr={[1, 1.5]}
      performance={{ min: 0.75, debounce: 300 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NeutralToneMapping
        gl.toneMappingExposure = 1.02
        gl.setClearColor(0x000000, 0)
      }}
    >
      <View.Port />
      <AdaptiveDpr />
      <ScrollRegress />
    </Canvas>
  )
}

export default function Stage({ name, ...props }) {
  const Scene = SCENES[name]
  const [ready, setReady] = useState(false)
  const onReady = useCallback(() => {
    setReady(true)
    ui.set({ stageReady: true }) // the loader waits for the first scene
  }, [])
  return (
    <View className="stage-view" visible={ready}>
      <Suspense fallback={null}>
        <Scene {...props} />
        <Prepare onReady={onReady} />
      </Suspense>
    </View>
  )
}
