import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import CustomShaderMaterial from 'three-custom-shader-material/vanilla'

//Post-processing
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'

import GUI from 'lil-gui'
import slicedVertexShader from './shaders/sliced/vertex.glsl'
import slicedFragmentShader from './shaders/sliced/fragment.glsl'


/**
 * Base
 */
// Debug
const gui = new GUI({ width: 325 })
const debugObject = {}

// Canvas
const canvas = document.querySelector('canvas.webgl')

// Scene
const scene = new THREE.Scene()

// Loaders
const rgbeLoader = new RGBELoader()
const dracoLoader = new DRACOLoader()
dracoLoader.setDecoderPath('./draco/')
const gltfLoader = new GLTFLoader()
gltfLoader.setDRACOLoader(dracoLoader)

/**
 * Environment map
 */
rgbeLoader.load('./aerodynamics_workshop.hdr', (environmentMap) =>
{
    environmentMap.mapping = THREE.EquirectangularReflectionMapping

    scene.background = environmentMap
    scene.backgroundIntensity = 0.7
    scene.backgroundBlurriness = 0.3
    scene.environment = environmentMap
    scene.environmentIntensity = 1.2
})

/**
 * Sliced model
 */

const uniforms = {
    uSliceStart: new THREE.Uniform(1.75),
    uSliceArc: new THREE.Uniform(1.25)
}

gui.add(uniforms.uSliceStart, 'value', - Math.PI, Math.PI, 0.001).name("uSliceStart")
gui.add(uniforms.uSliceArc, 'value', 0, Math.PI * 2, 0.001).name("uSliceArc")


//PatchMap
const PatchMap = {
    csm_Slice: {
        '#include <colorspace_fragment>': 
        `
            #include <colorspace_fragment>

            if(!gl_FrontFacing) {
                gl_FragColor = vec4(0.15, 0.16, 0.17, 1.0 );
            }

        `

    }
}


// Material
const material = new THREE.MeshPhysicalMaterial({
    metalness: 1.0,
    roughness: 0.15,           // Industrial stainless steel
    envMapIntensity: 1.5,   
    color: '#a8acb0',       // True stainless steel color
    ior: 2.5,       
    clearcoat: 0.3,           // Subtle protective layer
    clearcoatRoughness: 0.25,  // Slight diffusion
    reflectivity: 0.8,        // High for polished metal

})

const slicedMaterial = new CustomShaderMaterial({
    // CSM
    baseMaterial: THREE.MeshPhysicalMaterial,
    vertexShader: slicedVertexShader,
    fragmentShader: slicedFragmentShader,
    uniforms: uniforms,
    patchMap: PatchMap,
    silent: true,
    
    metalness: 1.0,
    roughness: 0.15,          // Slightly more polished
    envMapIntensity: 1.5,
    color: '#a8acb0',  
    ior: 2.5,     // Hero piece gets more shine
    clearcoat: 0.35,
    clearcoatRoughness: 0.2,
    reflectivity: 0.8,       // Lighter for contrast
    side: THREE.DoubleSide
})

const slicedDepthMaterial = new CustomShaderMaterial({
    // CSM
    baseMaterial: THREE.MeshDepthMaterial,
    vertexShader: slicedVertexShader,
    fragmentShader: slicedFragmentShader,
    uniforms: uniforms,
    patchMap: PatchMap,

    silent: true,
    
    // MesshStandardMaterial
    depthPacking: THREE.RGBADepthPacking
})

// Model

let model = null

gltfLoader.load('./gears.glb', (gltf) => {
    model = gltf.scene

    model.traverse((child) =>{
            if (child.isMesh) {
            // Enabling smooth shading
            child.geometry.computeVertexNormals()    

            if(child.name === 'outerHull') {
                child.material = slicedMaterial
                child.customDepthMaterial = slicedDepthMaterial
            } 
            else {
                child.material = material
            }

            child.castShadow = true
            child.receiveShadow = true
        }
    })

    scene.add(model)
})

/**
 * Plane
 */
const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10, 10),
    new THREE.MeshStandardMaterial({ color: '#aaaaaa' })
)
plane.receiveShadow = true
plane.position.x = - 4
plane.position.y = - 3
plane.position.z = - 4
plane.lookAt(new THREE.Vector3(0, 0, 0))
scene.add(plane)

/**
 * Lights
 */
const directionalLight = new THREE.DirectionalLight('#ffffff', 4)
directionalLight.position.set(6.25, 3, 4)
directionalLight.castShadow = true
directionalLight.shadow.mapSize.set(1024, 1024)
directionalLight.shadow.camera.near = 0.1
directionalLight.shadow.camera.far = 30
directionalLight.shadow.normalBias = 0.05
directionalLight.shadow.camera.top = 8
directionalLight.shadow.camera.right = 8
directionalLight.shadow.camera.bottom = -8
directionalLight.shadow.camera.left = -8
scene.add(directionalLight)

/**
 * Sizes
 */
const sizes = {
    width: window.innerWidth,
    height: window.innerHeight,
    pixelRatio: Math.min(window.devicePixelRatio, 2)
}

window.addEventListener('resize', () =>
{
    // Update sizes
    sizes.width = window.innerWidth
    sizes.height = window.innerHeight
    sizes.pixelRatio = Math.min(window.devicePixelRatio, 2)

    // Update camera
    camera.aspect = sizes.width / sizes.height
    camera.updateProjectionMatrix()

    // Update renderer
    renderer.setSize(sizes.width, sizes.height)
    renderer.setPixelRatio(sizes.pixelRatio)

    // Update FXAA pixel size calculation for accurate edge detection
    composer.setSize(sizes.width, sizes.height)
    fxaaPass.material.uniforms['resolution'].value.x = 1 / (sizes.width * sizes.pixelRatio)
    fxaaPass.material.uniforms['resolution'].value.y = 1 / (sizes.height * sizes.pixelRatio)
})

/**
 * Camera
 */
// Base camera
const camera = new THREE.PerspectiveCamera(35, sizes.width / sizes.height, 0.1, 100)
camera.position.set(-5, 5, 12)
scene.add(camera)

// Controls
const controls = new OrbitControls(camera, canvas)
controls.enableDamping = true

/**
 * Renderer
 */
const renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    antialias: true
})
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.8
// // Latest CSM version fix just in case
// renderer.outputColorSpace = THREE.LinearSRGBColorSpace

renderer.setSize(sizes.width, sizes.height)
renderer.setPixelRatio(sizes.pixelRatio)

// Post Processing set up

// Create the effect composer - manages the post-processing pipeline
const composer = new EffectComposer(renderer)

// Step 1: Render the 3D scene to a texture
const renderPass = new RenderPass(scene, camera)
composer.addPass(renderPass)

// Step 2: Apply FXAA anti-aliasing to smooth edges
const fxaaPass = new ShaderPass(FXAAShader)

// Tell FXAA the size of each pixel in normalized coordinates (0-1)
fxaaPass.material.uniforms['resolution'].value.x = 1 / (sizes.width * sizes.pixelRatio)
fxaaPass.material.uniforms['resolution'].value.y = 1 / (sizes.height * sizes.pixelRatio)
composer.addPass(fxaaPass)


/**
 * Animate
 */
const clock = new THREE.Clock()

const tick = () =>
{
    const elapsedTime = clock.getElapsedTime()

    // Update Model
    if (model !== null) {
        model.rotation.y = elapsedTime * 0.1

    }

    // Update controls
    controls.update()


    // CHANGED: Use composer instead of direct rendering
    // // Render
    // renderer.render(scene, camera)
    composer.render()


    // Call tick again on the next frame
    window.requestAnimationFrame(tick)
}

tick()