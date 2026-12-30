"use client"

import dynamic from "next/dynamic"

export const HerdImport = dynamic(() => import("@/components/herd-import").then((mod) => mod.HerdImport), { ssr: false })
