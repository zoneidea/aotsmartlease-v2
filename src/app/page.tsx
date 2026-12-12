"use client";
import dynamic from "next/dynamic";
const Editor = dynamic(() => import("@/features/editor/Editor"), { ssr: false });
export default function Page() { return <Editor />; }
