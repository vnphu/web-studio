import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @remotion/renderer spawns a headless browser and reads native binaries from
  // node_modules. Bundling it into the serverless output breaks those paths, so
  // it has to stay external to the server build.
  serverExternalPackages: ["@remotion/renderer", "@remotion/bundler"],
};

export default nextConfig;
