import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
const buttonVariants=cva("inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-xs font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50",{variants:{variant:{default:"bg-[#075098] text-white hover:bg-[#06447f]",outline:"border border-[#bfd2e6] bg-white text-[#0e497e] hover:bg-[#e1f1ff]"},size:{default:"h-9 px-4 py-2",sm:"h-8 px-3",icon:"h-8 w-8"}},defaultVariants:{variant:"default",size:"default"}});
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>,VariantProps<typeof buttonVariants>{asChild?:boolean}
const Button=React.forwardRef<HTMLButtonElement,ButtonProps>(({className,variant,size,asChild=false,...props},ref)=>{const Comp=asChild?Slot:"button";return <Comp className={cn(buttonVariants({variant,size,className}))} ref={ref} {...props}/>;});
Button.displayName="Button";
export { Button, buttonVariants };
