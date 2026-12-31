import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { mountGlobe, type GlobeProps } from "./globe";

export interface WorldMapHandle {
  zoomIn(): void;
  zoomOut(): void;
  reset(): void;
  focusCountry(id: string): void;
  locate(longitude: number, latitude: number): string | null;
}

export const WorldMap = forwardRef<WorldMapHandle, GlobeProps>(function WorldMap(props, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const globe = useRef<ReturnType<typeof mountGlobe> | null>(null);

  useLayoutEffect(() => {
    const instance = mountGlobe(canvas.current!, props);
    globe.current = instance;
    return () => {
      instance.destroy();
      globe.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    globe.current?.update(props);
  }, [props]);

  useImperativeHandle(ref, () => globe.current!, []);

  return (
    <canvas
      ref={canvas}
      role="group"
      tabIndex={0}
      className="block h-full w-full touch-none cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-teal-700"
    />
  );
});
