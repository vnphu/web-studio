import React from "react";
import { Composition } from "remotion";
import { ShortVideo } from "./ShortVideo";
import { getRecipe } from "@/lib/recipes";
import { sampleSubject } from "@/lib/sample";
import { totalFrames } from "@/lib/timing";
import type { VideoProps } from "@/lib/types";

export const VIDEO_COMPOSITION_ID = "VideoNgan";

function demoProps(): VideoProps {
  const subject = sampleSubject("sj_demo");
  const recipe = getRecipe("khoa-nghe-45s")!;
  const scenes = recipe.build(subject, "hinh-anh");
  return {
    subject,
    storyboard: {
      fps: recipe.fps,
      width: recipe.width,
      height: recipe.height,
      look: "thep",
      music: { url: "", gain: 0.22, duck: true },
      subtitles: true,
      grain: true,
      scenes,
    },
  };
}

export const RemotionRoot: React.FC = () => {
  const demo = demoProps();

  return (
    <Composition
      id={VIDEO_COMPOSITION_ID}
      component={ShortVideo}
      defaultProps={demo}
      // Thời lượng và khổ hình đến từ storyboard, không cố định — một
      // composition duy nhất phục vụ mọi công thức và mọi hồ sơ.
      calculateMetadata={({ props }) => ({
        durationInFrames: totalFrames(props.storyboard),
        fps: props.storyboard.fps,
        width: props.storyboard.width,
        height: props.storyboard.height,
      })}
      durationInFrames={totalFrames(demo.storyboard)}
      fps={demo.storyboard.fps}
      width={demo.storyboard.width}
      height={demo.storyboard.height}
    />
  );
};
