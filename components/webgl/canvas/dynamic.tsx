"use client"

import dynamic from "next/dynamic"
import type { RefObject } from "react"
import { Suspense, useRef } from "react"
import type { SceneProps } from "@/components/webgl/types"
import { cn } from "@/lib/styles/cn"

const WebGLCanvas = dynamic(() => import("./index"), {
  ssr: false,
})

export default function DynamicCanvas(props: SceneProps) {
  const eventSourceRef = useRef<HTMLDivElement>(null)

  return (
    <div
      ref={eventSourceRef}
      className={cn("absolute inset-safe z-0 overflow-hidden")}
    >
      <Suspense
        fallback={
          <div className="flex h-full w-full items-center justify-center bg-black/10">
            <span className="font-mono text-xs uppercase tracking-widest opacity-30">
              Loading WebGL...
            </span>
          </div>
        }
      >
        <WebGLCanvas
          eventSource={eventSourceRef as RefObject<HTMLElement>}
          {...props}
        />
      </Suspense>
    </div>
  )
}
