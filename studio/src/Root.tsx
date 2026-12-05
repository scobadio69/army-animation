import React from "react";
import { Composition } from "remotion";
import { DefenceShort } from "./DefenceShort";
import { EMPTY_PLAN, type Plan } from "./plan";

// Native vertical 9:16, 1080×1920 @ 30 fps. Preview renders use Remotion's output `scale` (0.5 → 540×960) and the
// matching WebGL pixel ratio, so layout is identical between preview and final.
export const Root: React.FC = () => <>
  <Composition
    id="DefenceShort"
    component={DefenceShort as unknown as React.FC<Record<string, unknown>>}
    durationInFrames={EMPTY_PLAN.durationInFrames}
    fps={30}
    width={1080}
    height={1920}
    defaultProps={{ plan: EMPTY_PLAN } as unknown as Record<string, unknown>}
    calculateMetadata={({ props }) => {
      const plan = (props as unknown as { plan: Plan }).plan;
      return { durationInFrames: plan.durationInFrames, fps: plan.fps, width: plan.width, height: plan.height };
    }}
  />
</>;
