"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const ProgressBar = ({
  color = "hsl(var(--primary))",
  height = "2px",
}) => {
  const [progress, setProgress] = useState(0);
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    setProgress(0);
  }, [pathname, searchParams]);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (progress === 0) {
      setProgress(10);
      const randomIncrement = () => {
        setProgress((prev) => {
          if (prev >= 95) return prev;
          const increment = Math.random() * 20;
          return Math.min(prev + increment, 95);
        });
        timer = setTimeout(randomIncrement, 500 + Math.random() * 1000);
      };
      randomIncrement();
    }
    return () => {
      clearTimeout(timer);
    };
  }, [progress]);
  
  // This effect will run when the component unmounts (i.e., when navigation is complete)
  useEffect(() => {
    return () => {
      setProgress(100);
      setTimeout(() => setProgress(0), 500); // Hide after a short delay
    };
  }, [pathname, searchParams]);


  return (
    <div
      className="fixed top-0 left-0 right-0 z-50 transition-opacity"
      style={{ height, opacity: progress > 0 && progress < 100 ? 1 : 0 }}
    >
      <div
        className="h-full transition-all duration-300 ease-in-out"
        style={{ width: `${progress}%`, backgroundColor: color }}
      />
    </div>
  );
};


const ProgressBarProvider = () => {
  return (
    <ProgressBar
        color="hsl(var(--primary))"
        height="2px"
      />
  )
}

export default ProgressBarProvider;
