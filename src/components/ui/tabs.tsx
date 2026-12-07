"use client"

import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"

import { cn } from "@/lib/utils"

// Root with fallback
const Tabs = (TabsPrimitive as any)?.Root ?? (({ children, className, ...props }: any) => (
  <div className={className} {...props}>{children}</div>
))

// List with fallback
const TabsList = (TabsPrimitive as any)?.List
  ? React.forwardRef<
      React.ElementRef<typeof TabsPrimitive.List>,
      React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
    >(({ className, ...props }, ref) => (
      <TabsPrimitive.List
        ref={ref}
        className={cn(
          "inline-flex h-10 items-center justify-center rounded-md bg-muted p-1 text-muted-foreground",
          className
        )}
        {...props}
      />
    ))
  : React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
      <div
        ref={ref}
        className={cn(
          "inline-flex h-10 items-center justify-center rounded-md bg-muted p-1 text-muted-foreground",
          className
        )}
        {...props}
      />
    ))
;(TabsList as any).displayName = (TabsPrimitive as any)?.List?.displayName ?? "TabsList"

// Trigger with fallback
const TabsTrigger = (TabsPrimitive as any)?.Trigger
  ? React.forwardRef<
      React.ElementRef<typeof TabsPrimitive.Trigger>,
      React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
    >(({ className, ...props }, ref) => (
      <TabsPrimitive.Trigger
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm",
          className
        )}
        {...props}
      />
    ))
  : React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement>>(({ className, children, ...props }, ref) => (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium ring-offset-background transition-all",
          className
        )}
        {...props}
      >
        {children}
      </button>
    ))
;(TabsTrigger as any).displayName = (TabsPrimitive as any)?.Trigger?.displayName ?? "TabsTrigger"

// Content with fallback
const TabsContent = (TabsPrimitive as any)?.Content
  ? React.forwardRef<
      React.ElementRef<typeof TabsPrimitive.Content>,
      React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
    >(({ className, ...props }, ref) => (
      <TabsPrimitive.Content
        ref={ref}
        className={cn(
          "mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          className
        )}
        {...props}
      />
    ))
  : React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, children, ...props }, ref) => (
      <div
        ref={ref}
        className={cn(
          "mt-2 ring-offset-background",
          className
        )}
        {...props}
      >
        {children}
      </div>
    ))
;(TabsContent as any).displayName = (TabsPrimitive as any)?.Content?.displayName ?? "TabsContent"

export { Tabs, TabsList, TabsTrigger, TabsContent }
