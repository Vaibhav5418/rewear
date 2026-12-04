import React, { Component, Suspense, lazy, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { FALLBACK_ITEM_IMAGE } from "../../utils/image";

const HeroStudioCanvas = lazy(() => import("./HeroStudioCanvas"));

const EDITORIAL_HERO_IMAGES = {
  women: "/images/hero-women.jpg",
  men: "/images/hero-men.jpg",
};

class WebGLErrorBoundary extends Component {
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

const detectWebGLSupport = () => {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl"))
    );
  } catch {
    return false;
  }
};

function EditorialLookPortrait({ activeGender, reducedMotion }) {
  const frameRef = useRef(null);
  const imgRef = useRef(null);

  useEffect(() => {
    if (reducedMotion || !imgRef.current) return;
    const tween = gsap.fromTo(
      imgRef.current,
      { opacity: 0.4, scale: 1.03 },
      { opacity: 1, scale: 1, duration: 0.85, ease: "power2.out", clearProps: "transform" }
    );
    return () => tween.kill();
  }, [activeGender, reducedMotion]);

  const handlePointerMove = (e) => {
    if (reducedMotion || !frameRef.current || !imgRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    gsap.to(imgRef.current, {
      x: x * -10,
      y: y * -8,
      scale: 1.025,
      duration: 0.7,
      ease: "power2.out",
    });
  };

  const handlePointerLeave = () => {
    if (reducedMotion || !imgRef.current) return;
    gsap.to(imgRef.current, {
      x: 0,
      y: 0,
      scale: 1,
      duration: 0.8,
      ease: "power2.out",
    });
  };

  return (
    <div
      ref={frameRef}
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      className="relative h-full w-full overflow-hidden bg-canvas-subtle"
    >
      <img
        ref={imgRef}
        src={EDITORIAL_HERO_IMAGES[activeGender] || EDITORIAL_HERO_IMAGES.women}
        alt={
          activeGender === "men"
            ? "Tailored men's overcoat archival look"
            : "Ivory wool trench coat archival look"
        }
        onError={(e) => {
          e.currentTarget.onerror = null;
          e.currentTarget.src = FALLBACK_ITEM_IMAGE;
        }}
        className="h-full w-full object-cover object-top"
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-canvas/80 via-canvas/20 to-transparent" />
    </div>
  );
}

function StudioSkeleton() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-canvas-subtle px-6 text-center">
      <div className="h-24 w-[1px] animate-pulse bg-line-strong" />
      <p className="mt-4 text-[10px] font-medium uppercase tracking-[0.22em] text-olive">
        Preparing Atelier Stage
      </p>
    </div>
  );
}

function Hero3DStage({ activeGender }) {
  const [canRender3D, setCanRender3D] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [glbUrls, setGlbUrls] = useState({ women: "", men: "" });

  useEffect(() => {
    const mediaQuery =
      typeof window !== "undefined" && window.matchMedia
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    const isReduced = Boolean(mediaQuery?.matches);
    setReducedMotion(isReduced);

    const isWideViewport = typeof window !== "undefined" ? window.innerWidth >= 768 : false;
    setCanRender3D(isWideViewport && !isReduced && detectWebGLSupport());

    // Load Three.js stage only when verified GLB fashion models exist in public/models/
    if (isWideViewport && typeof fetch === "function") {
      Promise.all([
        fetch("/models/women-look.glb", { method: "HEAD" })
          .then((r) =>
            r.ok && r.headers.get("content-type")?.includes("model")
              ? "/models/women-look.glb"
              : ""
          )
          .catch(() => ""),
        fetch("/models/men-look.glb", { method: "HEAD" })
          .then((r) =>
            r.ok && r.headers.get("content-type")?.includes("model")
              ? "/models/men-look.glb"
              : ""
          )
          .catch(() => ""),
      ])
        .then(([women, men]) => {
          if (women || men) setGlbUrls({ women, men });
        })
        .catch(() => {});
    }
  }, []);

  const hasCustomGlb = Boolean(glbUrls[activeGender]);

  if (!canRender3D || !hasCustomGlb) {
    return (
      <EditorialLookPortrait
        activeGender={activeGender}
        reducedMotion={reducedMotion}
      />
    );
  }

  return (
    <WebGLErrorBoundary
      fallback={
        <EditorialLookPortrait
          activeGender={activeGender}
          reducedMotion={reducedMotion}
        />
      }
    >
      <Suspense fallback={<StudioSkeleton />}>
        <HeroStudioCanvas
          activeGender={activeGender}
          reducedMotion={reducedMotion}
          glbUrls={glbUrls}
        />
      </Suspense>
    </WebGLErrorBoundary>
  );
}

export default Hero3DStage;
