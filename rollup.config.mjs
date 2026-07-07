import typescript from "@rollup/plugin-typescript";
import { nodeResolve } from "@rollup/plugin-node-resolve";
import commonjs from "@rollup/plugin-commonjs";

const nodeBuiltins = [
  "child_process", "path", "fs", "os", "net", "events",
  "stream", "util", "url", "buffer", "crypto", "http", "https"
];

export default {
  input: "src/plugin.ts",
  output: {
    file: "com.martinlabs.litra.sdPlugin/bin/plugin.js",
    format: "cjs",
    exports: "auto",
    sourcemap: true
  },
  external: nodeBuiltins,
  plugins: [
    nodeResolve({ browser: false, preferBuiltins: true }),
    commonjs(),
    typescript({ tsconfig: "./tsconfig.json" })
  ]
};
