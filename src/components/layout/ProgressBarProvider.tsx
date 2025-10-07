"use client";

import { AppProgressBar as ProgressBar } from 'next-n-progress-bar';

const ProgressBarProvider = () => {
  return (
    <ProgressBar
        color="hsl(var(--primary))"
        height="2px"
        options={{ showSpinner: false }}
        shallowRouting
      />
  )
}

export default ProgressBarProvider;