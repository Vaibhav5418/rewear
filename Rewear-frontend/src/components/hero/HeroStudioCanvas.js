import React, { Component, Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import gsap from "gsap";

class ModelErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function LoadedGlbLook({ url, active, reducedMotion }) {
  const { scene } = useGLTF(url);
  const groupRef = useRef();

  const normalized = useMemo(() => {
    const cloned = scene.clone(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const scale = size.y > 0 ? 2.15 / size.y : 1;
    cloned.scale.setScalar(scale);
    cloned.position.set(-center.x * scale, -box.min.y * scale - 1.15, -center.z * scale);
    cloned.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    return cloned;
  }, [scene]);

  useEffect(() => {
    if (!groupRef.current) return;
    gsap.to(groupRef.current.rotation, {
      y: active ? 0.14 : Math.PI * 0.45,
      duration: 1.0,
      ease: "power3.out",
    });
  }, [active]);

  useFrame((state) => {
    if (!groupRef.current || reducedMotion || !active) return;
    const t = state.clock.getElapsedTime();
    groupRef.current.position.y = Math.sin(t * 1.1) * 0.012;
    groupRef.current.rotation.y = 0.14 + Math.sin(t * 0.45) * 0.06;
  });

  return (
    <group ref={groupRef} visible={active}>
      <primitive object={normalized} />
    </group>
  );
}

/**
 * Generates smooth, realistic-proportioned sculptural couture geometry
 * using profile control points instead of primitive blocks.
 */
function createLatheGeometry(points, segments = 48) {
  const vec2Points = points.map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(vec2Points, segments);
  geo.computeVertexNormals();
  return geo;
}

function WomenLookSculpture({ active, reducedMotion }) {
  const groupRef = useRef();

  const geometries = useMemo(() => {
    // Draped wool coat + cinched sash + fluid midi skirt silhouette
    const skirtDrape = createLatheGeometry([
      [0.01, -1.06],
      [0.34, -1.04],
      [0.31, -0.78],
      [0.24, -0.45],
      [0.16, -0.14],
      [0.14, 0.06],
      [0.19, 0.24],
      [0.22, 0.42],
      [0.20, 0.56],
      [0.08, 0.62],
      [0.05, 0.72],
      [0.01, 0.73],
    ]);

    const outerCoat = createLatheGeometry([
      [0.28, -0.82],
      [0.26, -0.52],
      [0.19, -0.14],
      [0.16, 0.07],
      [0.21, 0.28],
      [0.24, 0.46],
      [0.22, 0.57],
      [0.11, 0.61],
    ]);

    const waistSash = createLatheGeometry([
      [0.165, 0.03],
      [0.172, 0.07],
      [0.166, 0.11],
    ]);

    const head = createLatheGeometry([
      [0.01, 0.71],
      [0.05, 0.73],
      [0.082, 0.80],
      [0.084, 0.89],
      [0.064, 0.96],
      [0.01, 0.985],
    ]);

    return { skirtDrape, outerCoat, waistSash, head };
  }, []);

  useEffect(() => {
    if (!groupRef.current) return;
    if (active) {
      gsap.fromTo(
        groupRef.current.rotation,
        { y: -0.35 },
        { y: 0.18, duration: 1.1, ease: "power3.out" }
      );
      gsap.fromTo(
        groupRef.current.position,
        { y: -0.06 },
        { y: 0, duration: 0.9, ease: "power2.out" }
      );
    }
  }, [active]);

  useFrame((state) => {
    if (!groupRef.current || reducedMotion || !active) return;
    const t = state.clock.getElapsedTime();
    groupRef.current.position.y = Math.sin(t * 0.95) * 0.014;
    groupRef.current.rotation.y = 0.18 + Math.sin(t * 0.42) * 0.07;
  });

  if (!active) return null;

  return (
    <group ref={groupRef}>
      {/* Tailored Inner Wool Dress */}
      <mesh geometry={geometries.skirtDrape} castShadow receiveShadow>
        <meshPhysicalMaterial color="#2C2A27" roughness={0.88} sheen={0.35} sheenColor="#5E5951" />
      </mesh>

      {/* Warm Ivory Cashmere Trench Coat */}
      <mesh geometry={geometries.outerCoat} castShadow receiveShadow>
        <meshPhysicalMaterial
          color="#EFE8DC"
          roughness={0.86}
          sheen={0.45}
          sheenColor="#FFFFFF"
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Muted Olive Belted Waist Detail */}
      <mesh geometry={geometries.waistSash} castShadow>
        <meshStandardMaterial color="#5F6552" roughness={0.78} />
      </mesh>

      {/* Subtle Lapel Collars */}
      <mesh position={[0.07, 0.44, 0.18]} rotation={[0.25, 0.25, -0.18]} castShadow>
        <boxGeometry args={[0.09, 0.28, 0.018]} />
        <meshStandardMaterial color="#E6DEC9" roughness={0.85} />
      </mesh>
      <mesh position={[-0.07, 0.44, 0.18]} rotation={[0.25, -0.25, 0.18]} castShadow>
        <boxGeometry args={[0.09, 0.28, 0.018]} />
        <meshStandardMaterial color="#E6DEC9" roughness={0.85} />
      </mesh>

      {/* Minimalist Architectural Head Form */}
      <mesh geometry={geometries.head} castShadow receiveShadow>
        <meshStandardMaterial color="#DED5C5" roughness={0.62} metalness={0.04} />
      </mesh>
    </group>
  );
}

function MenLookSculpture({ active, reducedMotion }) {
  const groupRef = useRef();

  const geometries = useMemo(() => {
    const torsoKnit = createLatheGeometry([
      [0.01, -0.05],
      [0.19, -0.05],
      [0.20, 0.14],
      [0.25, 0.36],
      [0.27, 0.54],
      [0.22, 0.62],
      [0.09, 0.65],
      [0.06, 0.74],
      [0.01, 0.75],
    ]);

    const overcoat = createLatheGeometry([
      [0.27, -0.78],
      [0.25, -0.40],
      [0.22, -0.02],
      [0.23, 0.22],
      [0.28, 0.46],
      [0.285, 0.57],
      [0.13, 0.63],
    ]);

    const head = createLatheGeometry([
      [0.01, 0.73],
      [0.055, 0.75],
      [0.088, 0.83],
      [0.09, 0.93],
      [0.068, 1.0],
      [0.01, 1.03],
    ]);

    return { torsoKnit, overcoat, head };
  }, []);

  useEffect(() => {
    if (!groupRef.current) return;
    if (active) {
      gsap.fromTo(
        groupRef.current.rotation,
        { y: 0.45 },
        { y: -0.18, duration: 1.1, ease: "power3.out" }
      );
      gsap.fromTo(
        groupRef.current.position,
        { y: -0.06 },
        { y: 0, duration: 0.9, ease: "power2.out" }
      );
    }
  }, [active]);

  useFrame((state) => {
    if (!groupRef.current || reducedMotion || !active) return;
    const t = state.clock.getElapsedTime();
    groupRef.current.position.y = Math.sin(t * 0.9) * 0.012;
    groupRef.current.rotation.y = -0.18 + Math.sin(t * 0.4) * 0.06;
  });

  if (!active) return null;

  return (
    <group ref={groupRef}>
      {/* Straight Tailored Charcoal Trousers */}
      <mesh position={[-0.105, -0.58, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.092, 0.078, 0.98, 28]} />
        <meshPhysicalMaterial color="#232321" roughness={0.88} sheen={0.25} />
      </mesh>
      <mesh position={[0.105, -0.58, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.092, 0.078, 0.98, 28]} />
        <meshPhysicalMaterial color="#232321" roughness={0.88} sheen={0.25} />
      </mesh>

      {/* Natural Oat Cashmere Inner Knit */}
      <mesh geometry={geometries.torsoKnit} castShadow receiveShadow>
        <meshPhysicalMaterial color="#E5DEC9" roughness={0.92} sheen={0.4} />
      </mesh>

      {/* Deep Forest Double-Faced Wool Overcoat */}
      <mesh geometry={geometries.overcoat} castShadow receiveShadow>
        <meshPhysicalMaterial
          color="#1B3B2E"
          roughness={0.84}
          sheen={0.5}
          sheenColor="#4A6B5C"
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Structured Shoulders & Sleeves */}
      <mesh position={[-0.29, 0.25, 0.01]} rotation={[0.04, 0, 0.12]} castShadow>
        <cylinderGeometry args={[0.068, 0.056, 0.62, 24]} />
        <meshPhysicalMaterial color="#1B3B2E" roughness={0.84} />
      </mesh>
      <mesh position={[0.29, 0.25, 0.01]} rotation={[0.04, 0, -0.12]} castShadow>
        <cylinderGeometry args={[0.068, 0.056, 0.62, 24]} />
        <meshPhysicalMaterial color="#1B3B2E" roughness={0.84} />
      </mesh>

      {/* Architectural Head Form */}
      <mesh geometry={geometries.head} castShadow receiveShadow>
        <meshStandardMaterial color="#D8CFC0" roughness={0.62} metalness={0.04} />
      </mesh>
    </group>
  );
}

function StudioArchitecture({ activeGender, reducedMotion }) {
  const { camera, pointer } = useThree();
  const baseTarget = useMemo(() => new THREE.Vector3(0, 0.02, 0), []);

  useFrame(() => {
    if (reducedMotion) return;
    const targetX = pointer.x * 0.22;
    const targetY = 0.22 + pointer.y * 0.09;
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetX, 0.045);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, 0.045);
    camera.lookAt(baseTarget);
  });

  useEffect(() => {
    gsap.to(camera.position, {
      z: activeGender === "women" ? 3.55 : 3.7,
      duration: 1.0,
      ease: "power2.out",
    });
  }, [activeGender, camera]);

  return (
    <group>
      {/* Travertine Studio Plinth */}
      <mesh position={[0, -1.24, 0]} receiveShadow>
        <cylinderGeometry args={[0.88, 0.92, 0.34, 64]} />
        <meshStandardMaterial color="#E5DDD0" roughness={0.86} metalness={0.02} />
      </mesh>

      {/* Architectural Gallery Panel Behind Subject */}
      <mesh position={[0, 0.15, -1.45]} receiveShadow>
        <planeGeometry args={[5.5, 4.2]} />
        <meshStandardMaterial color="#F2EDE4" roughness={0.95} />
      </mesh>

      {/* Subtle Vertical Plaster Relief Columns */}
      <mesh position={[-1.45, 0.15, -1.1]} receiveShadow castShadow>
        <boxGeometry args={[0.35, 3.8, 0.22]} />
        <meshStandardMaterial color="#EAE3D7" roughness={0.9} />
      </mesh>
      <mesh position={[1.45, 0.15, -1.1]} receiveShadow castShadow>
        <boxGeometry args={[0.35, 3.8, 0.22]} />
        <meshStandardMaterial color="#EAE3D7" roughness={0.9} />
      </mesh>
    </group>
  );
}

function HeroStudioCanvas({ activeGender, reducedMotion, glbUrls }) {
  const womenUrl = glbUrls?.women || "";
  const menUrl = glbUrls?.men || "";

  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [0, 0.22, 3.6], fov: 36, near: 0.1, far: 30 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.02 }}
      className="h-full w-full"
    >
      <color attach="background" args={["#F2EDE4"]} />

      {/* Three-point Editorial Studio Lighting */}
      <ambientLight intensity={0.55} color="#FFFBF5" />
      <directionalLight
        position={[2.8, 4.2, 3.2]}
        intensity={1.65}
        color="#FFF8EC"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-3.2, 2.1, 1.8]} intensity={0.65} color="#E6ECE6" />
      <directionalLight position={[0.4, 2.8, -2.5]} intensity={0.7} color="#FAF3E6" />

      {/* Offline Synthetic Softbox Environment (zero external network HDR) */}
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={1.6} color="#FFF9F0" position={[0, 4, 2]} scale={[6, 3, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#E8EEE9" position={[-4, 1, 1]} scale={[3, 4, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#F7EFE4" position={[4, 1, 1]} scale={[3, 4, 1]} />
      </Environment>

      <StudioArchitecture activeGender={activeGender} reducedMotion={reducedMotion} />

      <Suspense fallback={null}>
        {womenUrl ? (
          <ModelErrorBoundary
            fallback={<WomenLookSculpture active={activeGender === "women"} reducedMotion={reducedMotion} />}
          >
            <LoadedGlbLook
              url={womenUrl}
              active={activeGender === "women"}
              reducedMotion={reducedMotion}
            />
          </ModelErrorBoundary>
        ) : (
          <WomenLookSculpture
            active={activeGender === "women"}
            reducedMotion={reducedMotion}
          />
        )}

        {menUrl ? (
          <ModelErrorBoundary
            fallback={<MenLookSculpture active={activeGender === "men"} reducedMotion={reducedMotion} />}
          >
            <LoadedGlbLook
              url={menUrl}
              active={activeGender === "men"}
              reducedMotion={reducedMotion}
            />
          </ModelErrorBoundary>
        ) : (
          <MenLookSculpture
            active={activeGender === "men"}
            reducedMotion={reducedMotion}
          />
        )}
      </Suspense>

      <ContactShadows
        position={[0, -1.06, 0]}
        opacity={0.34}
        scale={3.5}
        blur={2.4}
        far={2.2}
        color="#1C1B18"
      />
    </Canvas>
  );
}

export default HeroStudioCanvas;
