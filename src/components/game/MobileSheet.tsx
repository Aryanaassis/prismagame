'use client';

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Button } from "../ui/button";
import { ChevronUp } from "lucide-react";

export default function MobileSheet({ children }: { children: React.ReactNode }) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <div className="md:hidden fixed bottom-0 left-0 right-0 p-2 z-40 bg-gradient-to-t from-background to-transparent">
          <Button variant="secondary" className="w-full">
            <ChevronUp className="mr-2" /> Open Panel
          </Button>
        </div>
      </SheetTrigger>
      <SheetContent side="bottom" className="h-[60%] p-0 border-t">
        <SheetHeader className="sr-only">
          <SheetTitle>Game Panel</SheetTitle>
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  )
}
